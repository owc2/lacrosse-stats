import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { demoData } from "../src/demo";
import {
  aggregate,
  eventSchema,
  gameEventTypes,
  uid,
  type Play,
} from "../src/model";
import { dataSchema } from "../server/validation";
import { exportRows, sheet } from "../src/export";
import { importSpreadsheet } from "../src/import";
import { buildAnalysis } from "../src/analysis";
function fixture() {
  const data = demoData();
  data.events = gameEventTypes.map((type): Play => ({
    ...data.events[0],
    id: uid(),
    type,
    side: "offense",
    field_x: null,
    field_y: null,
    goal_x: null,
    goal_y: null,
    shot_type: null,
    result: null,
    beat_defender: null,
    goalie_id: null,
  }));
  return data;
}
describe("game-only stat integrity", () => {
  it("accepts game stats without invented coordinates and rejects shot details or missing shot coordinates", () => {
    const data = fixture();
    expect(dataSchema.safeParse(data).success).toBe(true);
    for (const e of data.events)
      expect(eventSchema.safeParse(e).success).toBe(true);
    expect(
      eventSchema.safeParse({ ...data.events[0], field_x: 0.5 }).success,
    ).toBe(false);
    expect(
      eventSchema.safeParse({ ...data.events[0], type: "shot" }).success,
    ).toBe(false);
    expect(
      eventSchema.safeParse({ ...data.events[0], type: "dodge" }).success,
    ).toBe(false);
    expect(
      eventSchema.safeParse({ ...data.events[0], result: "goal" }).success,
    ).toBe(false);
  });
  it("blocks every game-only stat in practice at the data boundary", () => {
    const data = fixture();
    data.games[0].kind = "practice";
    for (const e of data.events)
      expect(dataSchema.safeParse({ ...data, events: [e] }).success).toBe(
        false,
      );
  });
  it("counts each stat once without adding shots or inferred goals, including faceoff rate", () => {
    const data = fixture();
    const rows = aggregate(data.players, data.events);
    const row = rows.find(
      (r) =>
        r.Jersey ===
        data.players.find((p) => p.id === data.events[0].player_id)!.number,
    )!;
    expect(row["Ground balls"]).toBe(1);
    expect(row.Turnovers).toBe(1);
    expect(row["Caused turnovers"]).toBe(1);
    expect(row.Assists).toBe(1);
    expect(row.Points).toBe(1);
    expect(row["Faceoff %"]).toBe(50);
    expect(row["Clears successful"]).toBe(1);
    expect(row["Clears failed"]).toBe(1);
    expect(row.Penalties).toBe(1);
    expect(row.Shots).toBe(0);
    expect(row.Goals).toBe(0);
  });
  it("round-trips game stats and absent locations through the downloadable workbook and analysis", async () => {
    const data = fixture(),
      rows = exportRows(data, data.games[0].id),
      wb = XLSX.utils.book_new();
    for (const [key, value] of Object.entries(rows))
      XLSX.utils.book_append_sheet(wb, sheet(XLSX, value), key);
    const restored = await importSpreadsheet(
      XLSX.write(wb, { type: "array", bookType: "xlsx" }),
    );
    expect(restored.events.map((e) => e.type)).toEqual([...gameEventTypes]);
    expect(
      restored.events.every((e) => e.field_x === null && e.field_y === null),
    ).toBe(true);
    expect(rows.Games[0]).toHaveProperty("Ground ball", 1);
    const practice = demoData();
    practice.games[0].kind = "practice";
    expect(exportRows(practice, "", "practice").Players[0]).not.toHaveProperty(
      "Ground balls",
    );
    expect(exportRows(practice, "", "practice").Games[0]).not.toHaveProperty(
      "Ground ball",
    );
    const analysis = buildAnalysis(data, data.games[0].id);
    expect(
      analysis.facts.some(
        (f) =>
          f.text.includes("Ground ball: 1") && f.text.includes("Turnover: 1"),
      ),
    ).toBe(true);
  });
});
