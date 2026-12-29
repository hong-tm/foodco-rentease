# FoodCo RentEase verification map

Maintained recipes for the user-facing features. Read this index, then the feature file.

## Baseline preconditions

- `scripts/launch.sh` finished, its `<run>/env` is sourced, and `scripts/doctor.sh` prints `doctor: OK`. `scripts/run-all.sh` does all of this per journey.
- Seed data as listed in `SKILL.md`. Journeys mutate it; relaunch (teardown + launch) for a clean baseline.
- Playwright resolvable from the repo (see `SKILL.md`).

## Driving conventions

- Select by ARIA role and accessible name. Labels below are copied from the live ARIA snapshot on d056739.
- Wait for the specific API response, not for time.
- Read the database row back after every mutation.

## Features

| ID | File | Role | Driven by a journey |
|---|---|---|---|
| sign-in | [sign-in.md](sign-in.md) | all | API only (`login.mjs`) |
| forgot-password | [forgot-password.md](forgot-password.md) | anon | `journey-forgot-password.mjs` |
| password-policy | [forgot-password.md](forgot-password.md) | anon, user | `journey-password-policy.mjs` |
| admin-overview | [admin-overview.md](admin-overview.md) | admin | `drive.mjs` snapshot |
| lease-stall | [lease-stall.md](lease-stall.md) | admin | `journey-lease-stall.mjs` |
| utility-bill | [utility-bill.md](utility-bill.md) | admin | `journey-utility-bill.mjs` |
| payment-settlement | [payment-settlement.md](payment-settlement.md) | rental, user | `journey-payment-settlement.mjs` |
| appointments-feedback | [appointments-feedback.md](appointments-feedback.md) | user, admin | `journey-appointment.mjs`, `journey-send-feedback.mjs`, `journey-feedback-delete.mjs` |
