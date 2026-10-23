import { secureResponse } from "./security";
import { rosterImportRoute } from "./roster-import";
import { analysisRoute } from "./analysis";
import { BUILD_SHA } from "./build-meta";
import { PayloadTooLarge } from "./body";
import { authRoute, userFor, respond } from "./auth";
import { billingRoute } from "./billing";
import { protectedExport } from "./exports";
import { dataSchema } from "./validation";
import { tables, columns, accountWorkspace } from "./workspace";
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
const api = {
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
        ((origin && origin !== url.origin) ||
          request.headers.get("Sec-Fetch-Site") === "cross-site")
      )
        return respond({ error: "Origin not allowed" }, 403);
      if (url.pathname === "/lacrosse/api/roster-import")
        return await rosterImportRoute(request, env);
      if (url.pathname === "/lacrosse/api/analysis")
        return await analysisRoute(request, env);
      if (url.pathname.startsWith("/lacrosse/api/auth/"))
        return await authRoute(request, env);
      if (url.pathname.startsWith("/lacrosse/api/billing/"))
        return await billingRoute(request, env);
      if (url.pathname === "/lacrosse/api/export") {
        const user = await userFor(request, env);
        if (!user)
          return respond(
            {
              error: "Sign in to download your spreadsheet.",
              code: "AUTH_REQUIRED",
            },
            401,
          );
        const workspace = await accountWorkspace(user, env);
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
      const user = await userFor(request, env);
      if (!user)
        return respond(
          {
            error: "Guest sessions are temporary. Sign in to save recordings.",
            code: "AUTH_REQUIRED",
          },
          401,
        );
      if (
        request.headers.has("X-Account-Id") &&
        request.headers.get("X-Account-Id") !== user.id
      )
        return respond(
          { error: "Account changed. Reload your recordings." },
          409,
        );
      const workspace = await accountWorkspace(user, env);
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
      const priorTeams = await env.DB.prepare(
        "SELECT id,created_at FROM teams WHERE workspace=?",
      )
        .bind(workspace)
        .all<{ id: string; created_at: string | null }>();
      for (const team of parsed.data.teams) {
        const prior = priorTeams.results.find((t) => t.id === team.id);
        team.created_at = prior
          ? prior.created_at
          : (team.created_at ?? new Date().toISOString());
      }
      const originalEvents = new Map(
        (raw as { events: Record<string, unknown>[] }).events.map((e) => [
          e.id,
          e,
        ]),
      );
      const priorGoalies = await env.DB.prepare(
        "SELECT id,goalie_id FROM events WHERE workspace=? AND goalie_id IS NOT NULL",
      )
        .bind(workspace)
        .all<{ id: string; goalie_id: string }>();
      const priorGoalieMap = new Map(
        priorGoalies.results.map((e) => [e.id, e.goalie_id]),
      );
      for (const event of parsed.data.events) {
        if (!Object.hasOwn(originalEvents.get(event.id) ?? {}, "goalie_id")) {
          const id = priorGoalieMap.get(event.id);
          event.goalie_id =
            event.side === "defense" &&
            event.type === "shot" &&
            id &&
            parsed.data.players.some(
              (p) =>
                p.id === id &&
                p.team_id === event.team_id &&
                p.position === "Goalie" &&
                !p.opponent,
            )
              ? id
              : null;
        }
      }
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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return secureResponse(await api.fetch(request, env));
  },
} satisfies ExportedHandler<Env>;
