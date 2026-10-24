import { describe, it, expect } from "vitest";
import { demoData } from "../src/demo";
import { gameSchema } from "../src/model";
import { exportRows } from "../src/export";
import { field } from "../src/field";
describe("practice separation and field reference", () => {
  it("keeps legacy records as games and practices explicitly classified", () => {
    const g = demoData().games[0];
    const { kind, ...legacy } = g;
    expect(gameSchema.parse(legacy).kind).toBe("game");
    expect(gameSchema.parse({ ...legacy, kind: "practice" }).kind).toBe(
      "practice",
    );
  });
  it("excludes practice events and sessions from game and season spreadsheets", () => {
    const d = demoData();
    const practice = {
      ...d.games[0],
      id: crypto.randomUUID(),
      kind: "practice" as const,
      opponent: "Shooting reps",
    };
    d.games.push(practice);
    d.events.push({
      ...d.events[0],
      id: crypto.randomUUID(),
      game_id: practice.id,
      side: "offense",
      result: "goal",
      type: "shot",
    });
    const out = exportRows(d, "");
    expect(out.Games).toHaveLength(1);
    expect(out.Events).toHaveLength(24);
    expect(exportRows(d, practice.id).Events).toHaveLength(0);
  });
  it("exports practice-only stats and raw events without game records", () => {
    const d = demoData();
    const practice = {
      ...d.games[0],
      id: crypto.randomUUID(),
      kind: "practice" as const,
      opponent: "Shooting reps",
    };
    d.games.push(practice);
    d.events.push({
      ...d.events[0],
      id: crypto.randomUUID(),
      game_id: practice.id,
      side: "offense",
      result: "goal",
      type: "shot",
    });
    const out = exportRows(d, practice.id, "practice");
    expect(out.Games).toHaveLength(1);
    expect(out.Games[0].kind).toBe("practice");
    expect(out.Events).toHaveLength(1);
    expect(out.Events[0].Kind).toBe("practice");
    expect(out.Players.reduce((n, p) => n + p.Goals, 0)).toBe(1);
    expect(exportRows(d, "", "practice").Events).toHaveLength(1);
    expect(exportRows(d, d.games[0].id, "practice").Games).toHaveLength(0);
  });
  it("matches 110x60 yards, 15-yard goal offsets, 9-foot creases, and 6-foot goals", () => {
    expect(field.length / field.width).toBe(110 / 60);
    expect(field.goals).toEqual([15, 95]);
    expect(field.restraining).toEqual([35, 75]);
    expect(field.creaseRadius * 3).toBe(9);
    expect(field.goalWidth * 3).toBe(6);
    expect(field.wingY).toEqual([10, 50]);
  });
});
