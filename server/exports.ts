import { sessionKind } from "../src/model";
import { readText } from "./body";
import * as XLSX from "xlsx";
import { dataSchema } from "./validation";
import { exportRows, eventHeaders, sheet } from "../src/export";
import { account, respond, userFor } from "./auth";
export async function protectedExport(
  request: Request,
  env: Env,
  workspace: string,
) {
  if (request.method !== "POST")
    return respond({ error: "Method not allowed" }, 405);
  const user = await userFor(request, env);
  if (!user)
    return respond(
      { error: "Sign in to download your spreadsheet.", code: "AUTH_REQUIRED" },
      401,
    );
  const raw = await readText(request, 4096);
  if (raw.length > 4096)
    return respond({ error: "Invalid export request" }, 400);
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return respond({ error: "Invalid export request" }, 400);
  }
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    typeof input.gameId !== "string" ||
    !["xlsx", "csv"].includes(input.format) ||
    !["Players", "Events", "Games"].includes(input.sheet ?? "Players")
  )
    return respond({ error: "Invalid export format" }, 400);
  const owner = await env.DB.prepare(
    "SELECT user_id FROM workspace_owners WHERE workspace=?",
  )
    .bind(workspace)
    .first<{ user_id: string }>();
  if (owner && owner.user_id !== user.id)
    return respond(
      { error: "This workspace belongs to a different account." },
      403,
    );
  const results = await env.DB.batch<Record<string, unknown>>(
    ["teams", "players", "games", "events"].map((table) =>
      env.DB.prepare(`SELECT * FROM ${table} WHERE workspace=?`).bind(
        workspace,
      ),
    ),
  );
  const data = dataSchema.parse({
    teams: results[0].results,
    players: results[1].results.map((p) => ({ ...p, opponent: !!p.opponent })),
    games: results[2].results,
    events: results[3].results.map((e) => ({
      ...e,
      beat_defender: e.beat_defender === null ? null : !!e.beat_defender,
    })),
  });
  const kind = input.kind ?? "game";
  if (kind !== "game" && kind !== "practice")
    return respond({ error: "Invalid recording type" }, 400);
  data.games = data.games.filter((g) => sessionKind(g) === kind);
  const state = await account(request, env);
  if (!data.games.length)
    return respond({ error: "No recordings to export" }, 400);
  const gameId =
    input.gameId || (data.games.length === 1 ? data.games[0].id : "");
  if (gameId && !data.games.some((g) => g.id === gameId))
    return respond({ error: "Recording not found" }, 404);
  if (!state.subscribed && !gameId)
    return respond(
      {
        error:
          "Choose one recording for your free download, or subscribe to download all recordings.",
        code: "SUBSCRIPTION_REQUIRED",
      },
      402,
    );
  if (
    !state.subscribed &&
    state.freeGame &&
    (state.freeGame.workspace !== workspace ||
      state.freeGame.game_id !== gameId)
  )
    return respond(
      {
        error:
          "Your free recording has been used. Subscribe for $29.99/month to download more games and practices.",
        code: "SUBSCRIPTION_REQUIRED",
      },
      402,
    );
  // Generate the file before consuming the free game. The insert below atomically
  // awards one game per user, even if different games are requested concurrently.
  const rows = exportRows(data, gameId, kind);
  let file: Uint8Array | string;
  let type: string;
  let filename: string;
  if (input.format === "xlsx") {
    const wb = XLSX.utils.book_new();
    for (const [name, r] of Object.entries(rows))
      XLSX.utils.book_append_sheet(
        wb,
        sheet(XLSX, r, name === "Events" ? eventHeaders : undefined),
        name,
      );
    file = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    filename = `lacrosse-${kind === "practice" ? (gameId ? "practice" : "practices") : gameId ? "game" : "season"}.xlsx`;
  } else {
    const kind = (input.sheet ?? "Players") as keyof typeof rows;
    file =
      "\uFEFF" +
      XLSX.utils.sheet_to_csv(
        sheet(XLSX, rows[kind], kind === "Events" ? eventHeaders : undefined),
      );
    type = "text/csv;charset=utf-8";
    filename = `lacrosse-${kind.toLowerCase()}.csv`;
  }
  await env.DB.prepare(
    "INSERT OR IGNORE INTO workspace_owners(workspace,user_id) VALUES(?,?)",
  )
    .bind(workspace, user.id)
    .run();
  const claimed = await env.DB.prepare(
    "SELECT user_id FROM workspace_owners WHERE workspace=?",
  )
    .bind(workspace)
    .first<{ user_id: string }>();
  if (claimed?.user_id !== user.id)
    return respond(
      { error: "Workspace is already linked to another account" },
      403,
    );
  if (!state.subscribed) {
    await env.DB.prepare(
      "INSERT OR IGNORE INTO free_exports(user_id,workspace,game_id,created_at) VALUES(?,?,?,?)",
    )
      .bind(user.id, workspace, gameId, Math.floor(Date.now() / 1000))
      .run();
    const grant = await env.DB.prepare(
      "SELECT workspace,game_id FROM free_exports WHERE user_id=?",
    )
      .bind(user.id)
      .first<{ workspace: string; game_id: string }>();
    if (grant?.workspace !== workspace || grant.game_id !== gameId)
      return respond(
        {
          error:
            "Your free recording has been used. Subscribe for $29.99/month to download more games and practices.",
          code: "SUBSCRIPTION_REQUIRED",
        },
        402,
      );
  }
  return new Response(
    typeof file === "string" ? file : new Uint8Array(file).buffer,
    {
      headers: {
        "Content-Type": type,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
