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
