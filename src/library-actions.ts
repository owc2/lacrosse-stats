import type { Data } from "./model";
export function rosterTeams(data: Data) {
  // Old recording deletions left empty opponent/practice placeholders behind.
  // Absence of a remaining opponent reference does not make one a user roster.
  return data.teams.filter(
    (t) =>
      data.players.some((p) => p.team_id === t.id && !p.opponent) ||
      data.games.some((g) => g.team_id === t.id),
  );
}
export function deleteGames(data: Data, ids: Set<string>): Data {
  const removed = data.games.filter((g) => ids.has(g.id));
  const games = data.games.filter((g) => !ids.has(g.id));
  const candidates = new Set(removed.map((g) => g.opponent_team_id));
  // A recording creates a separate opponent/practice placeholder. Collect it only
  // when unused and never if it has become a real roster or is shared elsewhere.
  const unused = new Set(
    [...candidates].filter(
      (id) =>
        !games.some((g) => g.team_id === id || g.opponent_team_id === id) &&
        !data.players.some((p) => p.team_id === id && !p.opponent),
    ),
  );
  return {
    ...data,
    teams: data.teams.filter((t) => !unused.has(t.id)),
    players: data.players.filter((p) => !unused.has(p.team_id)),
    games,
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
