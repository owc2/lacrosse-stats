import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
const base = process.env.TEST_FRONT ?? "http://localhost:8790/lacrosse/";
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1024, height: 1000 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(base);
assert.equal(
  await page
    .locator("nav")
    .getByRole("button", { name: "Games", exact: true })
    .count(),
  0,
);
assert.equal(
  await page
    .locator("nav")
    .getByRole("button", { name: "Practice", exact: true })
    .count(),
  0,
);
await page.getByRole("button", { name: "New session" }).click();
await page.getByRole("heading", { name: "What are you tracking?" }).waitFor();
await page.getByRole("button", { name: /Track practice/ }).click();
await page.getByLabel("Team name", { exact: true }).fill("Test Eagles");
await page.getByRole("button", { name: "Create team", exact: true }).click();
await page.getByLabel("Jersey", { exact: true }).fill("1");
await page.getByLabel("Name", { exact: true }).fill("Test Player");
await page.getByRole("button", { name: "Add player", exact: true }).click();
await page.getByRole("button", { name: "Save roster", exact: true }).click();
await page.getByRole("button", { name: "Edit team", exact: true }).waitFor();
await page
  .getByLabel("Practice name", { exact: true })
  .fill("Account practice");
await page.getByRole("button", { name: "Start tracking", exact: true }).click();
await page
  .getByRole("button", { name: /^Field location/ })
  .click({ position: { x: 240, y: 100 } });
await page
  .getByRole("button", { name: /^Goal location/ })
  .click({ position: { x: 60, y: 50 } });
await page.getByRole("button", { name: "Goal", exact: true }).click();
await page.getByRole("button", { name: "Save event", exact: true }).click();
assert.equal(await page.locator(".event-row").count(), 1);
let guest = await page.evaluate(() =>
  JSON.parse(sessionStorage.getItem("lacrosse-guest-session")),
);
assert.equal(guest.data.events.length, 1);
assert.equal(
  await page.evaluate(() => localStorage.getItem("avenyx-lacrosse-v1")),
  null,
);
await page.reload();
await page.getByRole("heading", { name: "Practice timeline" }).waitFor();
assert.equal(await page.locator(".event-row").count(), 1);
const newTab = await context.newPage();
await newTab.goto(base);
assert.equal(await newTab.locator(".recording-library").count(), 0);
await newTab.close();
await page
  .getByRole("button", { name: "Sign in", exact: true })
  .first()
  .click();
await page.getByRole("button", { name: "Continue with Google" }).waitFor();
assert.equal(
  await page.getByRole("button", { name: "Continue with Apple" }).count(),
  0,
);
await page.getByRole("button", { name: "New here? Create an account" }).click();
const email = `ui-${crypto.randomUUID()}@example.test`,
  password = "Test-ui-password-29";
await page.getByLabel("Email", { exact: true }).fill(email);
await page.getByLabel("Password", { exact: true }).fill(password);
await page.getByRole("button", { name: "Create account", exact: true }).click();
await page.getByRole("button", { name: "Your account" }).waitFor();
await page.getByText("Saved to your account", { exact: true }).waitFor();
assert.equal(await page.locator(".event-row").count(), 1);
assert.equal(
  await page.evaluate(() => sessionStorage.getItem("lacrosse-guest-session")),
  null,
);
const cloud = await (
  await context.request.get(new URL("/lacrosse/api/sync", base).href)
).json();
assert.equal(cloud.events.length, 1);
const second = await browser.newContext();
const secondPage = await second.newPage();
await secondPage.goto(base);
await secondPage.getByRole("button", { name: "Sign in", exact: true }).click();
await secondPage.getByLabel("Email", { exact: true }).fill(email);
await secondPage.getByLabel("Password", { exact: true }).fill(password);
await secondPage
  .getByRole("button", { name: "Sign in", exact: true })
  .last()
  .click();
await secondPage.getByRole("button", { name: "Your account" }).waitFor();
await secondPage.getByRole("button", { name: /Account practice/ }).click();
await secondPage
  .getByRole("button", { name: "Open tracker", exact: true })
  .click();
await secondPage.getByRole("heading", { name: "Practice timeline" }).waitFor();
assert.equal(await secondPage.locator(".event-row").count(), 1);
await page.getByRole("button", { name: "New session" }).click();
await page.getByRole("button", { name: /Track a game/ }).click();
await page.getByLabel("Opponent", { exact: true }).fill("Maryland");
await page.getByRole("button", { name: "Start tracking", exact: true }).click();
await page.getByRole("heading", { name: "Game timeline" }).waitFor();
await page.getByText("Saved to your account", { exact: true }).waitFor();
// Signed-in exports remain behind the server's one-game allowance.
await page.getByRole("button", { name: "Insights", exact: true }).click();
const download = page.waitForEvent("download");
await page
  .getByRole("button", { name: "Export spreadsheet", exact: true })
  .click();
assert.match((await download).suggestedFilename(), /\.xlsx$/);
await page.getByRole("button", { name: "Your account" }).click();
await page.getByRole("button", { name: "Subscriptions", exact: true }).click();
await page.getByRole("button", { name: "Account settings & sign out" }).click();
await page.getByRole("button", { name: "Sign out", exact: true }).click();
await page
  .getByRole("button", { name: "Sign in", exact: true })
  .first()
  .waitFor();
await page.getByRole("button", { name: "Lacrosse Stats home" }).click();
assert.equal(await page.locator(".recording-library").count(), 0);
await page.getByRole("button", { name: "New session" }).click();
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
    path: `test-results/new-session-${width}.png`,
    fullPage: true,
  });
}
assert.deepEqual(errors, []);
await context.request.post(new URL("/lacrosse/api/auth/login", base).href, {
  data: { email, password },
});
await context.request.put(new URL("/lacrosse/api/sync", base).href, {
  data: { teams: [], players: [], games: [], events: [] },
});
await browser.close();
console.log(
  "New chooser, temporary guests, account promotion, cross-device recordings, logout isolation, XLSX, and desktop/phone accessibility passed.",
);
