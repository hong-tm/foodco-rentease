# fc-back agent notes

Paths are relative to `fc-back/`; run the commands from here.
Oracle lint: `pnpm lint:oracles`. Oracle typecheck: `pnpm typecheck:oracles`.

One lint rule is off on purpose: `oracle/law-block` wants the laws in a file
comment, but the root `AGENTS.md` allows no code comments. Write the laws of
each oracle file in this file instead. Every other oracle rule stays on.

## Password laws

`tests/password.oracle.test.ts` enforces these on the form schemas in
`lib/sharedType.ts`. Authority: the sign-up schema's rules (commit 43877f4)
and the decision by YiHong (GitHub hong-tm), 2026-12-11.

- **Policy.** Sign-up, reset and change accept a new password exactly when it
  is 8 to 32 characters long and holds an ASCII uppercase letter, an ASCII
  lowercase letter, a digit and one of ``$&+,:;=?@#|'<>.^*()%!-``.
- **Sign-in.** The form accepts every non-empty password. Complexity is
  checked only when a password is set, so older accounts can still sign in.
- **Confirmation.** A set form reports "Passwords do not match" exactly when
  the two copies differ, whether or not the password meets the policy.
- **Reasons.** A set form reports one message per policy clause broken.
- **No throw.** `safeParse` never throws on any two strings.

Undecided: whether length counts UTF-16 units or code points (the model accepts
either), and whether `_ ~ / \ [ ] { } "`, backtick and space should count as
special. Not covered: name, email, token and `currentPassword`, the browser
forms, and the auth server.

<!-- BEGIN @tanstack/oracles (template 9) -->

## Oracle tests

This repository tests its design with `@tanstack/oracles`. An oracle
captures the code's design as laws and enforces them against an independent
model. Work oracle first, production second.

**Who owns what.** The laws belong to the people who maintain this
repository: what the code promises, the authority for each promise, and its
limits. Propose a law, but do not adopt or change one without their
approval. The production code that the oracles own is yours. Whenever you
change it, do a good job, not a minimal or lazy one: the fast, small,
elegant version, as an optimizing compiler for the oracle would write it.
Anything that keeps every oracle passing is allowed, so a big refactor is
fine when it makes the code better; the oracle is the review. Keep it in
proportion to the task: improve the code the work touches, and when you see
a larger win elsewhere, offer it instead of turning the task into a long
optimization project.

**How the work goes.**

- **Probe first.** Before you propose anything, call the real code with
  small scripts and show what they print. Every law and every finding comes
  with a probe that can be rerun.
- **Propose the laws, then build only the approved ones.** Each law is a
  "For every …" sentence with where its promise is written: the docs, a
  test, or a maintainer's decision. A question nobody has decided is fine:
  state it as a limit.
- **Red first, like TDD, but the oracle goes red.** A bug becomes a law and
  a history that fail on the unchanged code. Then fix production at once,
  and show the run going green.
- **Never weaken or quarantine an oracle:** no skip, no `test.fails`, no
  loosened expectation, no switch that turns a check off.
- **Build the strongest model the laws need.** Compare every observable
  result they speak about. The model states the rule a user relies on,
  never the code's algorithm, even when the docs describe that algorithm.
  Give each law a calibration: a wrong answer the check must reject.
- **Run the oracles only through the gap check, never Vitest alone.** It
  prints each owner file's result first, then each gap as it is judged, and
  ends with one `oracle-gaps: done` line. A run
  can take minutes: run it in the background with `oracle-gaps start` (it
  prints the run's pid and its own log's path) and wait with `oracle-gaps
watch --log <path> --pid <n>`, which blocks until a line to act on
  arrives (a failing oracle of the baseline, the baseline's decisive line,
  `blocked`, a `gap`, or `done`) or the run ends, acting on a failure
  first. Never poll the log on a tight timer or a scheduled-wakeup loop,
  and do not wake on `progress` or `busy` lines. Stop a run only with
  `oracle-gaps stop --pid <n>`, the pid `start` printed, never by name.
- **Green is not done.** A gap is a change to code a property lists that no
  law notices. Code no property lists is uncovered design: report it and ask
  whether to design it now. Never narrow an `owns` list to remove a gap.
  There are no equivalent mutants: never call one equivalent.
  Widen the histories or the check until the oracle sees it, and keep going
  until a bug or a design question turns up.
- **Report classes of bugs:** the rule broken, and the measured share of
  generated inputs that break it. Never call one minor.

**Skills.**

- To explore an area of the code (or the whole repository), find where an
  oracle would help, or propose a new one, read
  `node_modules/@tanstack/oracles/skills/oracles-explore/SKILL.md` in full
  and follow it.
- Before you create or change an oracle, or change production code that an
  oracle owns, read `node_modules/@tanstack/oracles/skills/oracles-design/SKILL.md`
  in full and follow it.
- Before you review oracle work, read
  `node_modules/@tanstack/oracles/skills/oracles-review/SKILL.md` in full.
- Before you act on review findings, read
  `node_modules/@tanstack/oracles/skills/oracles-evaluate-review/SKILL.md` in
  full.
- When the developer keeps asking about a promise, is surprised by a
  result, or types `/oracles-explain`, read
  `node_modules/@tanstack/oracles/skills/oracles-explain/SKILL.md` in full
  and follow it.
- When the developer asks for a picture, a visualization, or a diagram of
  an oracle history, a bug, a set of runs, or a law question, or types
  `/oracles-visualize`, read
  `node_modules/@tanstack/oracles/skills/oracles-visualize/SKILL.md` in full
  and follow it.
- Lint each oracle file and each changed production file after you edit it.
  Fix every report. Do not disable a rule.
- Typecheck each oracle file after you edit it (Vitest strips types without
  checking them).
- Oracle files: `tests/**/*oracle*.test.ts`. Gap check: `pnpm oracles:gaps`.

<!-- END @tanstack/oracles -->
