# Rob Protocol

Frontend: https://rsemenov81-hash.github.io/protocol-os/rob/ (published from `main`).

Backend: Cloudflare Worker `rob-protocol` at https://rob-protocol.rsemenov81.workers.dev,
KV binding `ROB_KV`, secrets `ADMIN_CODE` (Roman) and `MEMBER_CODE` (Rob). Created
2026-12-02. The codes live only in Cloudflare secrets and Roman's private local settings,
never in this repository or in a URL.

## What this app is

Rob's app is Scott's app under another name: same Today / Stacks / Labs / Progress / More
shell, dated protocol history, CSV exports, private document archive and dose gate. Every
change made to `scott/` should be re-applied here (rename `Scott`→`Rob`, `scott`→`rob`,
`SCOTT_KV`→`ROB_KV`, and point assets at `../scott/assets/`). The photographs and films are
shared from `../scott/assets/`, so deploy them together. Rob has his own amber icons.

## Private records

`worker.js` starts with an empty protocol (`SEED.compounds = []`). Rob's regimen was loaded
through `POST /admin` with `baseRev`, so it exists only in `ROB_KV`. Do not add it to this file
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

`node --test tests/rob-worker.test.mjs` (auth, empty seed, blends, dose gate, push, documents)
and `npm run e2e:rob` (Chromium and WebKit walkthrough with synthetic records only).

## Durable Object for the record (December 15, 2026)

The worker's record (`state`) now lives in one Durable Object, `StateStore`, bound as `STATE`.
KV is eventually consistent: for up to about 60 seconds after a save it could still serve the
previous record, so the app showed the old schedule right after "Saved", a retry hit
"Someone saved first", and a dose logged in that window could write the old record back.
Every read and change of the record now goes through the one object, one request at a time.

The deploy config needs, beside the KV binding:

```toml
[[durable_objects.bindings]]
name = "STATE"
class_name = "StateStore"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["StateStore"]
```

On its first request the object copies the record from KV; after every change it writes a copy
back to KV `state`, so rolling back to an older worker version still finds current data.
`document:*`, `vapid`, `subs` and reminder markers stay in KV.
