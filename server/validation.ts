import { z } from "zod";
import {
  teamSchema,
  playerSchema,
  gameSchema,
  eventSchema,
  needsLocation,
} from "../src/model";
export const dataSchema = z
  .object({
    teams: z.array(teamSchema).max(100),
    players: z.array(playerSchema).max(3000),
    games: z.array(gameSchema).max(500),
    events: z.array(eventSchema).max(20000),
  })
  .superRefine((d, c) => {
    for (const [key, rows] of Object.entries(d)) {
      if (new Set(rows.map((r) => r.id)).size !== rows.length)
        c.addIssue({ code: "custom", message: `Duplicate ${key} IDs` });
    }
    const teams = new Set(d.teams.map((t) => t.id)),
      players = new Map(d.players.map((p) => [p.id, p])),
      games = new Map(d.games.map((g) => [g.id, g]));
    if (
      d.players.some((p) => !teams.has(p.team_id)) ||
      d.games.some(
        (g) => !teams.has(g.team_id) || !teams.has(g.opponent_team_id),
      )
    )
      c.addIssue({ code: "custom", message: "Invalid team reference" });
    if (
      d.events.some((e) => {
        const g = games.get(e.game_id),
          p = players.get(e.player_id),
          opp = e.opponent_player_id ? players.get(e.opponent_player_id) : null;
        return (
          !g ||
          (g.kind === "practice" && !needsLocation(e.type)) ||
          !p ||
          p.opponent ||
          p.team_id !== g.team_id ||
          e.team_id !== g.team_id ||
          (e.opponent_player_id &&
            (!opp || opp.team_id !== g.opponent_team_id)) ||
          (e.goalie_id &&
            (e.side !== "defense" ||
              e.type !== "shot" ||
              players.get(e.goalie_id)?.team_id !== g.team_id ||
              players.get(e.goalie_id)?.position !== "Goalie" ||
              players.get(e.goalie_id)?.opponent))
        );
      })
    )
      c.addIssue({ code: "custom", message: "Invalid event references" });
  });
