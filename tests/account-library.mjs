import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const base = process.env.TEST_BASE ?? "http://localhost:8790";
const endpoint = base + "/lacrosse/api/";
const empty = { teams: [], players: [], games: [], events: [] };
const data = {
  teams: [
    {
      id: crypto.randomUUID(),
      name: "Private Team",
      created_at: "2026-10-17T00:00:00.000Z",
    },
  ],
  players: [],
  games: [],
  events: [],
};
async function request(path, cookie = "", method = "GET", body, extra = {}) {
  return fetch(endpoint + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
      ...extra,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
async function register() {
  const r = await request("auth/register", "", "POST", {
    email: `library-${crypto.randomUUID()}@example.test`,
    password: "Test-library-password-29",
  });
  assert.equal(r.status, 200, await r.clone().text());
  return r.headers.get("set-cookie").split(";")[0];
}
assert.equal((await request("sync", "", "PUT", data)).status, 401);
const a = await register(),
  b = await register();
assert.equal((await request("sync", a, "PUT", data)).status, 200);
assert.deepEqual(await (await request("sync", a)).json(), data);
assert.deepEqual(await (await request("sync", b)).json(), empty);
const owner = (await (await request("auth/me", a)).json()).user;
assert.equal(
  (await request("sync", b, "PUT", empty, { "X-Account-Id": owner.id })).status,
  409,
);
assert.deepEqual(await (await request("sync", a)).json(), data);
await request("sync", a, "PUT", empty);
console.log(
  "Guest cloud writes blocked, account libraries isolated, stale-account writes rejected.",
);

if (base.includes("localhost")) {
  const c = await register();
  const user = (await (await request("auth/me", c)).json()).user;
  const old = createHash("sha256").update(crypto.randomUUID()).digest("hex");
  const teamId = crypto.randomUUID(),
    gameId = crypto.randomUUID();
  execFileSync("npx", [
    "wrangler",
    "d1",
    "execute",
    "lacrosse-stats",
    "--local",
    "--command",
    `INSERT INTO workspace_owners(workspace,user_id) VALUES('${old}','${user.id}'); INSERT INTO teams(workspace,id,name) VALUES('${old}','${teamId}','Previous team'); INSERT INTO free_exports(user_id,workspace,game_id,created_at) VALUES('${user.id}','${old}','${gameId}',1);`,
  ]);
  const library = await (await request("sync", c)).json();
  assert.equal(library.teams[0].id, teamId);
  const after = await (await request("auth/me", c)).json();
  assert.equal(after.freeGame.game_id, gameId);
  assert.equal(
    after.freeGame.workspace,
    createHash("sha256").update(user.id).digest("hex"),
  );
  await request("sync", c, "PUT", empty);
  assert.deepEqual(await (await request("sync", c)).json(), empty);
  console.log(
    "Previous account library and free-game entitlement migrate once without reappearing after deletion.",
  );
}
