import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const page = await context.newPage();
let violations = 0;
for (const scheme of ["light", "dark"]) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto("http://localhost:5173/lacrosse/");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  for (const mode of ["login", "register"]) {
    if (mode === "register")
      await page
        .getByRole("button", { name: "New here? Create an account" })
        .click();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    console.log(
      scheme,
      mode,
      JSON.stringify(
        result.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => n.target),
        })),
      ),
    );
    violations += result.violations.length;
  }
  await page.getByRole("button", { name: "Close account" }).click();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
}
await page.screenshot({
  path: "test-results/monochrome-phone.png",
  fullPage: true,
});
await page.setViewportSize({ width: 1440, height: 1000 });
await page.emulateMedia({ colorScheme: "light" });
await page.waitForTimeout(300);
await page.screenshot({
  path: "test-results/monochrome-desktop.png",
  fullPage: true,
});
await browser.close();
assert.equal(violations, 0);
