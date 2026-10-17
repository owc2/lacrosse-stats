import { describe, it, expect, vi } from "vitest";
import { deleteGames, deleteRoster } from "../src/library-actions";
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
    expect(next.players).toEqual(d.players);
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
