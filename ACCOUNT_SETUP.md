# Accounts, $20/month billing, and GitHub deployments

## Current behavior

- Tracking remains free. Guests use a temporary tab-scoped session and never write recordings to D1. Sign in to transfer the current recording into a private account library. Once loaded, account recordings can continue offline and sync on reconnection.
- XLSX and CSV downloads require an email/password account and an internet connection.
- Each account gets one free game. Its XLSX and CSV can be downloaded repeatedly; another game or a multi-game season requires an active Pro subscription.
- The server enforces the allowance atomically in D1; clearing localStorage or calling the export endpoint directly does not reset it. Creating additional accounts is not the same as resetting an existing account's allowance.
- Pro is **USD $20/month**, automatically recurring, with unlimited game/season downloads. There is no trial subscription or automatic charge for the free game.
- Stripe is deliberately not configured yet. The app displays “Subscriptions are coming soon” and cannot collect a payment. Both Stripe secrets are required before Checkout is enabled.
- Google, Apple, and email sign-in choices are displayed. Google and Apple require the provider credentials below; until configured, their buttons explain that email is available. Email/password sign-in works now.
- Email accounts currently use salted PBKDF2 hashes, 12–128-character passwords, hashed server-side session tokens, 30-day HttpOnly/Secure/SameSite cookies, and login/register rate limits. Email verification and password-reset email delivery are not implemented yet; use a password manager. Google/Apple accounts require verified email claims.
- Every signed-in account has its own library, selected server-side from the session. Signing out hides the account library and starts a fresh temporary guest session. Signing in on another device loads the same recordings. Existing account-owned libraries and free-game entitlements migrate automatically; the home screen offers an explicit import for older device recordings. Account caches stay separate; team sharing and conflict-aware multi-device editing remain future work.

## GitHub → the existing Cloudflare host

Repository: https://github.com/owc2/lacrosse-stats (private).

Cloudflare Pages is connected directly to this repository. A push or merge to `main` builds the front end and Pages Functions API together. No GitHub Cloudflare deployment token is required. GitHub Actions runs verification only; Cloudflare performs publishing.

Confirmed settings:

- Repository: `owc2/lacrosse-stats`
- Production branch: `main`; automatic deployments enabled
- Build command: `npm run build`
- Build output: `dist`; root directory blank
- Node.js: 24
- D1 binding: `DB`, defined in `wrangler.jsonc`, targeting the existing database
- Public origin: `https://avenyx.xyz`

Watch Cloudflare → lacrosse-stats → Deployments after a push. The deployment must show Success. `/lacrosse/version.json` and `/lacrosse/api/health` identify the same Git commit. Preview branches do not replace production. Production account/OAuth operations use the configured public origin.

The small `lacrosse-router` Worker forwards `/lacrosse` traffic to Pages. It contains no account, payment, stat, or export logic and normally never changes. Infrastructure-only router changes use `npm run deploy:router`. New D1 schema migrations require `npx wrangler d1 migrations apply lacrosse-stats --remote` before deploying code that depends on them. Ordinary app/API edits need only a push to `main`.

## Add Stripe later

1. Create a Stripe account, complete Stripe's business/identity verification, and activate payments.
2. First test the integration using Stripe test mode and a test secret. Do not use real cards for testing.
3. In Stripe **Developers → API keys** (or Workbench API keys), get the appropriate secret key. In this project's terminal run:

   ```sh
   npx wrangler pages secret put STRIPE_SECRET_KEY --project-name lacrosse-stats
   ```

   Paste the key into Wrangler's protected prompt. Never put it in `wrangler.jsonc`, GitHub source, or a `VITE_` variable.

4. In Stripe **Workbench → Webhooks / Event destinations**, add an endpoint:

   ```text
   https://avenyx.xyz/lacrosse/api/billing/webhook
   ```

   Subscribe to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`.

5. Copy that endpoint's signing secret and run:

   ```sh
   npx wrangler pages secret put STRIPE_WEBHOOK_SECRET --project-name lacrosse-stats
   ```

6. Enable Stripe's **Customer Portal** and allow subscription cancellation. The app's **Manage subscription** button opens that portal.
7. No manually created Stripe Price is required: the server creates Checkout with fixed USD 2000 cents, monthly recurrence, and product name `Lacrosse Stats Pro`. Any pricing change must be made server-side in `server/billing.ts` and in the displayed plan text.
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
   npx wrangler pages secret put GOOGLE_CLIENT_ID --project-name lacrosse-stats
   npx wrangler pages secret put GOOGLE_CLIENT_SECRET --project-name lacrosse-stats
   ```

6. Redeploy the Pages project after setting secrets (push to `main`, or use Cloudflare’s Retry deployment). Reload the app and test the Google button. Verify `/auth/me` reports its email.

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
   npx wrangler pages secret put APPLE_CLIENT_SECRET --project-name lacrosse-stats < .apple-client-secret
   npx wrangler pages secret put APPLE_CLIENT_ID --project-name lacrosse-stats
   ```

   For `APPLE_CLIENT_ID`, paste the Services ID. The generated secret expires after 90 days; rotate it before expiry using the same process.

6. Redeploy the Pages project after setting secrets, then reload and test the Apple button. Apple posts its authorization response; the implementation checks one-use state, nonce, issuer, audience, signature, and verified email. Hide My Email addresses are accepted as separate accounts.

Google/Apple live sign-in cannot be tested until you configure provider credentials. Credentials belong in Pages secrets, not GitHub source. Provider setup and Apple membership requirements are controlled by those services.

## Sources

- [Cloudflare Pages CI with GitHub Actions](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)
- [Google OAuth web-server flow](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Apple Sign in with Apple REST API](https://developer.apple.com/documentation/signinwithapplerestapi)
- [Stripe Checkout sessions](https://docs.stripe.com/api/checkout/sessions/create)
- [Stripe webhook endpoints and signatures](https://docs.stripe.com/events/manage-webhook-endpoints)
