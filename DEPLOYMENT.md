# Live deployment

Deployed October 14, 2026.

- App: https://avenyx.xyz/lacrosse/
- Pages production origin: https://lacrosse-stats.pages.dev
- API health: https://avenyx.xyz/lacrosse/api/health
- Worker: `lacrosse-router`
- D1 database: `lacrosse-stats`, binding `DB`
- D1 migration: `migrations/0001_initial.sql`, applied remotely
- Routes: `avenyx.xyz/lacrosse` and `avenyx.xyz/lacrosse/*`
- Existing root site and `/dispatch` routes preserved. No DNS records changed.

## Validation performed

- TypeScript and production Vite build; Worker deployment dry run.
- Unit checks: offense/defense aggregation, shooting %, shot coordinates, reference integrity, game-scoped exports.
- Desktop/iPad/phone Chromium browser workflows: logging, undo, edit, persistence, spreadsheet download; no horizontal overflow or browser exceptions.
- Actual downloaded XLSX opened with SheetJS: Players, Events, Games, all raw events and edited notes present.
- Local D1 runtime: snapshot round-trip, workspace isolation, invalid payload rejection, origin restriction, deletion propagation.
- Live domain: landing and assets, slash redirect, API health, real game/event sync to D1.
- Live offline reload, offline event logging, and sync after reconnecting.
- Existing root site's HTTP status and response-content SHA-256 matched the pre-deployment baseline.
- Axe WCAG 2 A/AA and 2.1 AA automated audit: zero violations in landing, tracker, dashboard, dictionary, setup, in light and dark themes. Automated audits do not replace manual assistive-technology testing.
- Local video fixture: file loading, timestamp capture, and event-to-video seeking.
- Corrupted local data remained preserved; JSON backup restoration recovered the roster/events. Simulated full storage rejected a new player without claiming it saved.
- npm audit: zero reported vulnerabilities.

QA used isolated test workspaces and removed only their D1 records afterward.

## Subsequent updates

```sh
npm ci
npm run deploy:pages
npm run deploy:worker
```

Only run migration commands when adding a new schema migration. No additional Cloudflare or DNS setup is needed for the current deployment. See README.md for the full beginner setup guide, source-file index, v1 limitations, and recommended next features.

## Account/subscription update

- Black-and-white light/dark design, account dialogs, and authenticated XLSX/CSV API deployed.
- Email/password accounts are live; Google and Apple integrations are included and hidden until provider credentials are set.
- One free game per account is enforced atomically in D1. Repeat downloads of that same game are allowed; another game/full season requires Pro.
- Pro is USD $20/month; Stripe is deliberately deferred. No payments can be collected until both Stripe secrets are configured.
- Local and live API tests passed for unauthorized downloads, concurrent first-game requests, shared CSV/XLSX allowance, logout/login persistence, and disabled billing. Local fixture tests passed for subscription activation/revocation.
- Signed-in browser downloads and the existing live/offline workflow passed. All five main views plus account sign-in/register dialogs passed automated light/dark WCAG checks.
- Private source repository: https://github.com/owc2/lacrosse-stats. GitHub Actions targets the existing Pages/Worker deployment. Automatic publishing needs the repository secret CLOUDFLARE_API_TOKEN; no deployment token has been supplied yet.
- Setup instructions: ACCOUNT_SETUP.md. Live Stripe payments and provider OAuth flows are untested until their accounts/credentials are configured.
