import assert from "node:assert/strict";
const team = crypto.randomUUID(),
  opp = crypto.randomUUID(),
  player = crypto.randomUUID(),
  game = crypto.randomUUID(),
  event = crypto.randomUUID(),
  key = crypto.randomUUID();
const data = {
  teams: [
    { id: team, name: "Test team" },
    { id: opp, name: "Opponent" },
  ],
  players: [
    {
      id: player,
      team_id: team,
      name: "Test player",
      number: "11",
      position: "Attack",
      opponent: false,
    },
  ],
  games: [
    {
      id: game,
      team_id: team,
      opponent: "Opponent",
      opponent_team_id: opp,
      date: "2026-10-14",
      location: "Test field",
    },
  ],
  events: [
    {
      id: event,
      game_id: game,
      player_id: player,
      opponent_player_id: null,
      team_id: team,
      side: "offense",
      type: "shot",
      period: 1,
      clock: "12:30",
      video_time: 15.5,
      field_x: 0.7,
      field_y: 0.4,
      goal_x: 0.3,
      goal_y: 0.6,
      shot_type: "overhand",
      result: "goal",
      situation: "even",
      beat_defender: null,
      notes: "test",
      created_at: new Date().toISOString(),
    },
  ],
};
const endpoint = "http://localhost:8787/lacrosse/api/sync";
const headers = { "Content-Type": "application/json", "X-Workspace-Key": key };
assert.equal(
  (
    await fetch(endpoint, {
      method: "PUT",
      headers,
      body: JSON.stringify(data),
    })
  ).status,
  200,
);
let read = await (await fetch(endpoint, { headers })).json();
assert.deepEqual(read, data);
const second = await (
  await fetch(endpoint, { headers: { "X-Workspace-Key": crypto.randomUUID() } })
).json();
assert.equal(second.events.length, 0);
assert.equal((await fetch(endpoint)).status, 401);
assert.equal(
  (
    await fetch(endpoint, {
      method: "PUT",
      headers: { ...headers, Origin: "https://bad.example" },
      body: JSON.stringify(data),
    })
  ).status,
  403,
);
assert.equal(
  (
    await fetch(endpoint, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        ...data,
        events: [{ ...data.events[0], field_x: 2 }],
      }),
    })
  ).status,
  400,
);
assert.equal(
  (await (await fetch(endpoint, { headers })).json()).events.length,
  1,
);
assert.equal(
  (
    await fetch(endpoint, {
      method: "PUT",
      headers,
      body: JSON.stringify({ ...data, events: [] }),
    })
  ).status,
  200,
);
read = await (await fetch(endpoint, { headers })).json();
assert.equal(read.events.length, 0);
console.log(
  "D1 sync round-trip, isolation, validation, origin restriction, and deletion passed.",
);
