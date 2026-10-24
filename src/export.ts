import type * as SheetJS from "xlsx";
import {
  aggregate,
  gameEventTypes,
  eventLabel,
  sessionKind,
  type Data,
  type Play,
  type SessionKind,
} from "./model";
export function exportRows(
  data: Data,
  gameId: string,
  session: SessionKind = "game",
) {
  const games = data.games.filter(
      (g) => sessionKind(g) === session && (!gameId || g.id === gameId),
    ),
    ids = new Set(games.map((g) => g.id)),
    events = data.events.filter((e) => ids.has(e.game_id));
  const playerIds = new Set(events.map((e) => e.player_id));
  const players = data.players.filter(
    (p) =>
      !p.opponent &&
      (playerIds.has(p.id) || games.some((g) => g.team_id === p.team_id)),
  );
  const eventRows = events.map((e) => {
    const p = data.players.find((p) => p.id === e.player_id),
      g = data.games.find((g) => g.id === e.game_id);
    return {
      Game: g?.opponent ?? "",
      Date: g?.date ?? "",
      Kind: g?.kind ?? "game",
      Location: g?.location ?? "",
      Team: data.teams.find((t) => t.id === e.team_id)?.name ?? "",
      Player: p?.name ?? "",
      Jersey: p?.number ?? "",
      Position: p?.position ?? "",
      Goalie: data.players.find((p) => p.id === e.goalie_id)?.name ?? "",
      Goalie_jersey:
        data.players.find((p) => p.id === e.goalie_id)?.number ?? "",
      Opponent_jersey:
        data.players.find((p) => p.id === e.opponent_player_id)?.number ?? "",
      ...e,
    };
  });
  const gameRows = games.map((g) => {
    const es = events.filter((e) => e.game_id === g.id);
    return {
      ...g,
      Team: data.teams.find((t) => t.id === g.team_id)?.name ?? "",
      Events: es.length,
      ...(session === "game"
        ? Object.fromEntries(
            gameEventTypes.map((type) => [
              eventLabel(type),
              es.filter((e) => e.type === type).length,
            ]),
          )
        : {}),
      Shots: es.filter((e) => e.type === "shot" && e.side === "offense").length,
      Goals: es.filter((e) => e.result === "goal" && e.side === "offense")
        .length,
      "Goals against": es.filter(
        (e) => e.result === "goal" && e.side === "defense",
      ).length,
    };
  });
  return {
    Players: aggregate(players, events, session === "game").map((row, i) => ({
      ...row,
      id: players[i].id,
      team_id: players[i].team_id,
    })),
    Events: eventRows,
    Games: gameRows,
  };
}
export const eventHeaders = [
  "Game",
  "Date",
  "Team",
  "Player",
  "Jersey",
  "Opponent_jersey",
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
];
// Treat user-provided strings as literal text to prevent spreadsheet formula injection.
const safe = (v: unknown) =>
  typeof v === "string" && /^[=+@\-\t\r]/.test(v) ? `'${v}` : v;
export function sheet(
  XLSX: typeof SheetJS,
  rows: object[],
  headers?: string[],
) {
  return XLSX.utils.json_to_sheet(
    rows.map((r) =>
      Object.fromEntries(Object.entries(r).map(([k, v]) => [k, safe(v)])),
    ),
    headers ? { header: headers } : undefined,
  );
}
// Downloads come from the authenticated API; the browser cannot grant itself a
// free game or subscription by changing localStorage.
export async function downloadExport(
  gameId: string,
  format: "xlsx" | "csv",
  workspace: string,
  kind: "Players" | "Events" | "Games" = "Players",
  session: SessionKind = "game",
) {
  const res = await fetch("/lacrosse/api/export", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Workspace-Key": workspace,
    },
    body: JSON.stringify({ gameId, format, sheet: kind, kind: session }),
  });
  if (!res.ok) {
    const body = (await res.json()) as { error?: string; code?: string };
    throw Object.assign(new Error(body.error ?? "Download failed"), {
      code: body.code,
    });
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download =
    res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ??
    `lacrosse.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export type { Play };
