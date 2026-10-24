import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
const base = process.env.TEST_FRONT ?? "http://localhost:8790/lacrosse/";
const [a, b, opp, pa, pb, pc, practiceA, practiceB, game] = Array.from(
  { length: 9 },
  () => crypto.randomUUID(),
);
const data = {
  teams: [
    { id: a, name: "Imported Falcons" },
    { id: b, name: "Imported Owls" },
    { id: opp, name: "Opponent" },
  ],
  players: [
    {
      id: pa,
      team_id: a,
      name: "Zoë O’Neill",
      number: "07",
      position: "Attack",
      opponent: false,
    },
    {
      id: pb,
      team_id: a,
      name: "Sam Rivera",
      number: "42",
      position: "Midfield",
      opponent: false,
    },
    {
      id: pc,
      team_id: b,
      name: "Jordan Chen",
      number: "88",
      position: "Defense",
      opponent: false,
    },
  ],
  games: [
    {
      id: practiceA,
      team_id: a,
      opponent: "Falcons reps",
      opponent_team_id: opp,
      date: "2026-10-17",
      location: "",
      kind: "practice",
    },
    {
      id: practiceB,
      team_id: b,
      opponent: "Owls reps",
      opponent_team_id: opp,
      date: "2026-10-17",
      location: "",
      kind: "practice",
    },
    {
      id: game,
      team_id: a,
      opponent: "Game opponent",
      opponent_team_id: opp,
      date: "2026-10-17",
      location: "",
      kind: "game",
    },
  ],
  events: [],
};
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 1000 },
});
const page = await context.newPage();
await context.addInitScript(
  ({ data, workspace }) => {
    if (!sessionStorage.getItem("lacrosse-guest-session"))
      sessionStorage.setItem(
        "lacrosse-guest-session",
        JSON.stringify({ data, workspace, revision: 1, synced: 0 }),
      );
  },
  { data, workspace: crypto.randomUUID() },
);
await page.goto(base);
await page.getByRole("button", { name: /Falcons reps/ }).click();
const search = page.getByRole("searchbox", { name: "Search players" });
await search.waitFor();
const sidebar = await page.locator(".player-card").boundingBox(),
  field = await page.locator(".tracker-card").boundingBox();
assert.ok(sidebar.x + sidebar.width <= field.x);
await search.fill("ZOE");
assert.equal(await page.locator(".player-grid button").count(), 1);
await page
  .getByRole("button", { name: "Select Zoë O’Neill, jersey 07" })
  .click();
await search.fill("#07");
assert.equal(await page.locator(".player-grid button").count(), 1);
await search.fill("42 rivera");
await page
  .getByRole("button", { name: "Select Sam Rivera, jersey 42" })
  .click();
await search.fill("not a player");
await page.getByText("No matching players.", { exact: true }).waitFor();
assert.equal(
  await page.locator(".selected-player strong").innerText(),
  "Sam Rivera",
);
await page.getByRole("button", { name: "Clear search", exact: true }).click();
assert.equal(await page.locator(".player-grid button").count(), 2);
await search.fill("");
await search.pressSequentially("pick");
assert.equal(await search.inputValue(), "pick");
assert.equal(
  await page
    .locator(".event-types button")
    .filter({ hasText: "Shot" })
    .getAttribute("aria-pressed"),
  "true",
);
await search.fill("");
await page
  .getByRole("button", { name: /^Field location/ })
  .click({ position: { x: 200, y: 120 } });
await page
  .getByRole("button", { name: /^Goal location/ })
  .click({ position: { x: 60, y: 50 } });
await page.getByRole("button", { name: "Goal", exact: true }).click();
await page.getByRole("button", { name: "Save event", exact: true }).click();
assert.equal(
  await page.evaluate(
    () =>
      JSON.parse(sessionStorage.getItem("lacrosse-guest-session")).data
        .events[0].player_id,
  ),
  pb,
);
await page
  .getByRole("combobox", { name: "Current practice" })
  .selectOption(practiceB);
await search.fill("chen");
assert.equal(await page.locator(".player-grid button").count(), 1);
await search.fill("88");
await page
  .getByRole("button", { name: "Select Jordan Chen, jersey 88" })
  .waitFor();
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({
  path: "test-results/practice-search-desktop.png",
  fullPage: true,
});
for (const width of [1280, 820, 390]) {
  await page.setViewportSize({ width, height: 1000 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.equal(
    audit.violations.length,
    0,
    JSON.stringify(
      audit.violations.map((v) => ({
        id: v.id,
        targets: v.nodes.map((n) => n.target),
      })),
    ),
  );
}
await page.screenshot({
  path: "test-results/practice-search-phone.png",
  fullPage: true,
});
await page.setViewportSize({ width: 1280, height: 1000 });
await page.getByRole("button", { name: "Lacrosse Stats home" }).click();
await page.getByRole("button", { name: /Game opponent/ }).click();
assert.equal(
  await page.getByRole("searchbox", { name: "Search players" }).count(),
  0,
);
const gameSidebar = await page.locator(".player-card").boundingBox(),
  gameField = await page.locator(".tracker-card").boundingBox();
assert.ok(gameSidebar.x >= gameField.x + gameField.width);
await browser.close();
console.log(
  "Practice sidebar left; name, number, combined and accent-insensitive search; arbitrary imported rosters; selection/tag preservation; game layout; desktop/iPad/phone accessibility passed.",
);
