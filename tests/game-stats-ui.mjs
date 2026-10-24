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
          email: `game-stats-${uid()}@example.test`,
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
  const save = page.getByRole("button", { name: "Save event", exact: true });
  await page.goto(base + "#games:" + first);
  await page
    .getByRole("heading", { name: "Game timeline", exact: true })
    .waitFor();
  assert.equal(await save.isDisabled(), true);
  await page
    .getByRole("button", { name: /^Field location/ })
    .click({ position: { x: 200, y: 100 } });
  await page
    .getByRole("button", { name: /^Goal location/ })
    .click({ position: { x: 100, y: 80 } });
  await page.getByRole("button", { name: "Goal", exact: true }).click();
  assert.equal(
    await page.locator(".event-row").count(),
    0,
    "Result is a draft until Save",
  );
  await save.click();
  await page.locator(".event-row").first().waitFor();
  assert.equal(await page.locator(".event-row").count(), 1);
  const labels = [
    "Ground ball",
    "Turnover",
    "Caused turnover",
    "Assist",
    "Faceoff won",
    "Faceoff lost",
    "Clear successful",
    "Clear failed",
    "Penalty",
  ];
  for (const [index, name] of labels.entries()) {
    await page.getByRole("button", { name, exact: true }).click();
    assert.equal(
      await page.getByRole("button", { name: /^Field location/ }).count(),
      0,
    );
    assert.equal(await page.locator(".event-row").count(), index + 1);
    await save.click();
    assert.equal(await page.locator(".event-row").count(), index + 2);
  }
  await page
    .getByRole("button", { name: "Edit ground ball event", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  assert.equal(
    await dialog.getByRole("button", { name: /^Field location/ }).count(),
    0,
  );
  await dialog
    .getByLabel("Notes", { exact: true })
    .fill("Recovered loose ball");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await dialog.waitFor({ state: "detached" });
  await page.keyboard.press("d");
  await page
    .getByRole("button", { name: /^Field location/ })
    .click({ position: { x: 200, y: 100 } });
  assert.equal(
    await page.locator(".event-row").count(),
    10,
    "Dodge location does not auto-save",
  );
  await save.click();
  assert.equal(await page.locator(".event-row").count(), 11);
  await page.getByRole("button", { name: /Undo last event/ }).click();
  assert.equal(await page.locator(".event-row").count(), 10);
  await page
    .getByText("Saved to your account", { exact: true })
    .first()
    .waitFor();
  const saved = await (await ctx.request.get(api + "sync")).json();
  const gameEvents = saved.events.filter((e) => e.game_id === first);
  assert.equal(gameEvents.length, 10);
  for (const e of gameEvents.filter((e) => e.type !== "shot")) {
    assert.equal(e.field_x, null);
    assert.equal(e.field_y, null);
    assert.equal(e.result, null);
  }
  assert.equal(
    gameEvents.find((e) => e.type === "ground_ball").notes,
    "Recovered loose ball",
  );
  const bad = {
    ...saved,
    events: [
      {
        ...gameEvents.find((e) => e.type === "ground_ball"),
        id: uid(),
        game_id: second,
      },
    ],
  };
  assert.equal(
    (await ctx.request.put(api + "sync", { data: bad })).status(),
    400,
    "API blocks game counters in practice",
  );
  await page.goto(base + "#practice:" + second);
  await page
    .getByRole("heading", { name: "Practice timeline", exact: true })
    .waitFor();
  for (const name of labels)
    assert.equal(
      await page.getByRole("button", { name, exact: true }).count(),
      0,
    );
  await page
    .getByRole("button", { name: /^Field location/ })
    .click({ position: { x: 200, y: 100 } });
  await page
    .getByRole("button", { name: /^Goal location/ })
    .click({ position: { x: 100, y: 80 } });
  await page.getByRole("button", { name: "Goal", exact: true }).click();
  assert.equal(await page.locator(".event-row").count(), 0);
  await save.click();
  assert.equal(await page.locator(".event-row").count(), 1);
  await page
    .getByText("Saved to your account", { exact: true })
    .first()
    .waitFor();
  await page.reload();
  await page.locator(".event-row").first().waitFor();
  assert.equal(await page.locator(".event-row").count(), 1);
  console.log(
    "Explicit Save for game/practice, nine game-only stats without locations, editing, Undo, persistence and server practice exclusion passed.",
  );
} finally {
  await ctx.request.put(api + "sync", {
    data: { teams: [], players: [], games: [], events: [] },
  });
  await browser.close();
}
