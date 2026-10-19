import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base = process.env.TEST_FRONT ?? "http://localhost:8790/lacrosse/";
const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
await page.goto(base);
await page.getByRole("button", { name: "Explore a demo" }).click();
const data = await page.evaluate(() =>
  JSON.parse(sessionStorage.getItem("lacrosse-guest-session")),
);
const bad = await browser.newContext();
const recover = await bad.newPage();
await recover.goto(base);
await recover.evaluate(() =>
  sessionStorage.setItem("lacrosse-guest-session", "broken-preserved-data"),
);
await recover.reload();
await recover
  .getByRole("heading", { name: "Let’s recover your data." })
  .waitFor();
assert.equal(
  await recover.evaluate(() =>
    sessionStorage.getItem("lacrosse-guest-session"),
  ),
  "broken-preserved-data",
);
await recover.locator("input[type=file]").setInputFiles({
  name: "backup.json",
  mimeType: "application/json",
  buffer: Buffer.from(
    JSON.stringify({
      version: 1,
      workspace: data.workspace,
      data: data.data,
    }),
  ),
});
await recover
  .getByRole("heading", { name: "Lacrosse Stats. Effortless." })
  .waitFor();
const restored = await recover.evaluate(
  () => JSON.parse(sessionStorage.getItem("lacrosse-guest-session")).data,
);
assert.deepEqual(restored, {
  ...data.data,
  teams: data.data.teams.map((t) => ({ created_at: null, ...t })),
  games: data.data.games.map((g) => ({ kind: "game", ...g })),
  events: data.data.events.map((e) => ({ goalie_id: null, ...e })),
});
await page.getByRole("button", { name: "New session" }).click();
await page.getByRole("button", { name: /Track a game/ }).click();
await page.getByLabel("Team name", { exact: true }).fill("Quota Test");
await page.getByRole("button", { name: "Create team", exact: true }).click();
await page.evaluate(() => {
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (k === "lacrosse-guest-session")
      throw new DOMException("Storage full", "QuotaExceededError");
    return original.call(this, k, v);
  };
});
await page.getByLabel("Jersey", { exact: true }).fill("9");
await page.getByLabel("Name", { exact: true }).fill("Unsaved Player");
await page.getByRole("button", { name: "Add player", exact: true }).click();
await page.getByRole("button", { name: "Save roster", exact: true }).click();
await page
  .getByText("Couldn’t save on this device. Storage is full or unavailable.", {
    exact: true,
  })
  .first()
  .waitFor();
assert.equal(await page.locator(".roster-list>div").count(), 1);
assert.equal(
  await page.evaluate(() =>
    JSON.parse(
      sessionStorage.getItem("lacrosse-guest-session"),
    ).data.players.some((p) => p.name === "Unsaved Player"),
  ),
  false,
);
console.log(
  "Corrupt-data preservation, backup restore, and storage-quota failure handling passed.",
);
await browser.close();
