import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const root = await fetch("https://avenyx.xyz/");
const rootHTML = await root.text();
const before = JSON.parse(
  await readFile("test-results/domain-before.json", "utf8"),
);
assert.equal(root.status, before.status);
assert.equal(createHash("sha256").update(rootHTML).digest("hex"), before.hash);
const bare = await fetch("https://avenyx.xyz/lacrosse", { redirect: "manual" });
assert.equal(bare.status, 308);
assert.equal(bare.headers.get("location"), "https://avenyx.xyz/lacrosse/");
assert.equal(
  (await fetch("https://avenyx.xyz/lacrosse/api/health")).status,
  200,
);
process.env.TEST_FRONT = "https://avenyx.xyz/lacrosse/";
await import("./account-ui.mjs");
console.log(
  "Root site unchanged; live account library and recording checks passed.",
);
