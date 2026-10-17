import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
const base = process.env.TEST_FRONT ?? "http://localhost:8790/lacrosse/",
  api = new URL("/lacrosse/api/", base).href;
const browser = await chromium.launch(),
  context = await browser.newContext({
    viewport: { width: 1194, height: 834 },
  }),
  page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const email = `library-ui-${crypto.randomUUID()}@example.test`,
  password = "Library-test-password-29";
const register = await context.request.post(api + "auth/register", {
  data: { email, password },
});
assert.equal(register.status(), 200);
const [team, opp, attacker, goalie, game, practice] = Array.from(
  { length: 6 },
  () => crypto.randomUUID(),
);
const events = Array.from({ length: 7 }, (_, i) => ({
  id: crypto.randomUUID(),
  game_id: game,
  player_id: attacker,
  team_id: team,
  opponent_player_id: null,
  goalie_id: i > 3 ? goalie : null,
  side: i > 3 ? "defense" : "offense",
  type: "shot",
  period: 1,
  clock: `14:0${i}`,
  video_time: null,
  field_x: 0.8,
  field_y: 0.5,
  goal_x: 0.5,
  goal_y: 0.5,
  shot_type: i < 2 ? "overhand" : "sidearm",
  result: i === 0 || i === 6 ? "goal" : i === 2 ? "miss" : "save",
  situation: "even",
  beat_defender: null,
  notes: "",
  created_at: new Date(Date.now() + i * 1000).toISOString(),
}));
const data = {
  teams: [
    {
      id: team,
      name: "Account Eagles",
      created_at: "2026-10-17T12:00:00.000Z",
    },
    { id: opp, name: "Opponent", created_at: null },
  ],
  players: [
    {
      id: attacker,
      team_id: team,
      name: "Taylor Smith",
      number: "12",
      position: "Attack",
      opponent: false,
    },
    {
      id: goalie,
      team_id: team,
      name: "Alex Keeper",
      number: "30",
      position: "Goalie",
      opponent: false,
    },
  ],
  games: [
    {
      id: game,
      team_id: team,
      opponent: "Eagles matchup",
      opponent_team_id: opp,
      date: "2026-10-17",
      location: "Home field",
      kind: "game",
    },
    {
      id: practice,
      team_id: team,
      opponent: "Eagles practice",
      opponent_team_id: opp,
      date: "2026-10-16",
      location: "Training field",
      kind: "practice",
    },
  ],
  events,
};
assert.equal((await context.request.put(api + "sync", { data })).status(), 200);
await page.goto(base);
await page.getByRole("button", { name: "Your account" }).waitFor();
await page.getByRole("button", { name: "Your account" }).click();
assert.deepEqual(
  await page.locator("#account-navigation > button").allTextContents(),
  ["My games", "My teams", "Subscriptions"],
);
await page.getByRole("button", { name: "My games", exact: true }).click();
await page.getByRole("heading", { name: "My games", exact: true }).waitFor();
assert.equal(await page.locator(".library-row").count(), 2);
assert.match(
  await page.locator(".library-row").first().innerText(),
  /Game.*Eagles matchup.*Account Eagles.*2026-10-17.*7 events/s,
);
await page.getByRole("button", { name: "Analyze Eagles matchup" }).click();
await page.getByRole("heading", { name: "Recording analyst" }).waitFor();
await page.getByText("Recorded session", { exact: true }).waitFor();
assert.match(await page.locator(".chat-messages").innerText(), /66.7%/);
assert.match(await page.locator(".chat-messages").innerText(), /1\/2 \(50%\)/);
await page
  .getByLabel("Ask about this recording")
  .fill("What drills should we do?");
await page.getByRole("button", { name: "Send question" }).click();
await page
  .getByText(
    /I can report recorded outcomes, but cannot provide recommendations/,
  )
  .waitFor();
await page.screenshot({
  path: "test-results/account-analysis-ipad.png",
  fullPage: true,
});
if (base.startsWith("https:")) {
  const response = await context.request.post(api + "analysis", {
    data: {
      gameId: game,
      question: "What are Taylor Smith's overhand shot results?",
    },
  });
  assert.equal(response.status(), 200);
  const result = await response.json();
  console.log({
    inferenceMode: result.mode,
    matchedFacts: result.selectedIds.length,
  });
  assert.equal(result.mode, "AI fact matching");
  assert.ok(result.selectedIds.length > 0);
}
await page.getByRole("button", { name: "Your account" }).click();
await page.getByRole("button", { name: "My teams", exact: true }).click();
await page.getByRole("heading", { name: "My teams", exact: true }).waitFor();
assert.equal(await page.locator(".library-row").count(), 1);
assert.match(
  await page.locator(".library-row").innerText(),
  /Account Eagles.*2 players.*2 recordings.*Created/s,
);
await page.getByRole("button", { name: "Your account" }).click();
await page.getByRole("button", { name: "Subscriptions", exact: true }).click();
await page
  .getByRole("heading", { name: "Subscriptions", exact: true })
  .waitFor();
assert.match(await page.locator(".subscription-panel").innerText(), /\$20/);
const download = await context.request.post(api + "export", {
  data: { gameId: game, format: "xlsx" },
});
assert.equal(download.status(), 200);
const bytes = await download.body();
await page.getByRole("button", { name: "Your account" }).click();
await page.getByRole("button", { name: "My games", exact: true }).click();
await page
  .locator('input[type="file"]')
  .setInputFiles({
    name: "saved-game.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: bytes,
  });
await page.getByRole("heading", { name: "Ready to import" }).waitFor();
await page.getByRole("button", { name: "Add to my games" }).click();
await page.getByText("Imported 1 recording.", { exact: true }).waitFor();
assert.equal(await page.locator(".library-row").count(), 3);
await page.reload();
await page.getByRole("heading", { name: "My games", exact: true }).waitFor();
await page
  .getByRole("button", { name: "Analyze Eagles matchup" })
  .first()
  .waitFor();
assert.equal(await page.locator(".library-row").count(), 3);
// Current account cannot read another account's recording, even with its UUID.
const other = await browser.newContext();
await other.request.post(api + "auth/register", {
  data: { email: `other-${crypto.randomUUID()}@example.test`, password },
});
assert.equal(
  (
    await other.request.post(api + "analysis", { data: { gameId: game } })
  ).status(),
  404,
);
await other.close();
for (const width of [1194, 390]) {
  await page.setViewportSize({ width, height: 900 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  let audit = await new AxeBuilder({ page })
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
  await page
    .getByRole("button", { name: "Analyze Eagles matchup" })
    .first()
    .click();
  await page.getByText("Recorded session", { exact: true }).waitFor();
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
  await page.getByRole("button", { name: "My games", exact: true }).click();
}
assert.deepEqual(errors, []);
await context.request.put(api + "sync", {
  data: { teams: [], players: [], games: [], events: [] },
});
await browser.close();
console.log(
  "Account menu order, game/team rows, factual analysis, recommendation refusal, XLSX import, persistence, account isolation and iPad/phone accessibility passed.",
);
