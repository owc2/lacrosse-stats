import { BUILD_SHA } from "./build-meta";
import { PayloadTooLarge } from "./body";
import { authRoute, userFor, respond } from "./auth";
import { billingRoute } from "./billing";
import { protectedExport } from "./exports";
import { dataSchema } from "./validation";
const tables = ["teams", "players", "games", "events"] as const;
const columns = {
  teams: ["id", "name"],
  players: ["id", "team_id", "name", "number", "position", "opponent"],
  games: [
    "id",
    "team_id",
    "opponent",
    "opponent_team_id",
    "date",
    "location",
    "kind",
  ],
  events: [
    "id",
    "game_id",
    "player_id",
    "opponent_player_id",
    "team_id",
    "side",
    "type",
    "period",
    "clock",
    "video_time",
    "field_x",
    "field_y",
    "goal_x",
    "goal_y",
    "shot_type",
    "result",
    "situation",
    "beat_defender",
    "notes",
    "created_at",
  ],
};
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
async function limitedJSON(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing body");
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 8 * 1024 * 1024) {
      await reader.cancel();
      throw new Error("Payload exceeds 8 MB");
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.parse(new TextDecoder().decode(all));
}
async function authorizeWorkspace(request: Request) {
  // Replace this boundary with Access JWT verification or user/team authorization in v2.
  const key = request.headers.get("X-Workspace-Key");
  if (!key || !/^[0-9a-f-]{36}$/i.test(key)) return null;
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(key),
  );
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/lacrosse/api/"))
      return new Response("Not found", { status: 404 });
    try {
      const origin = request.headers.get("Origin");
      if (
        !["GET", "HEAD"].includes(request.method) &&
        url.pathname !== "/lacrosse/api/billing/webhook" &&
        url.pathname !== "/lacrosse/api/auth/apple/callback" &&
        origin &&
        origin !== url.origin
      )
        return respond({ error: "Origin not allowed" }, 403);
      if (url.pathname.startsWith("/lacrosse/api/auth/"))
        return await authRoute(request, env);
      if (url.pathname.startsWith("/lacrosse/api/billing/"))
        return await billingRoute(request, env);
      if (url.pathname === "/lacrosse/api/export") {
        const workspace = await authorizeWorkspace(request);
        if (!workspace)
          return respond({ error: "Workspace key required" }, 401);
        return await protectedExport(request, env, workspace);
      }
      if (url.pathname === "/lacrosse/api/health")
        return json({
          ok: true,
          version: BUILD_SHA,
          runtime: "pages-functions",
        });
      if (url.pathname !== "/lacrosse/api/sync")
        return json({ error: "Not found" }, 404);
      const workspace = await authorizeWorkspace(request);
      if (!workspace) return json({ error: "Workspace key required" }, 401);
      const owner = await env.DB.prepare(
        "SELECT user_id FROM workspace_owners WHERE workspace=?",
      )
        .bind(workspace)
        .first<{ user_id: string }>();
      if (owner && (await userFor(request, env))?.id !== owner.user_id)
        return respond(
          {
            error: "Sign in to the account that owns this workspace.",
            code: "AUTH_REQUIRED",
          },
          401,
        );
      if (request.method === "GET") {
        const result = await env.DB.batch<Record<string, unknown>>(
          tables.map((t) =>
            env.DB.prepare(
              `SELECT ${columns[t].join(",")} FROM ${t} WHERE workspace=?`,
            ).bind(workspace),
          ),
        );
        const data = Object.fromEntries(
          tables.map((t, i) => [
            t,
            result[i].results.map((r) =>
              t === "players"
                ? { ...r, opponent: !!r.opponent }
                : t === "events"
                  ? {
                      ...r,
                      beat_defender:
                        r.beat_defender === null ? null : !!r.beat_defender,
                    }
                  : r,
            ),
          ]),
        );
        return json(data);
      }
      if (request.method !== "PUT")
        return json({ error: "Method not allowed" }, 405);

      if (!request.headers.get("Content-Type")?.includes("application/json"))
        return json({ error: "JSON required" }, 415);
      let raw: unknown;
      try {
        raw = await limitedJSON(request);
      } catch {
        return json({ error: "Invalid or oversized JSON" }, 400);
      }
      const parsed = dataSchema.safeParse(raw);
      if (!parsed.success)
        return json(
          {
            error: "Invalid data",
            issues: parsed.error.issues.map((i) => i.message),
          },
          400,
        );
      const priorKinds = await env.DB.prepare(
        "SELECT id FROM games WHERE workspace=? AND kind='practice'",
      )
        .bind(workspace)
        .all<{ id: string }>();
      const practices = new Set(priorKinds.results.map((g) => g.id));
      for (const g of parsed.data.games)
        if (practices.has(g.id)) g.kind = "practice";
      // Fixed table/column identifiers; all values use bound parameters. D1 batch is
      // atomic. json_each keeps the statement count constant even for a full season.
      const deletes = [...tables]
        .reverse()
        .map((t) =>
          env.DB.prepare(`DELETE FROM ${t} WHERE workspace=?`).bind(workspace),
        );
      const inserts = tables.flatMap((t) => {
        const rows = parsed.data[t];
        return Array.from({ length: Math.ceil(rows.length / 500) }, (_, i) =>
          env.DB.prepare(
            `INSERT INTO ${t} (workspace,${columns[t].join(",")}) SELECT ?,${columns[t].map((c) => `json_extract(value,'$.${c}')`).join(",")} FROM json_each(?)`,
          ).bind(workspace, JSON.stringify(rows.slice(i * 500, (i + 1) * 500))),
        );
      });
      await env.DB.batch([...deletes, ...inserts]);
      return json({ ok: true, version: BUILD_SHA, runtime: "pages-functions" });
    } catch (error) {
      if (error instanceof PayloadTooLarge)
        return respond({ error: "Payload too large" }, 413);
      console.error(
        JSON.stringify({
          message: "request_failed",
          path: url.pathname,
          error: error instanceof Error ? error.name : "Unknown",
        }),
      );
      return json(
        { error: "Unable to complete this request. Local data remains saved." },
        503,
      );
    }
  },
} satisfies ExportedHandler<Env>;
