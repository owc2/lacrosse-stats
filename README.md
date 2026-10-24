# Lacrosse Stats

Live: **https://avenyx.xyz/lacrosse/**  
Source: **https://github.com/owc2/lacrosse-stats** (private)

React, Vite, TypeScript, Tailwind, Cloudflare Pages Functions, and D1. The front end and API deploy together from GitHub. Tracking is free and local-first; account sign-in is required for spreadsheet downloads. One game is free per account, then Pro is USD $29.99/month once Stripe is configured. Google and email sign-in are available. Apple sign-in has been removed from the interface. Stripe payments remain disabled until the Stripe account and secrets are configured; see [STRIPE_SETUP.md](STRIPE_SETUP.md). The interface uses a fixed light monochrome palette, with green reserved for the playing field.

## How updates reach the website

1. Edit code in GitHub or locally.
2. Push or merge to **main**.
3. Cloudflare's native Git connection runs **npm run build** and publishes **dist plus functions** to the existing `lacrosse-stats` project.
4. The existing path router serves the new deployment at **avenyx.xyz/lacrosse/**.

**App and API changes update together. No GitHub Cloudflare API token is needed.** GitHub Actions verifies the code and account/export enforcement; it no longer performs a competing deployment. Check Cloudflare's deployment status for publication success. Failed builds keep the previous working deployment live.

The Cloudflare settings are: repository `owc2/lacrosse-stats`, production branch `main`, automatic deployments enabled, build command `npm run build`, output `dist`, root directory blank, Node.js 24. The checked-in Pages config binds the same existing D1 database under `DB`.

Compare `https://avenyx.xyz/lacrosse/version.json` and `https://avenyx.xyz/lacrosse/api/health`: both identify the deployed Git commit, confirming front-end/API consistency.

## Local development

Use Node.js 24:

```sh
npm ci
cp .dev.vars.example .dev.vars
npm run build
npm run db:local
npm run api:dev
```

The last command starts the complete Pages app/API on port 8787. For front-end hot reload, open another terminal and run `npm run dev`, then visit http://localhost:5173/lacrosse/. Vite proxies the API to port 8787. Local D1 operations do not modify production.

```sh
npm test
npm run test:paywall
npm run test:browser
npm run test:a11y
npm run test:video
npm run test:storage
```

Browser tests need `npx playwright install chromium` and the Vite server running. Paywall tests need the local Pages API running. Build metadata is generated automatically; generated files and local secrets are ignored by Git.

## Using the app

In game and practice Setup, **Account roster** lists the signed-in account’s saved rosters. **Manage / upload rosters** opens My teams to add or import one. No school presets are bundled or automatically restored. Existing account rosters, including previously saved JHU rosters, remain unchanged. Guests can create a temporary team or sign in for their saved roster library.

Create a team and roster, then enter the opponent, game date, location, and optional opponent jerseys. Select your player (your defender on defense), period, and clock.

- Shot: choose field location, goal placement, shot type, and result. Selecting a result keeps a draft; press Save event to record it. Type/situation remain selected to reduce repeat taps.
- Dodge/pick: tap the field, set the optional beat-defender outcome, then press Save event.
- Shortcuts: S shot, D dodge, P pick, U undo, Escape clear. On field/goal diagrams, arrows move the keyboard cursor and Enter/Space selects.
- Load a local video to record its current time when tapping the field; click a timeline event to seek. Video is never uploaded.
- Insights: game/player/type/result filters, offense/defense totals, field/heat maps, goal placement, player stats.
- Exports: sign in, select one game for the free allowance, then download XLSX or CSV. XLSX includes Players, Events, Games. Repeat downloads of that game are allowed. Another game or a multi-game full-season export requires Pro. The API enforces the allowance atomically in D1.
- Playbook: shared tagging definitions, field orientation, and coordinate conventions.
- Setup: JSON device backup/restore. Keep backups private; restoration replaces this device's data.

## Hosting and database

`wrangler.jsonc` is **only the Pages configuration**: output directory, compatibility flags, public origin, and D1 binding. `functions/lacrosse/api/[[path]].ts` dispatches to the API in `server/`. `_routes.json` invokes Functions only for API paths; static assets remain static.

`wrangler.router.jsonc` is **only the path-routing Worker configuration**. The tiny `router/index.ts` forwards `/lacrosse` and `/lacrosse/*` to Pages, leaving the root site and `/dispatch` unchanged. It has no D1 or application logic. No DNS changes are required. Do not attach the apex domain directly to Pages or create a catch-all `avenyx.xyz/*` Worker route.

The existing D1 database and schema migrations have been preserved. Existing accounts, sessions, game records, and free-game entitlements remain compatible. When adding new SQL migrations, apply them before code that depends on them:

```sh
npx wrangler login
npx wrangler d1 migrations apply lacrosse-stats --remote
```

Ordinary UI/API changes deploy via GitHub automatically. Rare router/infrastructure changes can be published with `npm run deploy:router`. A manual full Pages deploy is `npm run deploy:pages`; it includes Functions too. Normal development should use Git-based publishing rather than creating competing manual deployments.

For account details, see [ACCOUNT_SETUP.md](ACCOUNT_SETUP.md); for payments, use [STRIPE_SETUP.md](STRIPE_SETUP.md). **Secrets now belong to the Pages project**, using `wrangler pages secret put NAME --project-name lacrosse-stats`, not the routing Worker. Configure Production secrets and redeploy after changes. Do not commit credentials or use `VITE_` variables for them.

## Source files

| Area                      | Files                                                                 |
| ------------------------- | --------------------------------------------------------------------- |
| UI                        | `src/App.tsx`, `src/styles.css`, `src/components/`                    |
| Local persistence         | `src/store.ts`, `src/model.ts`, `src/demo.ts`                         |
| Account UI                | `src/account.ts`, `src/components/Account.tsx`                        |
| Export rows/API downloads | `src/export.ts`, `server/exports.ts`                                  |
| Pages API entry           | `functions/lacrosse/api/[[path]].ts`, `server/index.ts`               |
| Authentication/billing    | `server/auth.ts`, `server/billing.ts`                                 |
| Validation/body limits    | `server/validation.ts`, `server/body.ts`                              |
| D1 SQL                    | `migrations/0001_initial.sql`, `migrations/0002_accounts_billing.sql` |
| Pages config              | `wrangler.jsonc`, `public/_routes.json`, `_redirects`, `_headers`     |
| Path router               | `router/index.ts`, `wrangler.router.jsonc`                            |
| Offline shell             | `public/sw.js`                                                        |
| Version metadata          | `scripts/build-meta.mjs`                                              |
| Checks                    | `tests/`, `.github/workflows/deploy.yml`                              |
| Types                     | Wrangler-generated `server/env.d.ts`, `router/env.d.ts`               |

## Practical limits

Signed-in data saves locally first and retries account sync when online. An authenticated library must load online before editing; once loaded, recording can continue through a connection loss. Spreadsheet downloads require a connection and session. Video files must be selected again after reload. Back up important data; browser storage can be cleared by the user or OS.

Signed-in recordings belong to the authenticated account and load on other devices. Use one active editing device per account: snapshot sync is last-write-wins, not multi-user conflict resolution. Signing out hides that account's library. Guest recordings use tab-scoped sessionStorage, are never synced to D1, and disappear when the tab closes. Signing in transfers the current guest recordings into the account library. Email verification/password-reset delivery and provider account linking remain future work.

Snapshot bounds are 8 MB, 100 teams, 3,000 players, 500 games, 20,000 events. Shots/dodges/picks require field coordinates; game-only stats store null coordinates. Field coordinates are normalized 0–1 with attack to the right; goal placement is viewed by the shooter. Shots on goal = goals + saves. Defense is separate from offensive production. The Playbook documents all conventions.

Recommended next: email verification/password reset, team sharing and roles, incremental conflict-aware sync, Hudl/Veo video integrations, and coaching/webhook automation.

Official references: [Pages Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/), [Pages Functions routing](https://developers.cloudflare.com/pages/functions/routing/), [Pages configuration and bindings](https://developers.cloudflare.com/pages/functions/wrangler-configuration/).

## Games and practice

The large **New +** button opens a choice between Game and Practice. Both types appear in the account’s recording library and have separate timelines and statistics. Practice uses sets instead of periods and supports the same field, goal, and local video tagging. Its player selector sits to the left on larger screens, with a name/jersey search over the current team’s roster (including imported teams); on phones it stays above the field. Search ignores case and accents, supports combined name/number queries, and preserves the selected player. Practice sessions do not appear in game spreadsheets or consume the free-game export allowance. Existing records remain games through migration `0003_practice_sessions.sql`.

The green SVG playing field uses a 110 × 60 yard coordinate system based on the supplied diagram: restraining lines 35 yards from each end, goals 15 yards from each end, three-yard crease radii, two-yard goal mouths, and wing lines ten yards from the sidelines. Only playing lines are drawn; dimension annotations and sideline facilities are omitted. Normalized event coordinates remain unchanged.

Account storage checks: `TEST_BASE=http://localhost:8790 node tests/account-library.mjs`. Full browser flow: `TEST_FRONT=http://localhost:8790/lacrosse/ node tests/account-ui.mjs`. These create isolated test accounts; use a local Pages server for development. Guest reloads retain sessionStorage, but closing the tab ends the guest session. Social sign-in preserves the guest session through its same-tab redirect. Older account-owned cloud workspaces and their export entitlements migrate atomically on first library access; unclaimed historical device data can be imported explicitly after sign-in.

## Account library and recording analysis

The signed-in Account menu lists **My games**, **My teams**, and **Subscriptions**, in that order. Signed-out visitors get Sign in. My games lists games/practices, team, date, location, event count, shots, and tagged goals. Open a row for the recording analyst, or use Open tracker to continue recording. My teams lists owned rosters, player/recording counts, and creation dates. Earlier records without creation metadata display “not recorded”; dates are not reconstructed.

My games imports this app’s XLSX workbooks and raw Events CSV. Imports validate normalized coordinates, enums, foreign references, limits, duplicate event IDs, and goalie tags, and remap all IDs before appending. A preview must be confirmed. Existing recordings remain intact; repeated imports intentionally create separate copies. Aggregate-only player/game summaries cannot recreate raw events and are rejected when they claim missing raw events. Spreadsheet parsing is loaded only when needed. New exports carry roster IDs/positions and goalie metadata for round trips; older multi-team workbooks may have incomplete roster metadata.

Analysis is scoped server-side to the authenticated account and selected recording. Automatic summaries and every displayed numerical statement are deterministic calculations over recorded events, with sample sizes and links to source event details. The optional Workers AI binding (`AI`, `@cf/meta/llama-3.3-70b-instruct-fp8-fast`) chooses relevant fact IDs for chat questions; model prose and unknown fact IDs are never displayed. Advice, causes, predictions, and general ability claims are excluded. When inference is unavailable, a clearly labeled recorded-data search remains available. AI questions are limited to 20 per account per five minutes. Workers AI usage is subject to Cloudflare’s account limits and pricing, including during local development.

Individual goalie analysis uses explicit `goalie_id` tags on defensive shots. Select **Goalie involved** when tagging shots against, or edit an older defensive shot to assign a rostered goalie. Defender identity is never automatically substituted for goalie identity. Save percentage uses saves / (saves + goals), excluding misses, blocks, and posts. Placement zones use shooter’s view. Descriptive higher/lower conversion comparisons require at least two attempts per compared group and do not imply general strengths, weaknesses, or coaching recommendations.

Apply `0004_library_analysis.sql` before deploying these features. It adds nullable team creation timestamps and event goalie IDs; historical dates and goalie assignments remain unknown. Checks: `node tests/library-ui.mjs` against local Pages, `TEST_FRONT=https://avenyx.xyz/lacrosse/ node tests/library-ui.mjs` for a test-account live check including real inference, and `npm test` for import/statistics/security tests.

References: [Workers AI binding](https://developers.cloudflare.com/pages/functions/bindings/#workers-ai), [JSON mode](https://developers.cloudflare.com/workers-ai/features/json-mode/).

### Roster import and deletion

My teams → Add new roster + accepts pasted player text or a public HTTPS roster page. Pages that block automated reads can be imported by pasting their player text. The authenticated `/lacrosse/api/roster-import` endpoint uses the existing Llama 3.3 70B Workers AI binding (no new key), limits requests to five per account per five minutes, bounds source size and time, validates redirect hosts, strips scripts, validates structured output, and requires an editable preview before saving. AI can misread or omit players; users must review names, jersey numbers and positions. Unknown positions are retained explicitly. Imports create a new roster and never overwrite one.

My games provides Delete with confirmation, removing the selected recording and its events. My teams provides Delete roster with an explicit linked-recording count: confirming removes that roster, its players and every recording referencing it, including opponent references. Changes use the existing account-scoped sync and persist across reloads. Deletion does not reset the account's free-export entitlement.

Roster sources now accept up to **250,000 characters**, with a visible input counter. Long sources are processed fully in overlapping UTF-8-bounded sections by the existing 70B model (at most three concurrent calls); duplicate records are merged and conflicting jersey/name pairs require correction. Website downloads allow up to 5 MB of HTML, prefer SIDEARM player records, and no longer silently truncate at 40,000 characters. If a site denies direct fetching, the importer tries the public [Jina Reader](https://jina.ai/reader/) in HTML mode, then extracts roster fields; only the public roster URL is sent to this service, never the user's session or private pasted text. That service has its own availability/rate limits, and some websites still block both methods. Such failures are explained with an option to paste the visible roster instead. Roster reviews remain mandatory.

Recording deletion also removes its now-unused opponent/practice placeholder team and opponent-only players, while preserving shared placeholders and actual rosters. My teams identifies rosters through owned players or recordings, rather than assuming an unreferenced team row is a roster; this hides empty artifacts left by earlier deletions without deleting ambiguous historical data.

### Browser navigation

App screens use History API entries under `/lacrosse/`, with hash routes compatible with existing bookmarks. Browser Back and Forward restore the previous screen and its recording/roster ID; repeated clicks on the current screen do not add duplicate entries. Recording links such as `#games:<id>`, `#practice:<id>`, `#analysis:<id>` and roster setup links `#setup:<team-id>` also survive reloads. Hash changes made by links update the rendered screen. Account authentication still gates private libraries and recordings.

Game/practice setup keeps existing roster selection compact: choose an account roster, then use **Edit team** only when changing its name or adding/removing players. **Create a new team** is the first dropdown option and reveals the creation form; after creating a team, its player editor opens automatically. Edits remain a draft until **Save roster** updates the stored account roster and closes the editor. Account synchronization is awaited, with an explicit pending-sync message when offline. Switching to another saved roster discards the unsaved editor draft. Removing players referenced by recorded events (including goalie tags) is disabled to preserve historical references.

Clicking a team row in **My teams** opens an in-page modal roster editor. It shares the game/practice editor and **Save roster** behavior, keeps the library URL unchanged, traps keyboard focus with a native dialog, and restores focus on close. Closing with X or pressing Escape prompts **Unsaved Changes Were Made** when the draft differs from the saved roster (including unfinished player details). **Save** saves and closes; **Exit** discards and closes. Escape from the confirmation returns to editing. Unchanged editors close immediately; successful saves update the row and account library.

### Interface motion

Screen navigation slides left/right in about 180 ms, with Back/Forward direction based on the current history entry. Native View Transitions animate only the main content; browsers without that API use a lightweight incoming-content animation. Fast repeated navigation skips older animations and keeps the latest destination. Dialogs fade/scale open (180 ms) and remain mounted through a short close animation (130 ms), including nested unsaved-roster prompts. The account dropdown also eases open/closed. OS **Reduce Motion** disables these effects. No animation library is required.

Privacy policy: `/lacrosse/privacy/` is available without signing in, linked from the footer and sign-in form. It describes implemented storage and provider behavior, including practice exports. No contact email is published on the policy.

Practice downloads: use **Download** beside a recording in My games, or **Practice stats & downloads** in the tracker. The selected recording opens in the dashboard with Excel and CSV controls. Practices use the same authenticated export endpoint and one-free-recording entitlement as games; Pro enables multiple recordings and full-season/all-practice downloads. The workbook retains Players, Events, and Games sheet names for import compatibility, with practice rows marked `kind: practice`. `node tests/practice-download-ui.mjs` verifies this flow against `TEST_FRONT` (the live app by default).

Game-only counters: ground balls, turnovers, caused turnovers, assists, faceoffs won/lost, clears successful/failed, and penalties (counts only). These do not require field or goal locations and are excluded from practice by server validation. They are manually tagged and are not inferred from other events. Player and game export summaries and recorded-data analysis include them. Apply D1 migration `0005_game_stats.sql` before deploying the new tracker; it preserves existing event columns, rows, and indexes while extending event types and allowing absent locations.
