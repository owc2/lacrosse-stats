import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
const base = process.env.TEST_FRONT ?? "http://localhost:8790/lacrosse/";
const browser = await chromium.launch();
for (const width of [390, 1440]) {
  const context = await browser.newContext({
    viewport: { width, height: 1000 },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  await page.goto(base);
  const palette = await page.evaluate(() => ({
    scheme: getComputedStyle(document.documentElement).colorScheme,
    bg: getComputedStyle(document.documentElement)
      .getPropertyValue("--bg")
      .trim(),
    field: getComputedStyle(document.querySelector(".diagram.field"))
      .getPropertyValue("--field-bg")
      .trim(),
  }));
  assert.equal(palette.scheme, "light");
  assert.equal(palette.bg, "#fafafa");
  assert.equal(palette.field, "#21663e");
  await page.screenshot({
    path: `test-results/light-landing-${width}.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  assert.equal(
    await page.getByRole("button", { name: "Continue with Apple" }).count(),
    0,
  );
  await page.getByRole("button", { name: "Continue with Google" }).waitFor();
  await page
    .getByRole("button", { name: "New here? Create an account" })
    .click();
  assert.doesNotMatch(
    await page.getByRole("dialog").innerText(),
    /\$20|\/month/,
  );
  let audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.equal(
    audit.violations.length,
    0,
    JSON.stringify(audit.violations.map((v) => v.id)),
  );
  await page.getByRole("button", { name: "Close account" }).click();
  await page.getByRole("button", { name: "Explore a demo" }).click();
  await page.getByRole("heading", { name: "Game timeline" }).waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  audit = await new AxeBuilder({ page })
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
  await page.screenshot({
    path: `test-results/light-tracker-${width}.png`,
    fullPage: true,
  });
  await page.emulateMedia({ colorScheme: "light" });
  assert.equal(
    await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--bg")
        .trim(),
    ),
    palette.bg,
  );
  await context.close();
}
await browser.close();
console.log(
  "Fixed light monochrome theme, green field, Apple removed, pricing-free signup, phone/desktop accessibility passed.",
);
