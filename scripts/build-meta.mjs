import { writeFile } from "node:fs/promises";
const sha =
  process.env.CF_PAGES_COMMIT_SHA ?? process.env.GITHUB_SHA ?? "local";
// Generate matching client and API version markers without putting credentials
// in the Vite bundle. Cloudflare provides the commit SHA during Git builds.
await writeFile(
  "server/build-meta.ts",
  `export const BUILD_SHA=${JSON.stringify(sha)};\n`,
);

await writeFile("public/version.json", JSON.stringify({ commit: sha }) + "\n");
