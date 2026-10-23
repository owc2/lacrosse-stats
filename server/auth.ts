import { readText } from "./body";
import { jwtVerify, createRemoteJWKSet } from "jose";
export const respond = (
  value: unknown,
  status = 200,
  headers: HeadersInit = {},
) =>
  Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
export const hash = async (value: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
const now = () => Math.floor(Date.now() / 1000);
const cookieName = "lacrosse_session";
export function cookie(request: Request, name: string) {
  return (
    request.headers
      .get("Cookie")
      ?.split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(name + "="))
      ?.slice(name.length + 1) ?? ""
  );
}
export interface User {
  id: string;
  email: string;
}
export async function userFor(
  request: Request,
  env: Env,
): Promise<User | null> {
  const token = cookie(request, cookieName);
  if (!token) return null;
  return env.DB.prepare(
    "SELECT u.id,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?",
  )
    .bind(await hash(token), now())
    .first<User>();
}
function sessionCookie(token: string, maxAge: number) {
  return `${cookieName}=${token}; Path=/lacrosse/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
async function session(user: User, env: Env) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)",
  )
    .bind(await hash(token), user.id, now() + 86400 * 30)
    .run();
  return sessionCookie(token, 86400 * 30);
}
export async function passwordHash(password: string, salt: string) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return Array.from(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          hash: "SHA-256",
          salt: new TextEncoder().encode(salt),
          iterations: 100000,
        },
        material,
        256,
      ),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export function equal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export async function limitedAuth(
  request: Request,
  env: Env,
  identity?: string,
) {
  const bucket = await hash(
    `${identity ? "account:" + identity : "ip:" + (request.headers.get("CF-Connecting-IP") ?? "local")}:${Math.floor(now() / 900)}`,
  );
  const r = await env.DB.prepare(
    "INSERT INTO auth_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts",
  )
    .bind(bucket, now() + 900)
    .first<{ attempts: number }>();
  return (r?.attempts ?? 100) > 30;
}
export async function account(request: Request, env: Env) {
  const user = await userFor(request, env);
  if (!user)
    return {
      user: null,
      subscribed: false,
      freeGame: null,
      billingReady: !!env.STRIPE_SECRET_KEY && !!env.STRIPE_WEBHOOK_SECRET,
      providers: {
        google: !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET,
        apple: !!env.APPLE_CLIENT_ID && !!env.APPLE_CLIENT_SECRET,
      },
    };
  const subscription = await env.DB.prepare(
    "SELECT status FROM subscriptions WHERE user_id=?",
  )
    .bind(user.id)
    .first<{ status: string }>();
  const freeGame = await env.DB.prepare(
    "SELECT workspace,game_id FROM free_exports WHERE user_id=?",
  )
    .bind(user.id)
    .first();
  return {
    user,
    subscribed: subscription?.status === "active",
    freeGame,
    billingReady: !!env.STRIPE_SECRET_KEY && !!env.STRIPE_WEBHOOK_SECRET,
    providers: {
      google: !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET,
      apple: !!env.APPLE_CLIENT_ID && !!env.APPLE_CLIENT_SECRET,
    },
  };
}
const googleKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
const appleKeys = createRemoteJWKSet(
  new URL("https://appleid.apple.com/auth/keys"),
);
export async function authRoute(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url),
    path = url.pathname.replace("/lacrosse/api/auth/", "");
  if (path === "me" && request.method === "GET")
    return respond(await account(request, env));
  if (path === "logout" && request.method === "POST") {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?")
      .bind(await hash(cookie(request, cookieName)))
      .run();
    return respond({ ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
  }
  if (["register", "login"].includes(path) && request.method === "POST") {
    if (await limitedAuth(request, env))
      return respond(
        { error: "Too many attempts. Try again in 15 minutes." },
        429,
      );
    const raw = await readText(request, 4096);
    if (raw.length > 4096)
      return respond({ error: "Invalid credentials" }, 400);
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      return respond({ error: "Invalid request" }, 400);
    }
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      (input.website != null && input.website !== "")
    )
      return respond({ error: "Invalid request" }, 400);
    const email =
        typeof input.email === "string" ? input.email.trim().toLowerCase() : "",
      password = typeof input.password === "string" ? input.password : "";
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      password.length < 12 ||
      password.length > 128
    )
      return respond(
        {
          error:
            "Enter a valid email and a password between 12 and 128 characters.",
        },
        400,
      );
    // Hash account identifiers in rate-limit buckets; distributed IPs share this limit.
    if (await limitedAuth(request, env, email))
      return respond(
        { error: "Too many attempts. Try again in 15 minutes." },
        429,
      );
    let user = await env.DB.prepare(
      "SELECT id,email,password_hash,password_salt FROM users WHERE email=?",
    )
      .bind(email)
      .first<
        User & { password_hash: string | null; password_salt: string | null }
      >();
    if (path === "register") {
      if (user)
        return respond(
          { error: "Unable to create this account. Try signing in." },
          409,
        );
      const salt = crypto.randomUUID(),
        id = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO users(id,email,password_hash,password_salt,created_at) VALUES(?,?,?,?,?)",
      )
        .bind(id, email, await passwordHash(password, salt), salt, now())
        .run();
      user = { id, email, password_hash: null, password_salt: null };
    } else {
      const calculated = await passwordHash(
        password,
        user?.password_salt ?? "unknown-account-salt",
      );
      if (!user?.password_hash || !equal(calculated, user.password_hash))
        return respond({ error: "Email or password is incorrect." }, 401);
    }
    return respond({ ok: true }, 200, {
      "Set-Cookie": await session(user, env),
    });
  }
  const provider = path.split("/")[0];
  if (!["google", "apple"].includes(provider))
    return respond({ error: "Not found" }, 404);
  const clientId = (
      provider === "google" ? env.GOOGLE_CLIENT_ID : env.APPLE_CLIENT_ID
    )?.trim(),
    clientSecret = (
      provider === "google" ? env.GOOGLE_CLIENT_SECRET : env.APPLE_CLIENT_SECRET
    )?.trim();
  if (!clientId || !clientSecret)
    return respond({ error: "This sign-in provider is not configured." }, 503);
  const redirectUri = `${url.origin}/lacrosse/api/auth/${provider}/callback`;
  if (path === provider && request.method === "GET") {
    if (await limitedAuth(request, env))
      return respond({ error: "Too many attempts" }, 429);
    const state = crypto.randomUUID(),
      nonce = crypto.randomUUID(),
      verifier = crypto.randomUUID() + crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO oauth_states(state_hash,provider,nonce,verifier,expires_at) VALUES(?,?,?,?,?)",
    )
      .bind(await hash(state), provider, nonce, verifier, now() + 600)
      .run();
    const target = new URL(
      provider === "google"
        ? "https://accounts.google.com/o/oauth2/v2/auth"
        : "https://appleid.apple.com/auth/authorize",
    );
    const params = {
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: provider === "google" ? "openid email profile" : "name email",
      state,
      nonce,
    };
    Object.entries(params).forEach(([k, v]) => target.searchParams.set(k, v));
    if (provider === "google") {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(verifier),
      );
      target.searchParams.set(
        "code_challenge",
        btoa(String.fromCharCode(...new Uint8Array(digest)))
          .replace(/\+/g, "-")
          .replace(/\//g, "_")
          .replace(/=+$/, ""),
      );
      target.searchParams.set("code_challenge_method", "S256");
    } else target.searchParams.set("response_mode", "form_post");
    return new Response(null, {
      status: 302,
      headers: {
        Location: target.href,
        "Set-Cookie": `lacrosse_oauth=${state}; Path=/lacrosse/api/auth/; HttpOnly; Secure; SameSite=None; Max-Age=600`,
        "Cache-Control": "no-store",
      },
    });
  }
  if (
    path === `${provider}/callback` &&
    ((provider === "google" && request.method === "GET") ||
      (provider === "apple" && request.method === "POST"))
  ) {
    const fields =
        request.method === "POST"
          ? new URLSearchParams(await readText(request, 4096))
          : url.searchParams,
      state = fields.get("state") ?? "",
      code = fields.get("code");
    const row = await env.DB.prepare(
      "DELETE FROM oauth_states WHERE state_hash=? AND provider=? AND expires_at>? RETURNING nonce,verifier",
    )
      .bind(await hash(state), provider, now())
      .first<{ nonce: string; verifier: string }>();
    if (!row || !code || !equal(state, cookie(request, "lacrosse_oauth")))
      return respond({ error: "Sign-in expired. Please start again." }, 400);
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    });
    if (provider === "google") body.set("code_verifier", row.verifier);
    const tokenResponse = await fetch(
      provider === "google"
        ? "https://oauth2.googleapis.com/token"
        : "https://appleid.apple.com/auth/token",
      { method: "POST", body },
    );
    const tokens = (await tokenResponse.json()) as {
      id_token?: string;
      error?: string;
    };
    if (!tokenResponse.ok || !tokens.id_token) {
      // Provider descriptions may contain request details. Only expose known error codes.
      const reason = [
        "invalid_client",
        "invalid_grant",
        "redirect_uri_mismatch",
        "unauthorized_client",
      ].includes(tokens.error ?? "")
        ? tokens.error!
        : "token_exchange_failed";
      console.error(
        JSON.stringify({
          message: "oauth_token_exchange_failed",
          provider,
          reason,
          status: tokenResponse.status,
        }),
      );
      const label = provider === "google" ? "Google" : "Apple";
      const message =
        reason === "invalid_client" || reason === "unauthorized_client"
          ? `${label} rejected the app credentials. Update the matching client ID and client secret in Cloudflare Pages, redeploy, and start sign-in again.`
          : reason === "invalid_grant"
            ? `${label} sign-in expired or the authorization code was already used. Return to Lacrosse Stats and start sign-in again.`
            : reason === "redirect_uri_mismatch"
              ? `${label} callback URL does not match the app configuration. Check the authorized redirect URI.`
              : `Unable to complete ${label} sign-in. Please start again.`;
      return respond({ error: message, code: reason }, 400);
    }
    const { payload } = await jwtVerify(
      tokens.id_token,
      provider === "google" ? googleKeys : appleKeys,
      {
        issuer:
          provider === "google"
            ? ["https://accounts.google.com", "accounts.google.com"]
            : "https://appleid.apple.com",
        audience: clientId,
      },
    );
    if (
      payload.nonce !== row.nonce ||
      !payload.sub ||
      (payload.email_verified !== true && payload.email_verified !== "true")
    )
      return respond({ error: "A verified provider email is required." }, 400);
    let user = await env.DB.prepare(
      "SELECT u.id,u.email FROM identities i JOIN users u ON u.id=i.user_id WHERE i.provider=? AND i.subject=?",
    )
      .bind(provider, payload.sub)
      .first<User>();
    if (!user) {
      const email = String(payload.email ?? "").toLowerCase();
      if (
        !email ||
        (await env.DB.prepare("SELECT id FROM users WHERE email=?")
          .bind(email)
          .first())
      )
        return respond(
          {
            error:
              "An account with this email already exists. Sign in using the method you originally chose.",
          },
          409,
        );
      user = { id: crypto.randomUUID(), email };
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO users(id,email,created_at) VALUES(?,?,?)",
        ).bind(user.id, email, now()),
        env.DB.prepare(
          "INSERT INTO identities(provider,subject,user_id) VALUES(?,?,?)",
        ).bind(provider, payload.sub, user.id),
      ]);
    }
    return new Response(null, {
      status: 303,
      headers: {
        Location: `${url.origin}/lacrosse/#dashboard`,
        "Set-Cookie": await session(user, env),
        "Cache-Control": "no-store",
      },
    });
  }
  return respond({ error: "Method not allowed" }, 405);
}
