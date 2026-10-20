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
  await page
    .getByRole("heading", { name: "Recording analyst", exact: true })
    .waitFor();
  // The in-app return button must preserve the browser's forward stack too.
  await page
    .getByRole("main")
    .getByRole("button", { name: "My games", exact: true })
    .click();
  await page.getByRole("heading", { name: "My games", exact: true }).waitFor();
  await page.goForward();
  await page.waitForURL("**/#analysis:" + first);
  await page
    .getByRole("heading", { name: "Recording analyst", exact: true })
    .waitFor();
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
  await page
    .getByRole("heading", { name: "Recording analyst", exact: true })
    .waitFor();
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
  const editor = page.getByRole("dialog", { name: "Edit roster", exact: true });
  await editor.waitFor();
  assert.equal(new URL(page.url()).hash, "#my-teams");
  assert.equal(
    await editor.getByLabel("Account roster", { exact: true }).count(),
    0,
  );
  await editor
    .getByLabel("Team name", { exact: true })
    .fill("Renamed History Eagles");
  await editor.getByLabel("Jersey", { exact: true }).fill("99");
  await editor.getByLabel("Name", { exact: true }).fill("Modal Player");
  await editor.getByRole("button", { name: "Add player", exact: true }).click();
  const beforeSave = await (await ctx.request.get(api + "sync")).json();
  assert.equal(
    beforeSave.teams.find((t) => t.id === team).name,
    "History Eagles",
  );
  await editor
    .getByRole("button", { name: "Save roster", exact: true })
    .click();
  await editor.waitFor({ state: "detached" });
  await page
    .getByRole("button", {
      name: "Open team Renamed History Eagles",
      exact: true,
    })
    .waitFor();
  const saved = await (await ctx.request.get(api + "sync")).json();
  assert.equal(
    saved.teams.find((t) => t.id === team).name,
    "Renamed History Eagles",
  );
  assert.equal(
    saved.players.some((p) => p.name === "Modal Player"),
    true,
  );
  await page.reload();
  await page
    .getByRole("button", {
      name: "Open team Renamed History Eagles",
      exact: true,
    })
    .click();
  await editor.waitFor();
  assert.equal(
    await editor.getByLabel("Team name", { exact: true }).inputValue(),
    "Renamed History Eagles",
  );
  await editor
    .getByLabel("Team name", { exact: true })
    .fill("Discard this draft");
  await page.keyboard.press("Escape");
  const prompt = page.getByRole("alertdialog", {
    name: "Unsaved Changes Were Made",
    exact: true,
  });
  await prompt.waitFor();
  const colors = await prompt
    .getByRole("button", { name: "Save", exact: true })
    .evaluate((e) => ({
      background: getComputedStyle(e).backgroundColor,
      color: getComputedStyle(e).color,
    }));
  assert.deepEqual(colors, {
    background: "rgb(0, 0, 0)",
    color: "rgb(255, 255, 255)",
  });
  const exitColors = await prompt
    .getByRole("button", { name: "Exit", exact: true })
    .evaluate((e) => ({
      background: getComputedStyle(e).backgroundColor,
      color: getComputedStyle(e).color,
      border: getComputedStyle(e).borderTopColor,
    }));
  assert.deepEqual(exitColors, {
    background: "rgb(255, 255, 255)",
    color: "rgb(185, 28, 28)",
    border: "rgb(185, 28, 28)",
  });
  await prompt.getByRole("button", { name: "Exit", exact: true }).click();
  await editor.waitFor({ state: "detached" });
  assert.equal(new URL(page.url()).hash, "#my-teams");
  await page
    .getByRole("button", {
      name: "Open team Renamed History Eagles",
      exact: true,
    })
    .click();
  await editor.waitFor();
  assert.equal(
    await editor.getByLabel("Team name", { exact: true }).inputValue(),
    "Renamed History Eagles",
  );
  await editor
    .getByRole("button", { name: "Close roster editor", exact: true })
    .click();
  await editor.waitFor({ state: "detached" });
  assert.equal(
    await page
      .getByRole("button", {
        name: "Open team Renamed History Eagles",
        exact: true,
      })
      .evaluate((e) => e === document.activeElement),
    true,
  );
  await page
    .getByRole("button", {
      name: "Open team Renamed History Eagles",
      exact: true,
    })
    .click();
  await editor.waitFor();
  await editor.getByLabel("Jersey", { exact: true }).fill("88");
  await editor.getByLabel("Name", { exact: true }).fill("Unsaved Form Player");
  await editor
    .getByRole("button", { name: "Close roster editor", exact: true })
    .click();
  await prompt.waitFor();
  await page.keyboard.press("Escape");
  await prompt.waitFor({ state: "detached" });
  await editor.waitFor();
  assert.equal(
    await editor.getByLabel("Name", { exact: true }).inputValue(),
    "Unsaved Form Player",
  );
  await editor
    .getByRole("button", { name: "Close roster editor", exact: true })
    .click();
  await prompt.waitFor();
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  await editor.waitFor({ state: "detached" });
  const savedPrompt = await (await ctx.request.get(api + "sync")).json();
  assert.equal(
    savedPrompt.players.some(
      (p) => p.name === "Unsaved Form Player" && p.number === "88",
    ),
    true,
  );
  await page.goBack();
  await page
    .getByRole("heading", { name: "Practice timeline", exact: true })
    .waitFor();
  await page.goForward();
  await page.getByRole("heading", { name: "My teams", exact: true }).waitFor();
  await page.evaluate(() => {
    location.hash = "dictionary";
  });
  await page
    .getByRole("heading", { name: "Keep every tag consistent." })
    .waitFor();
  console.log(
    "Live Back/Forward, per-recording history, reload, in-place roster modal editing/saving, unsaved prompts with Save/Exit, draft preservation and focus restoration, duplicate-click prevention and external hash navigation passed.",
  );
} finally {
  await ctx.request.put(api + "sync", {
    data: { teams: [], players: [], games: [], events: [] },
  });
  await browser.close();
}
