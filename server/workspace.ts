import { hash, type User } from "./auth";
export const tables = ["teams", "players", "games", "events"] as const;
export const columns = {
  teams: ["id", "name", "created_at"],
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
    "goalie_id",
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
// The authenticated identity selects the library; browser-provided keys never grant access.
export async function accountWorkspace(user: User, env: Env) {
  const workspace = await hash(user.id);
  const existing = await env.DB.prepare(
    "SELECT user_id FROM workspace_owners WHERE workspace=?",
  )
    .bind(workspace)
    .first<{ user_id: string }>();
  if (existing && existing.user_id !== user.id)
    throw Error("Account library owner mismatch");
  if (!existing) {
    // Preserve libraries linked by the previous export-based ownership model.
    // All copies and the initialization marker commit atomically, including concurrent first logins.
    await env.DB.batch([
      ...tables.map((t) =>
        env.DB.prepare(
          `INSERT OR IGNORE INTO ${t} (workspace,${columns[t].join(",")}) SELECT ?,${columns[t].join(",")} FROM ${t} WHERE workspace IN (SELECT workspace FROM workspace_owners WHERE user_id=? AND workspace<>?) AND NOT EXISTS (SELECT 1 FROM workspace_owners WHERE workspace=?)`,
        ).bind(workspace, user.id, workspace, workspace),
      ),
      env.DB.prepare(
        "UPDATE free_exports SET workspace=? WHERE user_id=? AND workspace IN (SELECT workspace FROM workspace_owners WHERE user_id=?)",
      ).bind(workspace, user.id, user.id),
      env.DB.prepare(
        "INSERT OR IGNORE INTO workspace_owners(workspace,user_id) VALUES(?,?)",
      ).bind(workspace, user.id),
    ]);
  }
  return workspace;
}
