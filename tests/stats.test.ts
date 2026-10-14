import { describe, it, expect } from "vitest";
import { aggregate, eventSchema, type Play } from "../src/model";
import { demoData } from "../src/demo";
import { exportRows } from "../src/export";
import { dataSchema } from "../worker/validation";
describe("stat tracking integrity", () => {
  it("keeps defense out of offensive shooting and counts goal/save as on target", () => {
    const d = demoData(),
      p = d.players[0];
    const base = d.events[0];
    const events: Play[] = [
      { ...base, type: "shot", side: "offense", result: "goal" },
      { ...base, type: "shot", side: "offense", result: "save" },
      { ...base, type: "shot", side: "offense", result: "post" },
      { ...base, type: "shot", side: "defense", result: "goal" },
    ];
    const r = aggregate([p], events)[0];
    expect(r.Shots).toBe(3);
    expect(r.Goals).toBe(1);
    expect(r["Shooting %"]).toBe(33.3);
    expect(r["Shots on goal"]).toBe(2);
    expect(r["Goals against"]).toBe(1);
  });
  it("rejects missing shot placement and out-of-field coordinates", () => {
    const d = demoData();
    const shot = d.events.find((e) => e.type === "shot")!;
    expect(eventSchema.safeParse({ ...shot, goal_x: null }).success).toBe(
      false,
    );
    expect(eventSchema.safeParse({ ...shot, field_x: 1.1 }).success).toBe(
      false,
    );
  });
  it("rejects cross-team event references and duplicate IDs", () => {
    const d = demoData();
    expect(dataSchema.safeParse(d).success).toBe(true);
    expect(
      dataSchema.safeParse({
        ...d,
        events: [{ ...d.events[0], team_id: d.games[0].opponent_team_id }],
      }).success,
    ).toBe(false);
    expect(
      dataSchema.safeParse({ ...d, players: [...d.players, d.players[0]] })
        .success,
    ).toBe(false);
  });
  it("exports only the selected game and retains every raw coordinate and defender", () => {
    const d = demoData(),
      other = crypto.randomUUID();
    d.games.push({ ...d.games[0], id: other, opponent: "Other" });
    d.events.push({ ...d.events[0], id: crypto.randomUUID(), game_id: other });
    const out = exportRows(d, d.games[0].id);
    expect(out.Games).toHaveLength(1);
    expect(out.Events).toHaveLength(24);
    expect(out.Events[0].field_x).toBe(d.events[0].field_x);
    expect(out.Events[0].player_id).toBe(d.events[0].player_id);
    expect(exportRows(d, "").Events).toHaveLength(25);
  });
});
