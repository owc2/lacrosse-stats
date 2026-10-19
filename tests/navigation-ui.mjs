import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base = process.env.TEST_FRONT ?? "https://avenyx.xyz/lacrosse/",
  api = new URL("/lacrosse/api/", base).href;
const browser = await chromium.launch(),
  ctx = await browser.newContext(),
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
          email: `navigation-${uid()}@example.test`,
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
  await page.goto(base);
  await page
    .getByRole("button", { name: "Your account", exact: true })
    .waitFor();
  async function menu(name) {
    await page
      .getByRole("button", { name: "Your account", exact: true })
      .click();
    await page.getByRole("button", { name, exact: true }).click();
  }
  await menu("My games");
  await page.getByRole("heading", { name: "My games", exact: true }).waitFor();
  const length = await page.evaluate(() => history.length);
  await menu("My games");
  assert.equal(await page.evaluate(() => history.length), length);
  await page
    .getByRole("button", { name: "Analyze First recording", exact: true })
    .click();
  await page.waitForURL("**/#analysis:" + first);
  await page.getByRole("button", { name: "Open tracker", exact: true }).click();
  await page.waitForURL("**/#games:" + first);
  await page
    .getByRole("heading", { name: "Game timeline", exact: true })
    .waitFor();
  await page.goBack();
  await page.waitForURL("**/#analysis:" + first);
  await page.goBack();
  await page.getByRole("heading", { name: "My games", exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Analyze Second practice", exact: true })
    .click();
  await page.waitForURL("**/#analysis:" + second);
  await page.getByRole("button", { name: "Open tracker", exact: true }).click();
  await page.waitForURL("**/#practice:" + second);
  await page
    .getByRole("heading", { name: "Practice timeline", exact: true })
    .waitFor();
  await page.goBack();
  await page.waitForURL("**/#analysis:" + second);
  await page.goForward();
  await page
    .getByRole("heading", { name: "Practice timeline", exact: true })
    .waitFor();
  await page.reload();
  await page
    .getByRole("heading", { name: "Practice timeline", exact: true })
    .waitFor();
  assert.equal(new URL(page.url()).hash, "#practice:" + second);
  await menu("My teams");
  await page
    .getByRole("button", { name: "Open team History Eagles", exact: true })
    .click();
  await page.waitForURL("**/#setup:" + team);
  await page.getByLabel("Account roster", { exact: true }).waitFor();
  assert.equal(
    await page.getByLabel("Account roster", { exact: true }).inputValue(),
    team,
  );
  await page.goBack();
  await page.getByRole("heading", { name: "My teams", exact: true }).waitFor();
  await page.goForward();
  await page.waitForURL("**/#setup:" + team);
  await page.evaluate(() => {
    location.hash = "dictionary";
  });
  await page
    .getByRole("heading", { name: "Keep every tag consistent." })
    .waitFor();
  console.log(
    "Live Back/Forward, per-recording history, reload, roster detail links, duplicate-click prevention and external hash navigation passed.",
  );
} finally {
  await ctx.request.put(api + "sync", {
    data: { teams: [], players: [], games: [], events: [] },
  });
  await browser.close();
}
