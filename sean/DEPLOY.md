# Sean Protocol

Frontend: https://rsemenov81-hash.github.io/protocol-os/sean/ (published from `main`).

Backend: Cloudflare Worker `sean-protocol` at https://sean-protocol.rsemenov81.workers.dev,
KV binding `SEAN_KV`, secrets `ADMIN_CODE` (Roman) and `MEMBER_CODE` (Sean). Created
2026-12-03. The codes live only in Cloudflare secrets and Roman's private local settings,
never in this repository or in a URL.

## What this app is

Sean's app is Scott's app under another name: same Today / Stacks / Labs / Progress / More
shell, dated protocol history, CSV exports, private document archive and dose gate. Every
change made to `scott/` should be re-applied here (rename `Scott`→`Sean`, `scott`→`sean`,
`SCOTT_KV`→`SEAN_KV`, and point assets at `../scott/assets/`). The photographs and films are
shared from `../scott/assets/`, so deploy them together. Sean has his own coral icons. Rob's app (`rob/`) is the same build.

## Private records

`worker.js` starts with an empty protocol (`SEED.compounds = []`). Sean's regimen was loaded
through `POST /admin` with `baseRev`, so it exists only in `SEAN_KV`. Do not add it to this file
or to tests: the repository is public. Change it in the app (pencil on each card) or through
`/admin`.

## Reminders

The worker contains the same push-reminder code as Scott's, but its Cron Trigger is **not
attached**: the Cloudflare account is at the Workers Free limit of five cron triggers
(health-hub, jamal-protocol, protocol-sync, scott-protocol, trey-protocol). Until a slot is
freed or the account moves to Workers Paid, the bell can subscribe a phone and send a test, but
no daily reminders are sent. To turn them on, add `*/15 * * * *` under Settings → Triggers (or
uncomment `[triggers]` in the local wrangler config) and redeploy.

## Validation

`node --test tests/sean-worker.test.mjs` (auth, empty seed, blends, dose gate, push, documents)
and `npm run e2e:sean` (Chromium and WebKit walkthrough with synthetic records only).
