import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(process.env.TEST_FRONT ?? "http://localhost:5173/lacrosse/");
await page.getByRole("button", { name: "New session" }).click();
await page.getByRole("button", { name: /Track a game/ }).click();
await page
  .getByLabel("School", { exact: true })
  .selectOption("johns-hopkins-men-2027");
await page.getByText("Carson Brown", { exact: true }).waitFor();
assert.equal(await page.locator(".roster-list>div").count(), 60);
let snap = await page.evaluate(() =>
  JSON.parse(sessionStorage.getItem("lacrosse-guest-session")),
);
const ids = snap.data.players.map((p) => p.id);
await page
  .getByRole("button", { name: "Update school roster", exact: true })
  .click();
snap = await page.evaluate(() =>
  JSON.parse(sessionStorage.getItem("lacrosse-guest-session")),
);
assert.deepEqual(
  snap.data.players.map((p) => p.id),
  ids,
);
assert.equal(snap.data.teams.length, 1);
assert.equal(
  await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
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
      nodes: v.nodes.map((n) => n.target),
    })),
  ),
);
await page.screenshot({
  path: "test-results/roster-phone.png",
  fullPage: true,
});
await page.getByLabel("Opponent", { exact: true }).fill("Maryland");
await page.getByRole("button", { name: "Start tracking", exact: true }).click();
await page
  .getByRole("button", { name: "Select Carson Brown, jersey 1" })
  .waitFor();
assert.equal(await page.locator(".player-grid>button").count(), 60);
await page
  .getByRole("button", { name: "Select Dash Lamitie, jersey 99" })
  .click();
assert.equal(
  await page
    .getByRole("button", { name: "Select Dash Lamitie, jersey 99" })
    .getAttribute("aria-pressed"),
  "true",
);
await page.reload();
assert.equal(await page.locator(".player-grid>button").count(), 60);
await page.getByRole("button", { name: "New session" }).click();
await page.getByRole("button", { name: /Track a game/ }).click();
assert.equal(
  await page.getByLabel("School", { exact: true }).inputValue(),
  "johns-hopkins-men-2027",
);
assert.equal(errors.length, 0);
console.log(
  "School dropdown: 60 players, idempotent update, phone accessibility, game setup, player selection, reload preservation passed.",
);
await browser.close();
