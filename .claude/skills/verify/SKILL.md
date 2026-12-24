---
name: verify
description: "Verify the foodco-rentease workspace with backend and frontend builds, design checks, and the project's required UI evidence path. Use before shipping application changes."
user-invocable: true
---

# Verify foodco-rentease

Run commands from the repository root at `/root/foodco-rentease`.

## Doctor

Confirm the workspace and package managers are available.

```bash
test -f fc-back/package.json && test -f fc-front/package.json
node --version
pnpm --version
```

Read the relevant nested `AGENTS.md` before changing backend or frontend code.

## Build and checks

Run the checks relevant to the changed surface.

```bash
pnpm -C fc-back build
pnpm -C fc-front build
pnpm -C fc-front knip
node scripts/check-design.mjs
```

For backend changes, also run the repository's formatting check. It may rewrite files, so inspect the diff afterward.

```bash
pnpm -C fc-back check
git diff --check
```

For backend oracle-owned changes, use the repository's oracle command.

```bash
pnpm -C fc-back oracles:gaps
```

## UI evidence

A UI change is not verified by a build alone. Seed representative data, start the normal frontend and backend entry points described by the repository, drive the changed user path in the real rendered surface, and capture before and after screenshots. Check the visible result and the relevant side effect. Keep evidence outside the repository or in its existing ignored evidence location.

If the app cannot start or the path cannot be reached, report the exact command, error, and prerequisite. Do not replace a failed real-path check with an internal setter or a test-only endpoint.

## Evidence

Report the exact commands, exit codes, build output, knip result, design-check result, and screenshot paths for UI changes. State which checks were skipped and why. A successful build proves the code compiles and bundles. A UI change also requires visual evidence from the real rendered surface.

## Cleanup

Stop only processes started by this verification run, using their recorded PIDs. Remove temporary seed data and scratch state created by the run while preserving screenshots and command output.
