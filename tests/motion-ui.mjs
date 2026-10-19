import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base = process.env.TEST_FRONT ?? "https://avenyx.xyz/lacrosse/";
const browser = await chromium.launch(),
  ctx = await browser.newContext(),
  page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  await page.goto(base);
  await page.getByRole("button", { name: "New session", exact: true }).click();
  await page
    .getByRole("heading", { name: "What are you tracking?", exact: true })
    .waitFor();
  assert.equal(await page.locator("main").getAttribute("data-page"), "new");
  await page.getByRole("button", { name: /Track a game/ }).click();
  await page
    .getByRole("heading", { name: "Make it your team.", exact: true })
    .waitFor();
  await page.goBack();
  await page
    .getByRole("heading", { name: "What are you tracking?", exact: true })
    .waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.navDirection),
    "back",
  );
  await page.goForward();
  await page
    .getByRole("heading", { name: "Make it your team.", exact: true })
    .waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.navDirection),
    "forward",
  );
  await page
    .locator("header")
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  assert.equal(
    await dialog.evaluate((e) => getComputedStyle(e).animationName),
    "modal-pop-in",
  );
  await dialog
    .getByRole("button", { name: "Close account", exact: true })
    .click();
  assert.equal(await dialog.getAttribute("data-closing"), "true");
  await dialog.waitFor({ state: "detached" });
  // Older browsers use an incoming-content animation and retain working history.
  await page.evaluate(() => {
    document.startViewTransition = undefined;
  });
  await page
    .getByRole("button", { name: "Lacrosse Stats home", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Lacrosse Stats. Effortless." })
    .waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "New session", exact: true }).click();
  await page
    .getByRole("heading", { name: "What are you tracking?", exact: true })
    .waitFor();
  await page
    .locator("header")
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  await dialog.waitFor();
  assert.equal(
    await dialog.evaluate((e) => getComputedStyle(e).animationName),
    "none",
  );
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
  console.log(
    "Page slide direction, Back/Forward, modal open/close animations, browser fallback and reduced motion passed.",
  );
} finally {
  await browser.close();
}
