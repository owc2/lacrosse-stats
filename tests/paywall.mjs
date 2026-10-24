import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as XLSX from "xlsx";
const base = process.env.TEST_BASE ?? "http://localhost:8787";
let cookie = "";
async function call(path, method = "GET", body, extra = {}) {
  return fetch(base + "/lacrosse/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
      ...extra,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
const workspace = crypto.randomUUID(),
  team = crypto.randomUUID(),
  opp = crypto.randomUUID(),
  game1 = crypto.randomUUID(),
  game2 = crypto.randomUUID(),
  practice = crypto.randomUUID();
const data = {
  teams: [
    { id: team, name: "Team" },
    { id: opp, name: "Opponent" },
  ],
  players: [],
  events: [],
  games: [game1, game2, practice].map((id) => ({
    kind: id === practice ? "practice" : "game",
    id,
    team_id: team,
    opponent: "Test opponent",
    opponent_team_id: opp,
    date: "2026-10-14",
    location: "",
  })),
};
const headers = { "X-Workspace-Key": workspace };
assert.equal((await call("sync", "PUT", data, headers)).status, 401);
assert.equal(
  (await call("export", "POST", { gameId: game1, format: "xlsx" }, headers))
    .status,
  401,
);
const email = `qa-${crypto.randomUUID()}@example.test`,
  password = "Secure-test-password-29";
let res = await call("auth/register", "POST", { email, password });
assert.equal(res.status, 200, await res.clone().text());
cookie = res.headers.get("set-cookie").split(";")[0];
const account = await (await call("auth/me")).json();
assert.equal(account.user.email, email);
assert.equal(account.billingReady, false);
assert.equal((await call("sync", "PUT", data, headers)).status, 200);
assert.equal(
  (await call("export", "POST", { gameId: "", format: "xlsx" }, headers))
    .status,
  402,
);
assert.equal(
  (await call("export", "POST", { gameId: practice, format: "xlsx" }, headers))
    .status,
  404,
);
assert.equal((await (await call("auth/me")).json()).freeGame, null);
// Concurrent first-game requests can only award one of the two games.
const downloads = await Promise.all(
  [game1, game2].map((gameId) =>
    call("export", "POST", { gameId, format: "xlsx" }, headers),
  ),
);
assert.deepEqual(downloads.map((r) => r.status).sort(), [200, 402]);
const winner = downloads[0].status === 200 ? game1 : game2,
  loser = winner === game1 ? game2 : game1;
const wb = XLSX.read(
  new Uint8Array(await downloads.find((r) => r.status === 200).arrayBuffer()),
  { type: "array" },
);
assert.deepEqual(wb.SheetNames, ["Players", "Events", "Games"]);
assert.equal(XLSX.utils.sheet_to_json(wb.Sheets.Games)[0].id, winner);
assert.equal(
  (
    await call(
      "export",
      "POST",
      { gameId: winner, format: "csv", sheet: "Events" },
      headers,
    )
  ).status,
  200,
);
assert.equal(
  (
    await call(
      "export",
      "POST",
      { gameId: loser, format: "csv", sheet: "Games" },
      headers,
    )
  ).status,
  402,
);
assert.equal((await call("billing/checkout", "POST")).status, 503);
assert.equal(
  (
    await call("billing/webhook", "POST", {
      type: "checkout.session.completed",
    })
  ).status,
  503,
);
const userId = account.user.id;
const row = await (await call("auth/me")).json();
assert.equal(row.freeGame.game_id, winner);
assert.equal((await call("auth/logout", "POST")).status, 200);
cookie = "";
assert.equal(
  (await call("export", "POST", { gameId: winner, format: "xlsx" }, headers))
    .status,
  401,
);
assert.equal((await call("sync", "GET", undefined, headers)).status, 401);
res = await call("auth/login", "POST", {
  email,
  password: "wrong-password-which-is-long",
});
assert.equal(res.status, 401);
res = await call("auth/login", "POST", { email, password });
assert.equal(res.status, 200);
cookie = res.headers.get("set-cookie").split(";")[0];
assert.equal(
  (await call("export", "POST", { gameId: loser, format: "xlsx" }, headers))
    .status,
  402,
);
// Local-only fixture grants Pro in D1. There is no public API to grant this.
if (base.includes("localhost")) {
  execFileSync("npx", [
    "wrangler",
    "d1",
    "execute",
    "lacrosse-stats",
    "--local",
    "--command",
    `INSERT INTO subscriptions(user_id,status,updated_at) VALUES('${userId}','active',1)`,
  ]);
  assert.equal(
    (await call("export", "POST", { gameId: "", format: "xlsx" }, headers))
      .status,
    200,
  );
  execFileSync("npx", [
    "wrangler",
    "d1",
    "execute",
    "lacrosse-stats",
    "--local",
    "--command",
    `UPDATE subscriptions SET status='inactive' WHERE user_id='${userId}'`,
  ]);
  assert.equal(
    (await call("export", "POST", { gameId: loser, format: "xlsx" }, headers))
      .status,
    402,
  );
}
console.log(
  "Auth, server-side export gating, atomic free-game grant, repeat CSV/XLSX, sign-out/login persistence, disabled billing, and subscription revocation passed.",
);
await call(
  "sync",
  "PUT",
  { teams: [], players: [], games: [], events: [] },
  headers,
);
