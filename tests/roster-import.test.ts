import { describe, it, expect, vi } from "vitest";
import { deleteGames, deleteRoster, rosterTeams } from "../src/library-actions";
import { demoData } from "../src/demo";
import { dataSchema } from "../server/validation";
import {
  parseRosterOutput,
  validRosterURL,
  rosterImportRoute,
} from "../server/roster-import";
const roster = {
  name: "Test team",
  players: [{ name: "Alex Smith", number: "12", position: "Attack" }],
};
describe("roster imports and library deletion", () => {
  it("deletes only the selected recording and its events", () => {
    const d = demoData(),
      id = d.games[0].id;
    const next = deleteGames(d, new Set([id]));
    expect(next.games.some((g) => g.id === id)).toBe(false);
    expect(next.events.some((e) => e.game_id === id)).toBe(false);
    expect(next.players.filter((p) => !p.opponent)).toEqual(
      d.players.filter((p) => !p.opponent),
    );
    expect(dataSchema.safeParse(next).success).toBe(true);
  });
  it("deletes linked recordings, players and roster without dangling references", () => {
    const d = demoData(),
      id = d.games[0].team_id;
    const next = deleteRoster(d, id);
    expect(next.teams.some((t) => t.id === id)).toBe(false);
    expect(next.players.some((p) => p.team_id === id)).toBe(false);
    expect(
      next.games.some((g) => g.team_id === id || g.opponent_team_id === id),
    ).toBe(false);
    expect(dataSchema.safeParse(next).success).toBe(true);
    expect(
      dataSchema.safeParse(deleteRoster(d, d.games[0].opponent_team_id))
        .success,
    ).toBe(true);
  });
  it("removes all three practice placeholders when deleting their roster", () => {
    const source = demoData();
    const team = source.games[0].team_id;
    const game = source.games[0];
    const placeholders = Array.from({ length: 3 }, () => ({
      id: crypto.randomUUID(),
      name: "Shooting practice",
      created_at: new Date().toISOString(),
    }));
    const data = {
      teams: [...source.teams.filter((t) => t.id === team), ...placeholders],
      players: source.players.filter((p) => p.team_id === team),
      games: placeholders.map((t) => ({
        ...game,
        id: crypto.randomUUID(),
        opponent_team_id: t.id,
        kind: "practice" as const,
      })),
      events: [],
    };
    expect(dataSchema.safeParse(data).success).toBe(true);
    const next = deleteRoster(data, team);
    expect(next).toEqual({ teams: [], players: [], games: [], events: [] });
    expect(rosterTeams(next)).toEqual([]);
    // Existing artifacts are hidden without guessing which empty rows to erase.
    expect(rosterTeams({ ...next, teams: placeholders })).toEqual([]);
  });
  it("keeps a shared opponent placeholder until its last recording is deleted", () => {
    const d = demoData(),
      first = d.games[0];
    const copy = { ...first, id: crypto.randomUUID() };
    const source = { ...d, games: [...d.games, copy] };
    const next = deleteGames(source, new Set([first.id]));
    expect(next.teams.some((t) => t.id === first.opponent_team_id)).toBe(true);
    expect(next.games.some((g) => g.id === copy.id)).toBe(true);
    expect(dataSchema.safeParse(next).success).toBe(true);
  });
  it("validates AI output and refuses duplicate or invented-format numbers", () => {
    expect(parseRosterOutput({ response: JSON.stringify(roster) })).toEqual(
      roster,
    );
    expect(() =>
      parseRosterOutput({
        ...roster,
        players: [...roster.players, ...roster.players],
      }),
    ).toThrow(/Duplicate/);
    expect(() =>
      parseRosterOutput({
        ...roster,
        players: [{ ...roster.players[0], number: "N/A" }],
      }),
    ).toThrow();
  });
  it("restricts URL fetches including redirect targets to public HTTPS hosts", () => {
    expect(
      validRosterURL(
        "https://hopkinssports.jhu.edu/sports/mens-lacrosse/roster",
      ).hostname,
    ).toBe("hopkinssports.jhu.edu");
    for (const u of [
      "http://school.edu",
      "https://127.0.0.1",
      "https://localhost",
      "https://user:password@school.edu",
      "https://school.edu:8080",
    ])
      expect(() => validRosterURL(u)).toThrow();
  });
  it("blocks private DNS destinations before fetching website content", async () => {
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () =>
        Response.json({ Answer: [{ type: 1, data: "127.0.0.1" }] }),
      );
    const run = vi.fn();
    const env = {
      DB: {
        prepare: (sql: string) => ({
          bind() {
            return this;
          },
          first: async () =>
            sql.includes("JOIN users")
              ? {
                  id: "11111111-1111-4111-8111-111111111111",
                  email: "owner@example.test",
                }
              : { attempts: 1 },
        }),
      },
      AI: { run },
    } as unknown as Env;
    try {
      const res = await rosterImportRoute(
        new Request("https://avenyx.xyz/lacrosse/api/roster-import", {
          method: "POST",
          headers: { Cookie: "lacrosse_session=fixture" },
          body: JSON.stringify({ url: "https://example.com/roster" }),
        }),
        env,
      );
      expect(res.status).toBe(400);
      expect(await res.text()).toContain("public website");
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(run).not.toHaveBeenCalled();
    } finally {
      fetcher.mockRestore();
    }
  });
  it("requires authentication before invoking AI", async () => {
    const run = vi.fn();
    const env = {
      DB: {
        prepare: () => ({
          bind() {
            return this;
          },
          first: async () => null,
        }),
      },
      AI: { run },
    } as unknown as Env;
    const res = await rosterImportRoute(
      new Request("https://avenyx.xyz/lacrosse/api/roster-import", {
        method: "POST",
        body: JSON.stringify({ text: "12 Alex Smith" }),
      }),
      env,
    );
    expect(res.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });
});

describe("explicit roster position mapping", () => {
  it("maps faceoff variants to F/O and short-stick variants to Short Stick", async () => {
    const { normalizeRosterPosition, playerSchema } =
      await import("../src/model");
    for (const label of [
      "faceoff",
      "Faceoff Specialist",
      "Faceoff FO 5'10\" 190 lbs",
      "face-off",
      "FO",
      "F/O",
    ])
      expect(normalizeRosterPosition(label)).toBe("F/O");
    for (const label of [
      "short stick",
      "Short Stick SS 6'0\" 190 lbs",
      "short-stick",
    ])
      expect(normalizeRosterPosition(label)).toBe("Short Stick");
    expect(normalizeRosterPosition("SSDM")).toBe("SSDM");
    expect(
      playerSchema.parse({
        id: crypto.randomUUID(),
        team_id: crypto.randomUUID(),
        name: "Player",
        number: "5",
        position: "Short Stick",
        opponent: false,
      }).position,
    ).toBe("Short Stick");
    expect(
      parseRosterOutput({
        name: "Roster",
        players: [
          { name: "Faceoff Player", number: "2", position: "Faceoff" },
          { name: "Short Stick Player", number: "5", position: "short stick" },
        ],
      }).players.map((p) => p.position),
    ).toEqual(["F/O", "Short Stick"]);
  });
  it("restores website positions by jersey and name when AI misclassifies them", async () => {
    const { restoreSourcePositions } = await import("../server/roster-page");
    const players = [
      { name: "Walter Zhao", number: "2", position: "Midfield" as const },
      { name: "Liam Burke", number: "5", position: "SSDM" as const },
      { name: "Different Player", number: "12", position: "Defense" as const },
    ];
    const source =
      "Jersey #2 | Player name: Walter Zhao | Position: Faceoff FO\nJersey #5 | Player name: Liam Burke | Position: Short Stick SS\nJersey #12 | Player name: Another Player | Position: Faceoff";
    expect(
      restoreSourcePositions(players, source).map((p) => p.position),
    ).toEqual(["F/O", "Short Stick", "Defense"]);
  });
});
