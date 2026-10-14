import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const root = await fetch("https://avenyx.xyz/");
const rootHTML = await root.text();
const before = JSON.parse(
  await readFile("test-results/domain-before.json", "utf8"),
);
assert.equal(root.status, before.status);
assert.equal(createHash("sha256").update(rootHTML).digest("hex"), before.hash);
const bare = await fetch("https://avenyx.xyz/lacrosse", { redirect: "manual" });
assert.equal(bare.status, 308);
assert.equal(bare.headers.get("location"), "https://avenyx.xyz/lacrosse/");
assert.equal(
  (await fetch("https://avenyx.xyz/lacrosse/api/health")).status,
  200,
);
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1024, height: 1100 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("https://avenyx.xyz/lacrosse/");
let axe = await new AxeBuilder({ page })
  .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
  .analyze();
console.log(
  "Landing accessibility",
  JSON.stringify(
    axe.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target),
    })),
  ),
);
await page.getByRole("button", { name: "Start a game" }).click();
await page.getByLabel("Team name", { exact: true }).fill("QA Lacrosse");
await page.getByRole("button", { name: "Create team", exact: true }).click();
await page.getByLabel("Jersey", { exact: true }).fill("12");
await page.getByLabel("Name", { exact: true }).fill("QA Player");
await page.getByRole("button", { name: "Add player", exact: true }).click();
await page.getByLabel("Opponent", { exact: true }).fill("QA Opponent");
await page.getByLabel("Opponent jerseys").fill("24");
await page.getByRole("button", { name: "Start tracking" }).click();
await page
  .getByRole("button", { name: /^Field location/ })
  .click({ position: { x: 300, y: 100 } });
await page
  .getByRole("button", { name: /^Goal location/ })
  .click({ position: { x: 60, y: 50 } });
await page.getByRole("button", { name: "Goal", exact: true }).click();
await page.getByText("Saved locally & in cloud", { exact: true }).waitFor();
const saved = await page.evaluate(() =>
  JSON.parse(localStorage.getItem("avenyx-lacrosse-v1")),
);
const cloud = await (
  await context.request.get("https://avenyx.xyz/lacrosse/api/sync", {
    headers: { "X-Workspace-Key": saved.workspace },
  })
).json();
assert.equal(cloud.events.length, 1);
assert.equal(cloud.events[0].result, "goal");
axe = await new AxeBuilder({ page })
  .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
  .analyze();
console.log(
  "Tracker accessibility",
  JSON.stringify(
    axe.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target),
    })),
  ),
);
await page.getByRole("button", { name: "Insights", exact: true }).click();
await page.getByRole("heading", { name: "Player breakdown" }).waitFor();
await page
  .getByRole("button", { name: "Sign in", exact: true })
  .first()
  .click();
await page.getByRole("button", { name: "New here? Create an account" }).click();
await page
  .getByLabel("Email", { exact: true })
  .fill(`live-${crypto.randomUUID()}@example.test`);
await page
  .getByLabel("Password", { exact: true })
  .fill("Live-test-password-long-29");
await page.getByRole("button", { name: "Create account", exact: true }).click();
await page.getByRole("dialog").waitFor({ state: "hidden" });
const downloadPromise = page.waitForEvent("download");
await page.getByRole("button", { name: "Export spreadsheet" }).click();
await (await downloadPromise).saveAs("test-results/live-export.xlsx");
await page.screenshot({
  path: "test-results/live-dashboard.png",
  fullPage: true,
});
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await page.getByRole("heading", { name: "Player breakdown" }).waitFor();
await context.setOffline(true);
await page.reload();
await page.getByRole("heading", { name: "Player breakdown" }).waitFor();
await page.getByRole("button", { name: "Tracker", exact: true }).click();
await page.keyboard.press("p");
await page
  .getByRole("button", { name: /^Field location/ })
  .click({ position: { x: 180, y: 150 } });
assert.equal(await page.locator(".event-row").count(), 2);
await context.setOffline(false);
await page.getByText("Saved locally & in cloud", { exact: true }).waitFor();
const resynced = await (
  await context.request.get("https://avenyx.xyz/lacrosse/api/sync", {
    headers: { "X-Workspace-Key": saved.workspace },
  })
).json();
assert.equal(resynced.events.length, 2);
console.log(
  JSON.stringify({
    rootUnchanged: true,
    liveD1Sync: true,
    offlineReload: true,
    offlineResync: true,
    browserErrors: errors,
  }),
);
// Only delete this test-created workspace's records; user workspaces are untouched.
await context.request.put("https://avenyx.xyz/lacrosse/api/sync", {
  headers: {
    "Content-Type": "application/json",
    "X-Workspace-Key": saved.workspace,
  },
  data: { teams: [], players: [], games: [], events: [] },
});
await browser.close();
assert.equal(errors.length, 0);
