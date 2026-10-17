import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { demoData } from "../src/demo";
import { exportRows, sheet } from "../src/export";
import { importSpreadsheet, mergeImport } from "../src/import";
import { buildAnalysis, matchFacts } from "../src/analysis";
import { uid, type Data, type Play } from "../src/model";
function workbook(data: Data) {
  const rows = exportRows(data, "");
  const b = XLSX.utils.book_new();
  for (const [key, value] of Object.entries(rows))
    XLSX.utils.book_append_sheet(b, sheet(XLSX, value), key);
  return XLSX.write(b, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}
function fixture() {
  const data = demoData(),
    base = data.events[0],
    p = data.players[0],
    goalie = data.players.find((p) => p.position === "Goalie")!;
  const event = (patch: Partial<Play>): Play => ({
    ...base,
    type: "shot",
    goal_x: 0.5,
    goal_y: 0.5,
    shot_type: "overhand",
    result: "goal",
    id: uid(),
    player_id: p.id,
    goalie_id: null,
    ...patch,
  });
  data.events = [
    event({ side: "offense", shot_type: "overhand", result: "goal" }),
    event({ side: "offense", shot_type: "overhand", result: "save" }),
    event({ side: "offense", shot_type: "sidearm", result: "miss" }),
    event({ side: "offense", shot_type: "sidearm", result: "save" }),
    event({ side: "defense", result: "save", goalie_id: goalie.id }),
    event({ side: "defense", result: "save", goalie_id: goalie.id }),
    event({ side: "defense", result: "goal", goalie_id: goalie.id }),
  ];
  return data;
}
describe("spreadsheet imports", () => {
  it("round-trips raw events, goalie references, roster IDs and escaped user text using fresh IDs", async () => {
    const data = fixture();
    data.games[0].opponent = "=A1";
    const parsed = await importSpreadsheet(workbook(data));
    expect(parsed.events).toHaveLength(data.events.length);
    expect(parsed.games[0].opponent).toBe("=A1");
    expect(parsed.games[0].id).not.toBe(data.games[0].id);
    const goalie = parsed.players.find((p) => p.position === "Goalie")!;
    expect(parsed.events.filter((e) => e.goalie_id === goalie.id)).toHaveLength(
      3,
    );
    const merged = mergeImport(data, parsed);
    expect(merged.games).toHaveLength(2);
    expect(merged.events).toHaveLength(14);
    expect(data.games).toHaveLength(1);
  });
  it("imports older workbooks without roster IDs or goalie columns", async () => {
    const data = demoData();
    const rows = exportRows(data, "");
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.json_to_sheet(
        rows.Players.map(({ id, team_id, ...row }) => row),
      ),
      "Players",
    );
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.json_to_sheet(rows.Events),
      "Events",
    );
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.json_to_sheet(rows.Games),
      "Games",
    );
    const incoming = await importSpreadsheet(
      XLSX.write(book, { type: "array", bookType: "xlsx" }),
    );
    expect(incoming.events).toHaveLength(data.events.length);
    expect(incoming.players.filter((p) => !p.opponent)).toHaveLength(
      data.players.filter((p) => !p.opponent).length,
    );
  });
  it("rejects aggregate-only spreadsheets and invalid field coordinates", async () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.json_to_sheet([{ Player: "A", Goals: 3 }]),
      "Players",
    );
    await expect(
      importSpreadsheet(XLSX.write(book, { type: "array", bookType: "xlsx" })),
    ).rejects.toThrow(/Aggregated/);
    const data = fixture();
    data.events[0].field_x = 2;
    await expect(importSpreadsheet(workbook(data))).rejects.toThrow(/invalid/i);
  });
});
describe("objective recorded analysis", () => {
  it("calculates player and goalie percentages from explicit samples", () => {
    const data = fixture(),
      a = buildAnalysis(data, data.games[0].id);
    const player = a.facts.find(
      (f) => f.tags.includes("comparison") && f.tags.includes("player"),
    )!;
    expect(player.text).toContain("1/2 (50%)");
    expect(player.text).toContain("0/2 (0%)");
    const goalie = a.facts.find((f) => f.title.includes("goalie #"))!;
    expect(goalie.text).toContain(
      "2 saves; 1 goals allowed; save percentage 66.7%",
    );
    expect(goalie.eventCount).toBe(3);
    expect(
      a.facts.every((f) =>
        f.eventIds.every((id) => data.events.some((e) => e.id === id)),
      ),
    ).toBe(true);
  });
  it("does not attribute defender shots to untagged goalies or invent strengths", () => {
    const data = fixture();
    data.events = data.events.map((e) => ({ ...e, goalie_id: null }));
    const a = buildAnalysis(data, data.games[0].id);
    expect(a.facts.some((f) => f.title.includes("goalie #"))).toBe(false);
    expect(a.limitations.join(" ")).toContain(
      "no shots have an explicit goalie tag",
    );
    expect(
      matchFacts(a, "Compare James Wilson shot types", data).length,
    ).toBeGreaterThan(0);
  });
});
