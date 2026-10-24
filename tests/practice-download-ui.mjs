import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";
import assert from "node:assert/strict";
const base = process.env.TEST_FRONT ?? "https://avenyx.xyz/lacrosse/",
  api = new URL("/lacrosse/api/", base).href;
const browser = await chromium.launch(),
  ctx = await browser.newContext({ viewport: { width: 820, height: 1180 } }),
  page = await ctx.newPage();
const uid = () => crypto.randomUUID(),
  team = uid(),
  opponent = uid(),
  first = uid(),
  second = uid();
try {
  assert.equal(
    (
      await ctx.request.post(api + "auth/register", {
        data: {
          email: `practice-download-${uid()}@example.test`,
          password: "Navigation-test-password-29",
        },
      })
    ).status(),
    200,
  );
  const data = {
    teams: [
      { id: team, name: "History Eagles", created_at: null },
      { id: opponent, name: "Opponent", created_at: null },
    ],
    players: [
      {
        id: uid(),
        team_id: team,
        name: "Test Player",
        number: "1",
        position: "Attack",
        opponent: false,
      },
    ],
    games: [
      {
        id: first,
        team_id: team,
        opponent_team_id: opponent,
        opponent: "First recording",
        kind: "game",
        date: "2026-10-19",
        location: "",
      },
      {
        id: second,
        team_id: team,
        opponent_team_id: opponent,
        opponent: "Second practice",
        kind: "practice",
        date: "2026-10-19",
        location: "",
      },
    ],
    events: [],
  };
  assert.equal((await ctx.request.put(api + "sync", { data })).status(), 200);
  await page.goto(base + "privacy/");
  await page
    .getByRole("heading", { name: "Privacy policy", exact: true })
    .waitFor();
  assert.equal(
    await page
      .locator("main")
      .getByRole("link", { name: "Stripe", exact: true })
      .count(),
    1,
  );
  await page.goto(base + "#my-games");
  await page
    .getByRole("button", { name: "Download Second practice", exact: true })
    .click();
  await page.waitForURL("**/#practice-insights:" + second);
  await page
    .getByRole("heading", { name: "Every rep tells a story.", exact: true })
    .waitFor();
  assert.equal(
    await page.locator(".filter-bar select").first().inputValue(),
    second,
  );
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page
      .getByRole("button", { name: "Download spreadsheet", exact: true })
      .click(),
  ]);
  assert.equal(download.suggestedFilename(), "lacrosse-practice.xlsx");
  const path = await download.path();
  const wb = XLSX.read(readFileSync(path), { type: "buffer" });
  assert.deepEqual(wb.SheetNames, ["Players", "Events", "Games"]);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.Games);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "practice");
  assert.equal(rows[0].id, second);
  const [csv] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download CSV", exact: true }).click(),
  ]);
  assert.match(csv.suggestedFilename(), /\.csv$/);
  const me = await (await ctx.request.get(api + "auth/me")).json();
  assert.equal(me.freeGame.game_id, second);
  const blocked = await ctx.request.post(api + "export", {
    data: { gameId: first, format: "xlsx", kind: "game" },
  });
  assert.equal(blocked.status(), 402);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Download spreadsheet", exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/tmp/lacrosse-practice-download-mobile.png" });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    "Download page must fit a phone viewport",
  );
  await page.goBack();
  await page.getByRole("heading", { name: "My games", exact: true }).waitFor();
  console.log(
    "Privacy page, selected-practice XLSX and CSV downloads, workbook scope, free entitlement and paid gate passed.",
  );
} finally {
  await ctx.request.put(api + "sync", {
    data: { teams: [], players: [], games: [], events: [] },
  });
  await browser.close();
}
