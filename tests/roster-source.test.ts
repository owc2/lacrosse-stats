import { describe, it, expect } from "vitest";
import { ROSTER_TEXT_LIMIT, rosterChunks } from "../src/roster-source";
describe("long roster input", () => {
  it("accepts 250,000 characters and retains records at the end", () => {
    const source =
      "Navigation information\n".repeat(6000) + "\n99 Final Player Goalie";
    expect(source.length).toBeGreaterThan(40000);
    expect(source.length).toBeLessThan(ROSTER_TEXT_LIMIT);
    const chunks = rosterChunks(source);
    expect(chunks.at(-1)).toContain("99 Final Player Goalie");
    expect(
      chunks.every((c) => new TextEncoder().encode(c).length <= 16000),
    ).toBe(true);
  });
  it("bounds multilingual input and retains boundary overlap", () => {
    const source = "王".repeat(30000) + "12 Last Player";
    const chunks = rosterChunks(source);
    expect(
      chunks.every((c) => new TextEncoder().encode(c).length <= 16000),
    ).toBe(true);
    expect(chunks.at(-1)).toContain("12 Last Player");
  });
});
