import { readFile, writeFile } from "node:fs/promises";
import { SignJWT, importPKCS8 } from "jose";
const {
  APPLE_TEAM_ID,
  APPLE_KEY_ID,
  APPLE_SERVICE_ID,
  APPLE_PRIVATE_KEY_FILE,
} = process.env;
if (
  !APPLE_TEAM_ID ||
  !APPLE_KEY_ID ||
  !APPLE_SERVICE_ID ||
  !APPLE_PRIVATE_KEY_FILE
)
  throw Error(
    "Set APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_SERVICE_ID, APPLE_PRIVATE_KEY_FILE.",
  );
const key = await importPKCS8(
  await readFile(APPLE_PRIVATE_KEY_FILE, "utf8"),
  "ES256",
);
const secret = await new SignJWT({})
  .setProtectedHeader({ alg: "ES256", kid: APPLE_KEY_ID })
  .setIssuer(APPLE_TEAM_ID)
  .setSubject(APPLE_SERVICE_ID)
  .setAudience("https://appleid.apple.com")
  .setIssuedAt()
  .setExpirationTime("90d")
  .sign(key);
await writeFile(".apple-client-secret", secret + "\n", { mode: 0o600 });
console.log(
  "Client secret written to ignored .apple-client-secret. Upload it with wrangler pages secret put --project-name lacrosse-stats; rotate within 90 days.",
);
