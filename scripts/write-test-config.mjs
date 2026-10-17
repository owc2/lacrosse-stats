import { readFile, writeFile } from "node:fs/promises";
import ts from "typescript";
// CI validates the local D1/API boundary without Cloudflare credentials or paid inference.
const parsed = ts.parseConfigFileTextToJson(
  "wrangler.jsonc",
  await readFile("wrangler.jsonc", "utf8"),
);
if (parsed.error) throw Error("Invalid Wrangler configuration");
const config = parsed.config;
delete config.ai;
delete config.pages_build_output_dir;
config.main = "server/index.ts";
await writeFile("wrangler.test.json", JSON.stringify(config, null, 2) + "\n");
