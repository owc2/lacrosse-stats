import { uid, type Data, type Play } from "./model";
export function demoData(): Data {
  const team = uid(),
    opp = uid(),
    game = uid();
  const players = [
    ["11", "James Wilson", "Attack"],
    ["24", "Noah Carter", "Attack"],
    ["7", "Oliver Hayes", "Midfield"],
    ["18", "Liam Brooks", "Midfield"],
    ["3", "Ethan Parker", "Defense"],
    ["30", "Lucas Reed", "Goalie"],
  ].map(([number, name, position]) => ({
    id: uid(),
    team_id: team,
    name,
    number,
    position: position as Data["players"][number]["position"],
    opponent: false,
  }));
  const events: Play[] = Array.from({ length: 24 }, (_, i) => ({
    id: uid(),
    game_id: game,
    player_id: players[i % 5].id,
    team_id: team,
    opponent_player_id: null,
    side: i % 6 === 0 ? "defense" : "offense",
    type: i % 5 === 0 ? "dodge" : i % 7 === 0 ? "pick" : "shot",
    period: 1 + Math.floor(i / 8),
    clock: `${14 - (i % 12)}:30`,
    video_time: null,
    field_x: 0.58 + ((i * 17) % 35) / 100,
    field_y: 0.18 + ((i * 13) % 65) / 100,
    goal_x: (((i * 23) % 90) + 5) / 100,
    goal_y: (((i * 31) % 90) + 5) / 100,
    shot_type: ["overhand", "sidearm", "underhand", "on the run"][
      i % 4
    ] as Play["shot_type"],
    result: ["goal", "save", "miss", "goal", "post"][i % 5] as Play["result"],
    situation: "even",
    beat_defender: null,
    notes: "Demo event",
    created_at: new Date(Date.now() - (24 - i) * 60000).toISOString(),
  }));
  for (const e of events) {
    if (e.type !== "shot") {
      e.goal_x = null;
      e.goal_y = null;
      e.shot_type = null;
      e.result = null;
    }
  }
  return {
    teams: [
      { id: team, name: "Westfield Lacrosse" },
      { id: opp, name: "Riverside" },
    ],
    players,
    games: [
      {
        id: game,
        team_id: team,
        opponent: "Riverside",
        opponent_team_id: opp,
        kind: "game",
        date: new Date().toISOString().slice(0, 10),
        location: "Westfield Stadium",
      },
    ],
    events,
  };
}
