import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1024, height: 1000 },
});
const page = await context.newPage();
const base = process.env.TEST_FRONT ?? "http://localhost:8790/lacrosse/";
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(base);
await page.getByRole("button", { name: "New session" }).click();
await page.getByRole("button", { name: /Track practice/ }).click();
await page.getByLabel("Team name", { exact: true }).fill("Test Eagles");
await page.getByRole("button", { name: "Create team", exact: true }).click();
await page.getByLabel("Jersey", { exact: true }).fill("1");
await page.getByLabel("Name", { exact: true }).fill("Test Player");
await page.getByRole("button", { name: "Add player", exact: true }).click();
await page.getByRole("button", { name: "Save roster", exact: true }).click();
await page.getByRole("button", { name: "Edit team", exact: true }).waitFor();
await page.getByLabel("Practice name", { exact: true }).fill("Shooting reps");
await page.getByRole("button", { name: "Start tracking", exact: true }).click();
await page.getByRole("heading", { name: "Practice timeline" }).waitFor();
await page
  .getByRole("button", { name: /^Field location/ })
  .click({ position: { x: 240, y: 100 } });
await page
  .getByRole("button", { name: /^Goal location/ })
  .click({ position: { x: 60, y: 50 } });
await page.getByRole("button", { name: "Goal", exact: true }).click();
await page.getByRole("button", { name: "Save event", exact: true }).click();
let saved = await page.evaluate(() =>
  JSON.parse(sessionStorage.getItem("lacrosse-guest-session")),
);
assert.equal(saved.data.games[0].kind, "practice");
assert.equal(saved.data.events.length, 1);
assert.equal(await page.locator(".diagram.field text").count(), 0);
const geometry = await page
  .locator(".diagram.field")
  .first()
  .evaluate((svg) => ({
    viewBox: svg.getAttribute("viewBox"),
    color: getComputedStyle(svg).getPropertyValue("--field-bg"),
  }));
assert.equal(geometry.viewBox, "0 0 660 360");
assert.equal(geometry.color.trim(), "#21663e");
await page.getByRole("button", { name: "View practice insights" }).click();
await page.getByRole("heading", { name: "Every rep tells a story." }).waitFor();
assert.equal(
  await page.getByRole("button", { name: "Export spreadsheet" }).count(),
  0,
);
assert.equal(
  await page.locator(".metric").nth(1).locator("strong").textContent(),
  "1",
);
await page.getByRole("button", { name: "Lacrosse Stats home" }).click();
await page.getByRole("button", { name: "Insights", exact: true }).click();
assert.equal(
  await page.locator(".metric").nth(1).locator("strong").textContent(),
  "0",
);
await page.getByRole("button", { name: "New session" }).click();
await page.getByRole("button", { name: /Track a game/ }).click();
await page.getByLabel("Opponent", { exact: true }).fill("Maryland");
await page.getByRole("button", { name: "Start tracking", exact: true }).click();
await page.getByRole("heading", { name: "Game timeline" }).waitFor();
assert.equal(await page.locator(".event-row").count(), 0);
await page.getByRole("button", { name: "Lacrosse Stats home" }).click();
await page.getByRole("button", { name: /Shooting reps/ }).click();
assert.equal(await page.locator(".event-row").count(), 1);
await page.reload();
await page.getByRole("heading", { name: "Practice timeline" }).waitFor();
assert.equal(await page.locator(".event-row").count(), 1);
for (const width of [1024, 390]) {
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
        nodes: v.nodes.map((n) => n.target),
      })),
    ),
  );
  await page.screenshot({
    path: `test-results/practice-${width}.png`,
    fullPage: true,
  });
}
assert.equal(errors.length, 0);
console.log(
  "Practice creation/logging/reload, game/stat separation, proportional green field, desktop/phone accessibility passed.",
);
await browser.close();
