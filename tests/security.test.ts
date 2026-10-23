import { describe, expect, it, vi, afterEach } from "vitest";
import api from "../server/index";
import { authRoute, limitedAuth } from "../server/auth";
import { secureResponse } from "../server/security";
const quotaEnv = (attempts = 1) =>
  ({
    DB: {
      prepare: vi.fn(() => ({
        bind: vi.fn(() => ({ first: async () => ({ attempts }) })),
      })),
    },
  }) as unknown as Env;
afterEach(() => vi.restoreAllMocks());
describe("security baseline", () => {
  it("secures API errors and rejects cross-site browser writes before querying the database", async () => {
    const env = quotaEnv();
    const response = await api.fetch(
      new Request("https://avenyx.xyz/lacrosse/api/sync", {
        method: "PUT",
        headers: { "Sec-Fetch-Site": "cross-site" },
        body: "{}",
      }),
      env,
    );
    expect(response.status).toBe(403);
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("Content-Security-Policy")).toContain(
      "default-src 'none'",
    );
    expect(env.DB.prepare).not.toHaveBeenCalled();
  });
  it("preserves OAuth cookies, redirects and no-store while adding response protection", () => {
    const secured = secureResponse(
      new Response(null, {
        status: 303,
        headers: {
          Location: "https://avenyx.xyz/lacrosse/",
          "Set-Cookie": "lacrosse_session=fixture; Secure; HttpOnly",
          "Cache-Control": "no-store",
        },
      }),
    );
    expect(secured.status).toBe(303);
    expect(secured.headers.get("Set-Cookie")).toContain("HttpOnly");
    expect(secured.headers.get("Cache-Control")).toBe("no-store");
    expect(secured.headers.get("Strict-Transport-Security")).toBeTruthy();
  });
  it.each([null, [], { website: "bot content" }])(
    "rejects malformed credentials or a filled bot trap",
    async (body) => {
      const env = quotaEnv();
      const response = await authRoute(
        new Request("https://avenyx.xyz/lacrosse/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
        env,
      );
      expect(response.status).toBe(400);
      expect(JSON.stringify(await response.json())).not.toContain("password");
    },
  );
  it("rate-limits an account independently of the caller IP without storing its email in the bucket", async () => {
    const bindings: unknown[][] = [];
    const env = {
      DB: {
        prepare: () => ({
          bind: (...values: unknown[]) => {
            bindings.push(values);
            return { first: async () => ({ attempts: 31 }) };
          },
        }),
      },
    } as unknown as Env;
    expect(
      await limitedAuth(
        new Request("https://avenyx.xyz", {
          headers: { "CF-Connecting-IP": "192.0.2.1" },
        }),
        env,
        "player@example.test",
      ),
    ).toBe(true);
    expect(JSON.stringify(bindings)).not.toContain("player@example.test");
    expect(bindings[0][0]).toMatch(/^[0-9a-f]{64}$/);
  });
});
