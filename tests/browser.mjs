import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch({ headless: true });
await mkdir("test-results", { recursive: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("http://localhost:5173/lacrosse/");
await page
  .getByRole("heading", { name: /Lacrosse,\s*play by play\./ })
  .waitFor();
await page.screenshot({
  path: "test-results/landing-desktop.png",
  fullPage: true,
});
await page.getByRole("button", { name: "Explore a demo" }).click();
await page
  .getByRole("button", { name: "Select James Wilson, jersey 11" })
  .click();
const initial = await page.locator(".event-row").count();
await page
  .getByRole("button", { name: /^Field location/ })
  .click({ position: { x: 300, y: 130 } });
await page
  .getByRole("button", { name: /^Goal location/ })
  .click({ position: { x: 80, y: 60 } });
await page.getByRole("button", { name: "Goal", exact: true }).click();
await page.getByRole("button", { name: "Save event", exact: true }).click();
if ((await page.locator(".event-row").count()) !== initial + 1)
  throw Error("Shot was not saved");
await page.keyboard.press("d");
await page
  .getByRole("button", { name: /^Field location/ })
  .click({ position: { x: 250, y: 170 } });
await page.getByRole("button", { name: "Save event", exact: true }).click();
if ((await page.locator(".event-row").count()) !== initial + 2)
  throw Error("Dodge was not saved");
await page.getByRole("button", { name: /Undo last event/ }).click();
if ((await page.locator(".event-row").count()) !== initial + 1)
  throw Error("Undo failed");
await page
  .locator(".event-row")
  .first()
  .getByRole("button", { name: /Edit/ })
  .click();
await page.getByLabel("Notes", { exact: true }).fill("Test note");
await page.getByRole("button", { name: "Save changes" }).click();
await page.reload();
if ((await page.locator(".event-row").count()) !== initial + 1)
  throw Error("Reload lost events");
await page.screenshot({
  path: "test-results/tracker-desktop.png",
  fullPage: true,
});
await page.getByRole("button", { name: "Insights", exact: true }).click();
await page.getByRole("heading", { name: "Player breakdown" }).waitFor();
await page
  .getByRole("button", { name: "Sign in", exact: true })
  .first()
  .click();
await page.getByRole("button", { name: "New here? Create an account" }).click();
await page
  .getByLabel("Email", { exact: true })
  .fill(`qa-${crypto.randomUUID()}@example.test`);
await page
  .getByLabel("Password", { exact: true })
  .fill("Test-password-long-enough-27");
await page.getByRole("button", { name: "Create account", exact: true }).click();
await page.getByRole("dialog").waitFor({ state: "hidden" });
const dl = page.waitForEvent("download");
await page.getByRole("button", { name: "Export spreadsheet" }).click();
const download = await dl;
await download.saveAs("test-results/export.xlsx");
await page.screenshot({
  path: "test-results/dashboard-desktop.png",
  fullPage: true,
});
for (const [name, width, height] of [
  ["ipad", 820, 1180],
  ["phone", 390, 844],
]) {
  await page.setViewportSize({ width, height });
  await page.getByRole("button", { name: "Lacrosse Stats home" }).click();
  await page.screenshot({
    path: `test-results/landing-${name}.png`,
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Resume your game", exact: true })
    .click();
  await page.screenshot({
    path: `test-results/tracker-${name}.png`,
    fullPage: true,
  });
  if (
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
  )
    throw Error(`${name} horizontal overflow`);
}
await page.emulateMedia({ colorScheme: "dark" });
await page.screenshot({
  path: "test-results/tracker-dark.png",
  fullPage: true,
});
console.log(
  JSON.stringify({
    browserErrors: errors,
    events: initial + 1,
    export: download.suggestedFilename(),
  }),
);
await browser.close();
if (errors.length) process.exit(1);
