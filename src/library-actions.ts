import type { Data } from "./model";
export function deleteGames(data: Data, ids: Set<string>): Data {
  return {
    ...data,
    games: data.games.filter((g) => !ids.has(g.id)),
    events: data.events.filter((e) => !ids.has(e.game_id)),
  };
}
// Remove every recording referencing the team, including opponent references.
export function deleteRoster(data: Data, id: string): Data {
  const next = deleteGames(
    data,
    new Set(
      data.games
        .filter((g) => g.team_id === id || g.opponent_team_id === id)
        .map((g) => g.id),
    ),
  );
  return {
    ...next,
    teams: next.teams.filter((t) => t.id !== id),
    players: next.players.filter((p) => p.team_id !== id),
  };
}
