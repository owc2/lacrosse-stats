# Lacrosse Stats

A local-first, touch-friendly lacrosse tracker, **live at https://avenyx.xyz/lacrosse/**.

Deployment is complete; no DNS changes or further setup are needed. See [DEPLOYMENT.md](DEPLOYMENT.md) for the live resources and verification report. The guide below explains rebuilding or recreating the deployment.

React + Vite + TypeScript + Tailwind; Cloudflare Pages hosts static files, a narrowly routed Worker proxies those files and handles the D1 API. Tracking is free; spreadsheet downloads require an account. Each account gets one free game, then Pro costs $20/month. Stripe is currently deferred. See [ACCOUNT_SETUP.md](ACCOUNT_SETUP.md) for account, provider, billing, and GitHub deployment setup. Each browser has a random private workspace key; the server stores its SHA-256 namespace. Offense and defense are tracked separately. Local video is never uploaded.

## Run it locally

Install Node.js 22 or newer, open Terminal in this folder, then:

```sh
npm ci
npm run dev
```

Open http://localhost:5173/lacrosse/. The complete tracker works without Cloudflare; events save to localStorage. To run the API too, open a second terminal:

```sh
npm run db:local
npm run api:dev
```

Vite forwards `/lacrosse/api` to the local Worker on port 8787. Local database commands do not change production data.

## How to use it

1. Choose **Start a game**, create a team, and add players with jersey, name, and position.
2. Enter the opponent, date, and location. Optional opponent jerseys are comma-separated.
3. Select your player (your defender for defensive events). Select offense/defense and the event type.
4. Shot: tap the field, tap the goal, and tap a result. Shot type and situation retain your previous choice; change them before the result tap. With these defaults, repeat shots take three taps. Dodge/pick: tap the field to save immediately. Set optional beat-defender outcome before a dodge tap.
5. Update the period and clock manually. A local video captures its current time when you tap the field. Click timeline events with video timestamps to seek; the pencil edits the event regardless of whether a video is loaded.
6. **Insights** shows filtered totals, player stats, field/heat maps, and goal placement. Exports use the selected game or full season, independent of map/player/side filters. XLSX contains Players, Events, Games. CSV lets you choose one of those sheets.
7. **Playbook** defines the conventions, field orientation, coordinates, and results.
8. Save a JSON device backup from the setup screen to move or restore the entire workspace. This includes its private key; do not share it publicly. Restore intentionally replaces the current device data.

Keyboard: **S** shot, **D** dodge, **P** pick, **U** undo, **Escape** clear draft. On a focused field/goal diagram, arrow keys move the cursor and Enter/Space selects. Inputs and dialogs do not trigger global shortcuts. Dialogs use native focus containment and Escape dismissal.

## Cloudflare deployment, step by step

The checked-in `wrangler.jsonc` has this account's D1 binding and only the two lacrosse routes. If deploying in another account, replace `account_id`, `database_id`, and `zone_name` first. Do not copy another account's IDs.

### 1. Sign in

In Terminal, inside this folder:

```sh
npm ci
npx wrangler login
npx wrangler whoami
```

A browser opens. Sign in to the Cloudflare account that owns **avenyx.xyz**, authorize Wrangler, then return to Terminal. `whoami` should show that account. If several accounts appear, set the intended `account_id` in `wrangler.jsonc`.

### 2. Create the Pages project (only once)

```sh
npx wrangler pages project create lacrosse-stats --production-branch main --force
```

This project's pinned Wrangler version delegates Pages to Workers unless `--force` is used; the flag keeps the previous/direct Pages deployment path. Use `--force` only on this first project creation. Once the Pages project exists, subsequent deploy commands run directly against Pages without it. Check the project's pinned CLI help if upgrading Wrangler.

For dashboard creation, open **Workers & Pages → Create application → Pages → Direct Upload / Upload assets**, name it `lacrosse-stats`, and upload the built `dist` folder. The CLI method is recommended for this repository. Direct Upload receives prebuilt files, so there are no dashboard build settings to fill in.

If you instead create a **new Git-integrated Pages project**, choose Vite (or None), set **Build command: `npm run build`**, **Build output directory: `dist`**, **Root directory: this repository's root**, and **Node version: 22 or newer**. Direct Upload projects cannot later switch to Git integration without a new project. The Worker/API still deploys separately.

### 3. Create D1 (only once)

```sh
npx wrangler d1 create lacrosse-stats
```

Copy the returned database UUID into `wrangler.jsonc → d1_databases[0].database_id`. Keep **binding `DB`** and **database_name `lacrosse-stats`**. Do not create another database if the project already has one.

```sh
npx wrangler types worker/env.d.ts --include-runtime false
npx wrangler d1 migrations apply lacrosse-stats --remote
```

The migration creates teams, players, games, events, and indexes. `--remote` means the deployed database. Omit it/use `--local` only for development.

D1 is bound to **the Worker**, not to Pages. In the dashboard, inspect **Workers & Pages → lacrosse-router → Settings → Bindings**: D1 binding name must be `DB` and the database must be `lacrosse-stats`. Manage this through the checked-in config so later deploys do not overwrite dashboard-only changes.

### 4. Build and publish the static front end

```sh
npm run build
npx wrangler pages deploy dist --project-name lacrosse-stats --branch main
```

Wrangler prints the actual production Pages address. If it differs from `https://lacrosse-stats.pages.dev`, put that origin (without `/lacrosse`) in `wrangler.jsonc → vars.PAGES_ORIGIN`.

Test the Pages front end at `https://YOUR-PAGES-HOST/lacrosse/`. Direct Pages preview has local saving but no API; cloud sync works through the routed Worker domain.

`public/_redirects` maps `/lacrosse/assets/*` to the built assets, `/lacrosse/sw.js` to the service worker, and app URLs to `index.html`. Vite's base is `/lacrosse/`. App navigation uses hash routes, so landing remains `/lacrosse/` and views are `/lacrosse/#tracker`, `#dashboard`, `#setup`, `#dictionary`.

### 5. Publish the Worker and its two routes

```sh
npx wrangler deploy --dry-run
npm run deploy:worker
```

The config adds only:

- `avenyx.xyz/lacrosse` (redirects to the trailing-slash URL)
- `avenyx.xyz/lacrosse/*` (front end plus API)

Do **not** add `avenyx.xyz/*`, change the root site's custom domain, or point the apex DNS record to the new Pages project. Pages custom domains bind a hostname, while this app needs a path. The Worker routes preserve all other paths, including the existing `/dispatch` Worker.

If setting routes manually: **Workers & Pages → lacrosse-router → Settings → Domains & Routes → Add → Route**. Choose zone `avenyx.xyz` and add the two patterns above, both assigned to `lacrosse-router`. These are already in Wrangler config; CLI deployment should create them automatically.

### 6. DNS: ordinarily nothing to change

The domain is already active in Cloudflare and currently responds through Cloudflare. Leave its current apex A/AAAA/CNAME values intact. Worker routes require the hostname to use a **proxied** DNS record (orange cloud). If needed, open **avenyx.xyz → DNS → Records**, find the existing apex record, and turn on **Proxy status: Proxied** without changing its target. If it is already orange, do nothing. No `/lacrosse` DNS record exists or is needed; DNS operates on hostnames.

### 7. Verify

Open:

- https://avenyx.xyz/ — existing site must remain intact.
- https://avenyx.xyz/lacrosse — redirects to `/lacrosse/`.
- https://avenyx.xyz/lacrosse/ — app landing.
- https://avenyx.xyz/lacrosse/api/health — `{"ok":true}`.

Create a real team/game, log an event, and check **Saved locally & in cloud** in the footer. Reload and ensure the event remains. Open DevTools Network if sync fails; the app keeps local changes and retries when online and every 30 seconds. In Cloudflare, Worker logs identify API failures; D1 table rows contain the hashed workspace namespace.

For updates: rebuild and run the Pages publish command and Worker deploy command. For rollback: roll back the Pages deployment and Worker deployment separately in their dashboard deployment histories. Rolling back code does not restore D1 data. Do not run database-delete commands.

Official references: [Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/), [Pages redirects](https://developers.cloudflare.com/pages/configuration/redirects/), [Worker path routes](https://developers.cloudflare.com/workers/configuration/routing/routes/), [D1 setup](https://developers.cloudflare.com/d1/get-started/).

## Data and limits

- localStorage is the primary immediate save. If browser storage is unavailable or full, the UI reports an error instead of claiming the event saved. Browser storage can be cleared by the user or OS: use device backups and spreadsheet exports.
- D1 stores normalized relational rows, with a namespace per workspace. PUT sync atomically replaces that workspace snapshot, including deletions/undo. The schema validates coordinates, enums, required shot properties, duplicate IDs, and relationships. Data is sent using bound SQL parameters in bounded chunks.
- Sync is intended for **one active device/tab per workspace**. Restoring a backup in another device transfers the workspace; concurrently editing that same workspace uses last successful snapshot wins. No collaborative conflict resolution is claimed. Different browser workspaces remain separate.
- Spreadsheet downloads require an account. First export links the workspace to its account; later cloud operations require that account’s session. Anonymous tracking uses a private workspace capability. The free-game entitlement and subscriptions are stored server-side. The earlier unauthenticated workspace boundary has been extended with ownership authorization.
- The original workspace-only data layer remains local-first. There is no endpoint listing workspaces. Use Cloudflare WAF/rate limiting for public deployments that attract abuse.
- API snapshot bounds: 8 MB request, 100 teams, 3,000 players, 500 games, 20,000 events. Large snapshots or full browser storage require exports/archiving; a future incremental IndexedDB/outbox adapter can remove these v1 constraints. `src/store.ts` is the data layer boundary.
- Offline revisits work after a successful online load has cached the shell and assets. The service worker only handles this app's scope, never API calls or video. XLSX/CSV are generated by the protected API and require an online session; exports are not available offline. Local video selection must be repeated after reload because the browser does not retain file access.
- The field is a clean tagging diagram, not a rules-specific dimensioned survey. Normalize attack direction to the right goal; goal x/y describes a clamped point on the face for miss/post outcomes.
- Local video is memory-referenced with an object URL that is revoked when closed/replaced. No upload or remote video provider integration.
- Formula-looking strings in exports are escaped to avoid spreadsheet formula execution. SheetJS is pinned from its official CDN rather than the stale npm `xlsx` release.

## Source code, file by file

| File                                                                                | Purpose                                                                     |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `src/main.tsx`                                                                      | Entry point, error boundary, service-worker registration                    |
| `src/App.tsx`                                                                       | Landing, frosted navigation, app view routing, demo lifecycle               |
| `src/styles.css`                                                                    | Tailwind import, design tokens, responsive light/dark styling               |
| `src/model.ts`                                                                      | Types, validation schemas, per-player aggregation                           |
| `src/store.ts`                                                                      | Local persistence, retry sync, backup/restore adapter                       |
| `src/demo.ts`                                                                       | Clearly labeled example roster and events                                   |
| `src/components/Setup.tsx`                                                          | Team, roster, opponent, and game setup                                      |
| `src/components/Tracker.tsx`                                                        | Event workflow, shortcuts, video, undo, editable timeline                   |
| `src/components/Diagram.tsx`                                                        | Interactive accessible SVG field and goal, maps/heatmap                     |
| `src/components/Dashboard.tsx`                                                      | Filters, totals, player table, maps, exports                                |
| `src/components/Dictionary.tsx`                                                     | Definitions and tagging conventions                                         |
| `src/components/Backup.tsx`                                                         | JSON device backup and restoration                                          |
| `src/export.ts`                                                                     | Protected API downloads, shared raw rows and summaries                      |
| `worker/index.ts`                                                                   | Scoped Pages proxy, private workspace boundary, validated D1 API            |
| `worker/validation.ts`                                                              | Snapshot bounds and referential-integrity checks                            |
| `worker/env.d.ts`                                                                   | Wrangler-generated binding types                                            |
| `migrations/0001_initial.sql`                                                       | D1 relational schema and indexes                                            |
| `public/sw.js`                                                                      | Offline app shell/assets cache, restricted scope                            |
| `public/_headers`                                                                   | CSP and security/cache headers                                              |
| `public/_redirects`                                                                 | Pages subpath asset and app rewrites                                        |
| `vite.config.ts`                                                                    | `/lacrosse/` base, React, Tailwind, local API proxy                         |
| `wrangler.jsonc`                                                                    | Worker, D1 binding, Pages origin, two scoped domain routes                  |
| `tests/stats.test.ts`                                                               | Aggregation, coordinate validation, references, export scope                |
| `tests/browser.mjs`                                                                 | Desktop/tablet/phone workflow and export verification                       |
| `tests/api.mjs`                                                                     | Local D1 round-trip, isolation, errors, deletion                            |
| `tests/accessibility.mjs`, `tests/video.mjs`, `tests/storage.mjs`, `tests/live.mjs` | Theme/accessibility audits, local video behavior, live/offline verification |
| `package.json`, `package-lock.json`                                                 | Scripts and reproducible dependencies                                       |

## Verification

```sh
npm run build
npm test
npm audit
npx wrangler deploy --dry-run
```

For browser tests, start `npm run dev`, then in another terminal:

```sh
npx playwright install chromium
npm run test:browser
npm run test:a11y
npm run test:video
npm run test:storage
```

For API tests, run `npm run db:local`, then start `npm run api:dev`, then `node tests/api.mjs` in another terminal. Test screenshots and an exported workbook appear in ignored `test-results/`.

## Recommended next features

1. Email verification/password reset, provider account linking, team sharing, roles, and audit history.
2. Incremental IndexedDB sync, optimistic revisions, and conflict resolution for several taggers.
3. Hudl/Veo video import links and shared review playlists, subject to provider APIs and licensing.
4. Automation hooks/webhooks for game completion, spreadsheet delivery, and coaching dashboards.
5. Ground balls, turnovers, assists, faceoffs, clears, goalie saves, and rules-specific field presets.

## Account and billing source

`src/account.ts` and `src/components/Account.tsx` manage sessions and the account/Pro dialog. `worker/auth.ts` provides account and social sign-in; `worker/exports.ts` enforces downloads; `worker/billing.ts` implements Stripe Checkout, signed webhooks, and the billing portal. `migrations/0002_accounts_billing.sql` adds account, session, entitlement, and subscription tables. `.github/workflows/deploy.yml` connects GitHub pushes to the current Pages project and Worker after the deployment token is configured. See [ACCOUNT_SETUP.md](ACCOUNT_SETUP.md).
