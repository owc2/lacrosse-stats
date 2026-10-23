# Deployment topology

Live app: https://avenyx.xyz/lacrosse/  
GitHub: https://github.com/owc2/lacrosse-stats

## One application deployment

Cloudflare Pages is directly connected to `owc2/lacrosse-stats`, production branch `main`, automatic deployments enabled. Build: `npm run build`; output: `dist`; root: repository root; Node: 24.

Pages publishes the React front end and Pages Functions API together. `wrangler.jsonc` is the source of truth for the existing D1 binding, API public origin, runtime date, and Node compatibility. `functions/lacrosse/api/[[path]].ts` runs the shared API in `server/`.

GitHub Actions performs verification only. It builds/types/tests the app and runs D1 account/export enforcement tests against the local Pages runtime. No Cloudflare GitHub secret is required for normal deployment, and there is no competing GitHub publishing job.

The separate, tiny `lacrosse-router` Worker only proxies `/lacrosse` to Pages. Its config is `wrangler.router.jsonc`; it has no stat/account/payment logic or D1 binding. Existing root content, `/dispatch`, and DNS records remain unchanged.

## Data preservation

The migration changes hosting, not stored data. It retains the existing D1 database `lacrosse-stats` (`DB`) and SQL schema, including users, sessions, workspace ownership, free-game entitlements, subscriptions, and game/event records. No database reset or replacement is performed.

## Verify a GitHub update

After pushing or merging to `main`, check Cloudflare → lacrosse-stats → Deployments. Wait for Success. Then compare:

- `/lacrosse/version.json`: `commit`
- `/lacrosse/api/health`: `version`, runtime `pages-functions`

Both commit fields must match the published GitHub commit. This confirms that front-end/API publication is consistent. Failed builds leave the prior working version available.

New SQL schema migrations are an infrastructure operation: apply them remotely before code that depends on them. The current migrations are already applied. Routing changes, if ever needed, use `npm run deploy:router`. Ordinary frontend and API edits need only a GitHub push.

## Features retained

Black/white responsive light/dark UI, teams/rosters/games, touch/keyboard event tracking, editable timeline/undo, local video timestamps, maps/player dashboards, account-gated XLSX/CSV, one free game per account, and local-first/offline tracking. Stripe remains deferred; Google/Apple credentials remain unconfigured. Configure future secrets on the Pages project, not the router.

## Checks

TypeScript/Vite production build, unit aggregation/validation/export-scope tests, Pages Functions compilation, routing Worker dry-run, and local Pages/D1 paywall tests. Paywall coverage includes login requirements, concurrent first-game grants, repeat CSV/XLSX, logout/login persistence, disabled billing, and subscription revocation.

See README.md and ACCOUNT_SETUP.md for setup, account/provider/billing details, and operational limits.

## Information pages and route checks

Privacy, terms, cookies/storage, cancellations/refunds, help, about, and contact are standalone HTML documents in `public/lacrosse/<page>/index.html`. Their canonical URLs stay under `/lacrosse/<page>/`; old `.html` links redirect there. Shared styles live in `public/lacrosse/pages.css`. Unknown paths use the custom 404 page rather than silently displaying the app.

The build copies the compiled app shell to `dist/lacrosse/index.html` through `scripts/prepare-pages.mjs`. Preserve that build step: the app uses hash navigation and its public base is `/lacrosse/`. Asset and API routing are unchanged. Service-worker fallback serves the cached app only at its home URL, so an uncached policy is not replaced with the homepage when offline.

After `npm run build`, run `npx wrangler pages dev dist --port 8787`, then `npm run test:pages` in another terminal. This checks each document, internal navigation, old links, CSS content type, and the 404 response. Set `TEST_BASE` to the published origin for the same read-only checks after deployment.
