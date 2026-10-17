import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base = process.env.TEST_FRONT ?? "https://avenyx.xyz/lacrosse/";
const browser = await chromium.launch();
const context = await browser.newContext({
    viewport: { width: 1194, height: 834 },
  }),
  page = await context.newPage();
const api = new URL("/lacrosse/api/", base).href;
try {
  const res = await context.request.post(api + "auth/register", {
    data: {
      email: `roster-ui-${crypto.randomUUID()}@example.test`,
      password: "Roster-test-password-29",
    },
  });
  assert.equal(res.status(), 200);
  await page.goto(base + "#my-teams");
  await page.getByRole("button", { name: "Add new roster +" }).click();
  await page
    .getByLabel("Player text", { exact: true })
    .fill(
      " ".repeat(60000) +
        "Test Falcons lacrosse roster\n12 Alex Smith Attack\n30 Jordan Keeper Goalie",
    );
  await page.getByRole("button", { name: "Create preview with AI" }).click();
  await page
    .getByRole("heading", { name: /Review roster/ })
    .waitFor({ timeout: 90000 });
  assert.equal(
    await page.getByLabel("Player 1 name", { exact: true }).inputValue(),
    "Alex Smith",
  );
  assert.equal(
    await page.getByLabel("Player 2 number", { exact: true }).inputValue(),
    "30",
  );
  await page.getByLabel("Team name", { exact: true }).fill("AI Test Falcons");
  await page.getByRole("button", { name: "Save roster", exact: true }).click();
  await page
    .getByRole("button", { name: "Open team AI Test Falcons", exact: true })
    .waitFor();
  await page.waitForTimeout(1500);
  await page.reload();
  await page
    .getByRole("button", { name: "Open team AI Test Falcons", exact: true })
    .waitFor();
  const saved = await (await context.request.get(api + "sync")).json();
  const opp = crypto.randomUUID(),
    game = crypto.randomUUID();
  saved.teams.push({
    id: opp,
    name: "Opponent",
    created_at: new Date().toISOString(),
  });
  saved.games.push({
    id: game,
    team_id: saved.teams[0].id,
    opponent_team_id: opp,
    opponent: "Delete test game",
    date: "2026-10-17",
    location: "",
    kind: "game",
  });
  assert.equal(
    (await context.request.put(api + "sync", { data: saved })).status(),
    200,
  );
  await page.goto(base + "#my-games");
  await page.reload();
  await page
    .getByRole("button", { name: "Analyze Delete test game", exact: true })
    .waitFor();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Delete Delete test game", exact: true })
    .click();
  await page.getByRole("heading", { name: "No recordings yet." }).waitFor();
  await page.waitForTimeout(1500);
  await page.reload();
  await page.getByRole("heading", { name: "No recordings yet." }).waitFor();
  await page.goto(base + "#my-teams");
  await page.reload();
  await page
    .getByRole("button", { name: "Open team AI Test Falcons", exact: true })
    .waitFor();
  page.once("dialog", (d) => d.dismiss());
  await page
    .getByRole("button", { name: "Delete roster AI Test Falcons", exact: true })
    .click();
  assert.equal(
    await page
      .getByRole("button", { name: "Open team AI Test Falcons", exact: true })
      .count(),
    1,
  );
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Delete roster AI Test Falcons", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open team AI Test Falcons", exact: true })
    .waitFor({ state: "detached" });
  await page.waitForTimeout(1500);
  await page.reload();
  await page
    .getByRole("button", { name: "Open team AI Test Falcons", exact: true })
    .waitFor({ state: "detached" });
  console.log(
    "Live 70B roster extraction, editable preview, save/reload, cancel deletion, confirm deletion and persisted removal passed.",
  );
} finally {
  await context.request.put(api + "sync", {
    data: { teams: [], players: [], games: [], events: [] },
  });
  await browser.close();
}
