import { describe, it, expect } from "vitest";
import { schoolRosters, applySchoolRoster } from "../src/data/rosters";
import { emptyData, uid, aggregate } from "../src/model";
import { dataSchema } from "../server/validation";
const school = schoolRosters[0];
describe("Johns Hopkins 2027 roster", () => {
  it("loads all 60 supplied players, including specialist and hybrid positions", () => {
    const r = applySchoolRoster(emptyData, school);
    expect(r.added).toBe(60);
    expect(r.conflicts).toEqual([]);
    expect(new Set(r.data.players.map((p) => p.number)).size).toBe(60);
    expect(r.data.players.find((p) => p.number === "15")?.position).toBe(
      "Attack/Midfield",
    );
    expect(r.data.players.find((p) => p.number === "5")?.position).toBe("SSDM");
    expect(r.data.players.find((p) => p.number === "99")?.name).toBe(
      "Dash Lamitie",
    );
    expect(dataSchema.safeParse(r.data).success).toBe(true);
  });
  it("repeated selection preserves team/player IDs and does not duplicate a roster", () => {
    const first = applySchoolRoster(emptyData, school),
      again = applySchoolRoster(first.data, school);
    expect(again.added).toBe(0);
    expect(again.teamId).toBe(first.teamId);
    expect(again.data.players.map((p) => p.id)).toEqual(
      first.data.players.map((p) => p.id),
    );
    expect(again.data.players).toHaveLength(60);
  });
  it("keeps manual players and protects conflicting jerseys", () => {
    const first = applySchoolRoster(emptyData, school);
    const p = first.data.players[0];
    const manual = { ...p, id: uid(), name: "Manual player", number: "100" };
    first.data.players.push(manual);
    const modified = {
      ...school,
      players: [
        {
          name: "Different person",
          number: p.number,
          position: "Attack" as const,
        },
      ],
    };
    const r = applySchoolRoster(first.data, modified);
    expect(r.conflicts).toHaveLength(1);
    expect(r.data.players.find((x) => x.id === p.id)?.name).toBe(p.name);
    expect(r.data.players).toContainEqual(manual);
    expect(r.data.events).toEqual(first.data.events);
  });
});

describe("tracked event safety", () => {
  it("keeps a recorded goal linked to the same player after reapplying a roster", () => {
    const first = applySchoolRoster(emptyData, school);
    const p = first.data.players[0],
      opp = uid(),
      game = uid();
    first.data.teams.push({ id: opp, name: "Opponent" });
    first.data.games.push({
      id: game,
      team_id: first.teamId,
      opponent: "Opponent",
      opponent_team_id: opp,
      kind: "game",
      date: "2027-03-01",
      location: "Homewood",
    });
    first.data.events.push({
      id: uid(),
      game_id: game,
      player_id: p.id,
      opponent_player_id: null,
      team_id: first.teamId,
      side: "offense",
      type: "shot",
      period: 1,
      clock: "12:30",
      video_time: null,
      field_x: 0.7,
      field_y: 0.5,
      goal_x: 0.3,
      goal_y: 0.4,
      shot_type: "overhand",
      result: "goal",
      situation: "even",
      beat_defender: null,
      notes: "",
      created_at: new Date().toISOString(),
    });
    const next = applySchoolRoster(first.data, school);
    expect(next.data.events).toEqual(first.data.events);
    expect(
      aggregate(next.data.players, next.data.events).find(
        (row) => row.Player === "Carson Brown",
      )?.Goals,
    ).toBe(1);
    expect(dataSchema.safeParse(next.data).success).toBe(true);
  });
});
