import { describe, it, expect } from "vitest";
import { parseRoute, routeHash, views } from "../src/navigation";
const id = "11111111-1111-4111-8111-111111111111";
describe("app routes", () => {
  it("round-trips every screen and keeps legacy hashes working", () => {
    for (const view of views)
      expect(parseRoute(routeHash({ view, id: "" }))).toEqual({ view, id: "" });
    expect(parseRoute("#tracker")).toEqual({ view: "tracker", id: "" });
  });
  it("preserves recording and roster identity in deep links", () => {
    for (const view of [
      "analysis",
      "games",
      "practice",
      "setup",
      "dashboard",
      "practice-insights",
    ] as const)
      expect(parseRoute(routeHash({ view, id }))).toEqual({ view, id });
  });
  it("rejects malformed detail identifiers and unknown screens", () => {
    expect(parseRoute("#analysis:bad")).toEqual({ view: "analysis", id: "" });
    expect(parseRoute("#unknown")).toEqual({ view: "home", id: "" });
    expect(parseRoute("#my-teams:" + id)).toEqual({ view: "my-teams", id: "" });
  });
});
