import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
await page.goto("http://localhost:5173/lacrosse/");
await page.getByRole("button", { name: "Explore a demo" }).click();
const data = await page.evaluate(() =>
  JSON.parse(localStorage.getItem("avenyx-lacrosse-v1")),
);
const bad = await browser.newContext();
const recover = await bad.newPage();
await recover.goto("http://localhost:5173/lacrosse/");
await recover.evaluate(() =>
  localStorage.setItem("avenyx-lacrosse-v1", "broken-preserved-data"),
);
await recover.reload();
await recover
  .getByRole("heading", { name: "Let’s recover your data." })
  .waitFor();
assert.equal(
  await recover.evaluate(() => localStorage.getItem("avenyx-lacrosse-v1")),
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
  () => JSON.parse(localStorage.getItem("avenyx-lacrosse-v1")).data,
);
assert.deepEqual(restored, data.data);
await page.getByRole("button", { name: "New game", exact: true }).click();
await page.getByLabel("Team name", { exact: true }).fill("Quota Test");
await page.getByRole("button", { name: "Create team", exact: true }).click();
await page.evaluate(() => {
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (k === "avenyx-lacrosse-v1")
      throw new DOMException("Storage full", "QuotaExceededError");
    return original.call(this, k, v);
  };
});
await page.getByLabel("Jersey", { exact: true }).fill("9");
await page.getByLabel("Name", { exact: true }).fill("Unsaved Player");
await page.getByRole("button", { name: "Add player", exact: true }).click();
await page
  .getByText("Couldn’t save on this device. Storage is full or unavailable.", {
    exact: true,
  })
  .first()
  .waitFor();
assert.equal(await page.locator(".roster-list>div").count(), 0);
console.log(
  "Corrupt-data preservation, backup restore, and storage-quota failure handling passed.",
);
await browser.close();
