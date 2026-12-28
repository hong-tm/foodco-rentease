---
name: verify-foodco
description: Launch FoodCo RentEase (fc-back + built fc-front) against a throwaway Postgres with seed data, sign in as a seeded admin/rental/user, and drive the real UI with Playwright to prove a change works end to end (UI action, API call, database row). Use before claiming any fc-front or fc-back behavior change works, and to reproduce a bug on the real surface.
---

# Verify FoodCo RentEase

Unit checks (tsc, oxlint, knip) cannot see whether a button reaches the API. This skill runs the production bundle the way prod does (`node dist/index.js` serving `fc-back/webpage`), on its own Postgres, and drives it as a user.

All commands run from the repo root. Scripts live in `.agents/skills/verify-foodco/scripts/` (`$S` below). Browser scripts need Playwright with Chromium resolvable from the repo (on this machine the global install is linked at `/node_modules`; CI runs `npm install --no-save playwright`).

## Run every journey

```bash
pnpm -C fc-front verify:e2e          # = $S/run-all.sh; or $S/run-all.sh lease-stall appointment
```

Builds once (production `tsc` + `vite build` into a temp app dir, the worktree's `dist/` and `webpage/` stay untouched), then gives each `journey-*.mjs` a freshly launched and seeded instance. Prints and writes `run-all.txt` (one `PASS`/`FAIL <journey>` line each, then `pass=N fail=M`) to the evidence dir; exits non-zero on any FAIL. CI runs it on every PR and nightly (`.github/workflows/verify-e2e.yml`), with `pnpm -C fc-front test` for Vitest and `pnpm -C fc-front test:scripts` for the Node tests.

## Launch

```bash
S=.agents/skills/verify-foodco/scripts
pnpm -C fc-back install && pnpm -C fc-front install   # fresh worktree only
$S/launch.sh            # builds into the run dir, then starts; --no-build serves $FOODCO_VERIFY_APP or fc-back/dist + webpage
source <run dir>/env    # launch.sh prints this line last; every other script needs it
```

What it does: picks a fresh `mktemp` run dir and three free ports, `initdb`s a cluster in `<run>/pg` (as the `postgres` OS user when run as root), builds (`build.sh`), creates the schema from the app's own Sequelize models (`seed.mjs`; main has no migration step), seeds data, starts the app, then runs doctor. Ready = doctor prints `doctor: OK`. Two launches never share a port, run dir or build, so parallel runs are safe.

Seed data: users `admin@verify.test`, `rental@verify.test`, `user@verify.test` (password `Verify-pass-123`, email verified); tiers Standard/Premium/Corner; stalls 1–8, stall 1 leased to the rental user, 2–8 free; one feedback on stall 1.

Override with env: `FOODCO_VERIFY_RUN` (run dir), `FOODCO_VERIFY_EVIDENCE`, `FOODCO_PG_PORT`, `FOODCO_APP_PORT`, `FOODCO_STRIPE_PORT`, `FOODCO_VERIFY_APP` (prebuilt app dir for `--no-build`). launch.sh records them in `<run>/env` and refuses to start if that file exists: one instance per run dir, never drive one you did not start.

Prerequisite: Postgres server binaries under `/usr/lib/postgresql/*/bin` (`apt install postgresql`; the system service can stay disabled).

## Doctor

```bash
$S/doctor.sh
```

Read-only. Fails unless: our pid is alive and owns the app port, Postgres answers, `GET /api` answers, and `/api/stalls` returns seeded stalls. Prints the git revision under test. Run it whenever anything looks off.

## Drive

Sign-in: `node $S/login.mjs <admin|rental|user>` posts to the real `/api/auth/sign-in/email` and saves a Playwright storageState in the run dir. `drive.mjs` calls it automatically. `drive.mjs` also serves a stand-in for Cloudflare's Turnstile script that hands widgets the dummy token, so captcha-gated forms (forgot password) can be submitted on localhost.

```bash
node $S/drive.mjs admin /dashboard/stall-availability shot-name   # ARIA snapshot + screenshot + API/console errors
node $S/journey-lease-stall.mjs                                   # one feature journey, exit 0 = PASS
```

For a new journey, copy a `journey-*.mjs`: `import { journey, open, sql } from './drive.mjs'`, select by role and accessible name (see the feature files), wait for the specific API response, read the row back with `sql()`, and end with `finish(ok, errors)`. run-all picks up every `journey-*.mjs` by itself.

Database read-back:

```bash
psql -h localhost -p "$FOODCO_PG_PORT" -U foodco -d foodco -c 'select * from "Stalls"'
```

Table names are quoted and capitalised (`"Stalls"`, `"Payments"`, `"StallTiers"`, `"Feedbacks"`, `"Notifications"`, `"Utilities"`); auth tables are `"user"`, `account`, `session`, `verification`.

## Evidence

Goes to `$FOODCO_VERIFY_EVIDENCE` (a `mktemp` dir by default; timestamped PNGs, `<journey>.log`, and from run-all `run-<journey>.out` plus `run-all.txt`). A proof has all three: the UI action, the API response status, and the database row after. A success toast alone is not proof: on cfb5b21 the stall form showed "Stall updated successfully" while sending no request. For a bug fix, run the journey on the base commit first and keep that failing log next to the passing one.

## Cleanup

```bash
$S/teardown.sh
```

Kills the app pid from `app.pid`, stops the Postgres cluster, deletes the run dir. Evidence is kept. `fc-back/dist` and `fc-back/webpage` are gitignored build output and stay.

## What this does not cover

Placeholders in `env.sh` make these fail on purpose: email delivery (Resend; journeys read tokens from the `verification` table instead), the real Stripe (card form, Stripe's own webhook delivery; `fake-stripe.mjs` stands in for its API), Google/GitHub OAuth, Sentry. The real Turnstile challenge is never solved (see `features/sign-in.md`). Verify those paths elsewhere or add test credentials through `request_secret`, never by pasting keys.

## Feature map

`features/README.md` indexes the user-facing features and how to drive each. Keep it current with `/maintain-verification-skill` when routes or labels change.
