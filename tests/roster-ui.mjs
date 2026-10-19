import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base = process.env.TEST_FRONT ?? "https://avenyx.xyz/lacrosse/";
const api = new URL("/lacrosse/api/", base).href;
const browser = await chromium.launch(),
  owner = await browser.newContext(),
  other = await browser.newContext(),
  guest = await browser.newContext();
const uid = () => crypto.randomUUID();
const a = uid(),
  b = uid(),
  foreign = uid();
const fixture = (teams) => ({
  teams: teams.map(([id, name]) => ({
    id,
    name,
    created_at: new Date().toISOString(),
  })),
  players: teams.map(([id], i) => ({
    id: uid(),
    team_id: id,
    name: `Uploaded Player ${i + 1}`,
    number: String(i + 1),
    position: "Attack",
    opponent: false,
  })),
  games: [],
  events: [],
});
async function register(context) {
  assert.equal(
    (
      await context.request.post(api + "auth/register", {
        data: {
          email: `account-rosters-${uid()}@example.test`,
          password: "Account-rosters-test-29",
        },
      })
    ).status(),
    200,
  );
}
try {
  await register(owner);
  await register(other);
  assert.equal(
    (
      await owner.request.put(api + "sync", {
        data: fixture([
          [a, "Uploaded Eagles"],
          [b, "Uploaded Falcons"],
        ]),
      })
    ).status(),
    200,
  );
  assert.equal(
    (
      await other.request.put(api + "sync", {
        data: fixture([[foreign, "Private Other Account"]]),
      })
    ).status(),
    200,
  );
  const page = await owner.newPage();
  for (const [hash, kind, id, name] of [
    ["setup", "game", b, "Account game"],
    ["practice-setup", "practice", a, "Account practice"],
  ]) {
    await page.goto(base + "#" + hash);
    await page.reload();
    const select = page.getByLabel("Account roster", { exact: true });
    await select.waitFor();
    const labels = await select.locator("option").allTextContents();
    assert.deepEqual(
      labels.sort(),
      [
        "Create a new team",
        "Uploaded Eagles · 1 players",
        "Uploaded Falcons · 1 players",
      ].sort(),
    );
    assert.equal(await page.getByLabel("School", { exact: true }).count(), 0);
    assert.equal(
      await page
        .getByRole("button", { name: "Update school roster", exact: true })
        .count(),
      0,
    );
    await select.selectOption("__new__");
    await page
      .getByRole("button", { name: "Create team", exact: true })
      .waitFor();
    assert.equal(await select.inputValue(), "__new__");
    assert.equal(
      await page
        .getByRole("button", { name: "Edit team", exact: true })
        .count(),
      0,
    );
    await select.selectOption(id);
    assert.equal(
      await page.getByLabel("Team name", { exact: true }).count(),
      0,
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Add player", exact: true })
        .count(),
      0,
    );
    assert.equal(await page.locator(".roster-list").count(), 0);
    await page.getByRole("button", { name: "Edit team", exact: true }).click();
    await page
      .getByRole("button", { name: "Add player", exact: true })
      .waitFor();
    const previousName = await page
      .getByLabel("Team name", { exact: true })
      .inputValue();
    await page.getByLabel("Team name", { exact: true }).fill("Renamed roster");
    await page.getByLabel("Jersey", { exact: true }).fill("99");
    await page.getByLabel("Name", { exact: true }).fill("Draft Player");
    await page.getByRole("button", { name: "Add player", exact: true }).click();
    const beforeSave = await (await owner.request.get(api + "sync")).json();
    assert.equal(beforeSave.teams.find((t) => t.id === id).name, previousName);
    assert.equal(
      beforeSave.players.some((p) => p.name === "Draft Player"),
      false,
    );
    await page
      .getByRole("button", { name: "Save roster", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Edit team", exact: true })
      .waitFor();
    const afterSave = await (await owner.request.get(api + "sync")).json();
    assert.equal(
      afterSave.teams.find((t) => t.id === id).name,
      "Renamed roster",
    );
    assert.equal(
      afterSave.players.some(
        (p) => p.team_id === id && p.name === "Draft Player",
      ),
      true,
    );
    await page.getByRole("button", { name: "Edit team", exact: true }).click();
    await page.getByLabel("Team name", { exact: true }).fill(previousName);
    await page
      .getByRole("button", { name: "Remove Draft Player", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Save roster", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Edit team", exact: true })
      .waitFor();
    const afterRemoval = await (await owner.request.get(api + "sync")).json();
    assert.equal(
      afterRemoval.players.some(
        (p) => p.team_id === id && p.name === "Draft Player",
      ),
      false,
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Add player", exact: true })
        .count(),
      0,
    );
    await page
      .getByLabel(kind === "practice" ? "Practice name" : "Opponent", {
        exact: true,
      })
      .fill(name);
    await page
      .getByRole("button", { name: "Start tracking", exact: true })
      .click();
    await page
      .getByRole("heading", {
        name: kind === "practice" ? "Practice timeline" : "Game timeline",
        exact: true,
      })
      .waitFor();
    await page.waitForTimeout(1200);
  }
  const saved = await (await owner.request.get(api + "sync")).json();
  assert.equal(saved.games.find((g) => g.kind === "game").team_id, b);
  assert.equal(saved.games.find((g) => g.kind === "practice").team_id, a);
  const foreignPage = await other.newPage();
  await foreignPage.goto(base + "#setup");
  await foreignPage.getByLabel("Account roster", { exact: true }).waitFor();
  assert.deepEqual(
    await foreignPage
      .getByLabel("Account roster", { exact: true })
      .locator("option")
      .allTextContents(),
    ["Create a new team", "Private Other Account · 1 players"],
  );
  const guestPage = await guest.newPage();
  await guestPage.goto(base + "#setup");
  await guestPage.getByLabel("Temporary roster", { exact: true }).waitFor();
  assert.deepEqual(
    await guestPage
      .getByLabel("Temporary roster", { exact: true })
      .locator("option")
      .allTextContents(),
    ["Create a new team"],
  );
  await guestPage
    .getByLabel("Team name", { exact: true })
    .fill("New temporary team");
  await guestPage
    .getByRole("button", { name: "Create team", exact: true })
    .click();
  await guestPage.getByLabel("Jersey", { exact: true }).fill("9");
  await guestPage.getByLabel("Name", { exact: true }).fill("New Player");
  await guestPage
    .getByLabel("Position", { exact: true })
    .selectOption("Short Stick");
  await guestPage
    .getByRole("button", { name: "Add player", exact: true })
    .click();
  await guestPage
    .getByRole("button", { name: "Save roster", exact: true })
    .click();
  assert.equal(
    await guestPage.getByLabel("Team name", { exact: true }).count(),
    0,
  );
  assert.equal(
    await guestPage
      .getByRole("button", { name: "Start tracking", exact: true })
      .isEnabled(),
    true,
  );
  console.log(
    "Saved account roster changes, draft isolation before Save, additions/removals, rename persistence, game/practice setup and temporary guest save passed.",
  );
} finally {
  for (const c of [owner, other])
    await c.request.put(api + "sync", {
      data: { teams: [], players: [], games: [], events: [] },
    });
  await browser.close();
}
