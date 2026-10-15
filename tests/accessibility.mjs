import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1024, height: 1100 },
});
const page = await context.newPage();
let failures = 0;
for (const scheme of ["light", "dark"]) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto("http://localhost:5173/lacrosse/");
  await page.getByRole("button", { name: "Lacrosse Stats home" }).click();
  for (const view of [
    "landing",
    "tracker",
    "dashboard",
    "dictionary",
    "setup",
  ]) {
    if (view === "tracker")
      await page
        .getByRole("button", { name: /Explore a demo|Resume your game/ })
        .click();
    if (view === "dashboard")
      await page.getByRole("button", { name: "Insights", exact: true }).click();
    if (view === "dictionary")
      await page.getByRole("button", { name: "Playbook", exact: true }).click();
    if (view === "setup") {
      await page.getByRole("button", { name: "New session" }).click();
      await page.getByRole("button", { name: /Track a game/ }).click();
    }
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    console.log(
      scheme,
      view,
      JSON.stringify(
        result.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            reason: n.failureSummary,
          })),
        })),
      ),
    );
    failures += result.violations.length;
  }
}
await browser.close();
if (failures) process.exit(1);
