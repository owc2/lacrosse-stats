# Accounts, $20/month billing, and GitHub deployments

## Current behavior

- Tracking remains free and works locally/offline.
- XLSX and CSV downloads require an email/password account and an internet connection.
- Each account gets one free game. Its XLSX and CSV can be downloaded repeatedly; another game or a multi-game season requires an active Pro subscription.
- The server enforces the allowance atomically in D1; clearing localStorage or calling the export endpoint directly does not reset it. Creating additional accounts is not the same as resetting an existing account's allowance.
- Pro is **USD $20/month**, automatically recurring, with unlimited game/season downloads. There is no trial subscription or automatic charge for the free game.
- Stripe is deliberately not configured yet. The app displays “Subscriptions are coming soon” and cannot collect a payment. Both Stripe secrets are required before Checkout is enabled.
- Google and Apple integrations are implemented but their buttons appear only after the corresponding provider credentials are configured. Email/password accounts already work.
- Email accounts currently use salted PBKDF2 hashes, 12–128-character passwords, hashed server-side session tokens, 30-day HttpOnly/Secure/SameSite cookies, and login/register rate limits. Email verification and password-reset email delivery are not implemented yet; use a password manager. Google/Apple accounts require verified email claims.
- A workspace is linked to its owner at the first successful export. Subsequent cloud reads/writes require that account's session. The device retains its local data on sign-out; use a private device, or clear/transfer the workspace before sharing the browser. Multi-account workspace switching and team sharing are future features.

## GitHub → the existing Cloudflare host

Repository: https://github.com/owc2/lacrosse-stats (private).

The existing Pages project uses Direct Upload. GitHub Actions is Cloudflare's supported way to deploy such projects from a repository. This keeps the working Pages project, D1 database, and `/lacrosse` routes intact. `.github/workflows/deploy.yml` builds/tests every PR, and publishes `main` pushes to the same Pages project and Worker. The production environment points to https://avenyx.xyz/lacrosse/.

### One-time token setup

1. Open the Cloudflare dashboard and select the account that owns avenyx.xyz.
2. Open **Manage Account → Account API Tokens**, or **My Profile → API Tokens** if using a user token. Choose **Create Token → Custom token**.
3. Name it `lacrosse-github-deploy`.
4. Give it these permissions, scoped to the existing account and the avenyx.xyz zone:
   - Account → **Cloudflare Pages → Edit**
   - Account → **Workers Scripts → Edit**
   - Account → **D1 → Edit**
   - Zone → **Workers Routes → Edit**
   - Zone → **Zone → Read**
5. Create the token and copy it. Do not commit it or paste it in chat.
6. Open https://github.com/owc2/lacrosse-stats/settings/secrets/actions → **New repository secret**.
7. Name it **CLOUDFLARE_API_TOKEN**, paste the token as its value, and save. The account ID is already saved as the repository variable **CLOUDFLARE_ACCOUNT_ID**.
8. Open the repository's **Actions → Verify and deploy lacrosse → Run workflow**, choose `main`, then run. A successful `deploy` job publishes to the existing host.
9. Subsequent pushes to `main` deploy automatically. PRs run checks without deploying.

Alternatively, after creating the token, run `sh scripts/setup-deploy-token.sh` locally. It accepts the token with hidden input, stores it as an encrypted GitHub secret, then starts the workflow. You need `gh auth login` first if GitHub CLI is not signed in.

Without that secret, the workflow clearly fails its credential check; it does not silently claim to deploy. Manual deployment remains available with `npx wrangler login`, `npm run deploy:worker`, and `npm run deploy:pages`.

## Add Stripe later

1. Create a Stripe account, complete Stripe's business/identity verification, and activate payments.
2. First test the integration using Stripe test mode and a test secret. Do not use real cards for testing.
3. In Stripe **Developers → API keys** (or Workbench API keys), get the appropriate secret key. In this project's terminal run:

   ```sh
   npx wrangler secret put STRIPE_SECRET_KEY
   ```

   Paste the key into Wrangler's protected prompt. Never put it in `wrangler.jsonc`, GitHub source, or a `VITE_` variable.

4. In Stripe **Workbench → Webhooks / Event destinations**, add an endpoint:

   ```text
   https://avenyx.xyz/lacrosse/api/billing/webhook
   ```

   Subscribe to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`.

5. Copy that endpoint's signing secret and run:

   ```sh
   npx wrangler secret put STRIPE_WEBHOOK_SECRET
   ```

6. Enable Stripe's **Customer Portal** and allow subscription cancellation. The app's **Manage subscription** button opens that portal.
7. No manually created Stripe Price is required: the server creates Checkout with fixed USD 2000 cents, monthly recurrence, and product name `Lacrosse Stats Pro`. Any pricing change must be made server-side in `worker/billing.ts` and in the displayed plan text.
8. Sign in, use the free game, and attempt a second game. Choose **Subscribe for $20/month**. Complete a test payment, return to Insights, and wait for the verified webhook to grant Pro. Refresh if the webhook is still in transit. Returning from Checkout alone does not grant access.
9. Verify unlimited downloads, cancellation through the portal, and loss of entitlement after Stripe marks the subscription inactive. Cancellation at period end remains active until the paid period ends. `past_due`, `unpaid`, canceled, and incomplete subscriptions do not grant Pro.
10. Replace the test secret key and test endpoint signing secret with their live equivalents when ready to charge customers. Configure live-mode webhooks and the live customer portal separately. Both secrets must be live-mode values together.

The Stripe integration code and signed-webhook validation are included, but live payment testing has been deferred because there is no Stripe account yet.

## Enable Google sign-in

1. In [Google Cloud Console](https://console.cloud.google.com/), create/select a project.
2. Configure **Google Auth Platform → Branding/Audience** (OAuth consent screen). Use the app's name and your support email. Add `avenyx.xyz` as an authorized domain and configure publication/test users as appropriate.
3. Under **Clients**, create a **Web application** OAuth client.
4. Add this exact authorized redirect URI:

   ```text
   https://avenyx.xyz/lacrosse/api/auth/google/callback
   ```

5. Store the client ID and secret using these terminal commands:

   ```sh
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   ```

6. Reload the app. The Google button will appear. Test sign-in with a Google account and verify `/auth/me` reports its email.

The integration uses authorization code + PKCE, one-use state tied to a secure browser cookie, nonce checking, and Google-signed ID token validation. Existing email accounts are not silently linked to a provider: use the sign-in method originally selected for that email.

## Enable Apple sign-in

Apple requires an Apple Developer account with Sign in with Apple configured.

1. In **Apple Developer → Certificates, Identifiers & Profiles**, enable Sign in with Apple on a primary App ID.
2. Create a **Services ID** for the web app, enable Sign in with Apple, and associate that App ID.
3. Configure domain **avenyx.xyz** and return URL:

   ```text
   https://avenyx.xyz/lacrosse/api/auth/apple/callback
   ```

4. Create/download a Sign in with Apple private key (`.p8`). Record its Key ID and your Team ID. Keep the key outside the repository.
5. Generate a signed client-secret JWT. The included helper reads the private key from a local file and writes the secret to an ignored file:

   ```sh
   APPLE_TEAM_ID=YOUR_TEAM_ID APPLE_KEY_ID=YOUR_KEY_ID APPLE_SERVICE_ID=YOUR_SERVICES_ID APPLE_PRIVATE_KEY_FILE=/absolute/path/AuthKey.p8 node scripts/apple-client-secret.mjs
   npx wrangler secret put APPLE_CLIENT_SECRET < .apple-client-secret
   npx wrangler secret put APPLE_CLIENT_ID
   ```

   For `APPLE_CLIENT_ID`, paste the Services ID. The generated secret expires after 90 days; rotate it before expiry using the same process.

6. Reload and test the Apple button. Apple posts its authorization response; the implementation checks one-use state, nonce, issuer, audience, signature, and verified email. Hide My Email addresses are accepted as separate accounts.

Google/Apple live sign-in cannot be tested until you configure provider credentials. Credentials belong in Worker secrets, not GitHub source. Provider setup and Apple membership requirements are controlled by those services.

## Sources

- [Cloudflare Pages CI with GitHub Actions](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)
- [Google OAuth web-server flow](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Apple Sign in with Apple REST API](https://developer.apple.com/documentation/signinwithapplerestapi)
- [Stripe Checkout sessions](https://docs.stripe.com/api/checkout/sessions/create)
- [Stripe webhook endpoints and signatures](https://docs.stripe.com/events/manage-webhook-endpoints)
