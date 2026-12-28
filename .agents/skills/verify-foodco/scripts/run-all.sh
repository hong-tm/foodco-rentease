#!/usr/bin/env bash
# Build once, then run every journey (or the ones named) on a freshly seeded instance each.
# Usage: run-all.sh [journey-name ...]   e.g. run-all.sh lease-stall appointment
# Writes $FOODCO_VERIFY_EVIDENCE/run-all.txt and exits non-zero if any journey fails.
set -uo pipefail
source "$(dirname "$0")/env.sh"
cd "$ROOT"
work=$(mktemp -d "${TMPDIR:-/tmp}/foodco-verify-all.XXXXXX") || { echo "mktemp failed" >&2; exit 1; }
chmod 755 "$work"
trap 'FOODCO_VERIFY_RUN="$FOODCO_VERIFY_RUN" "$SKILL/scripts/teardown.sh" >/dev/null 2>&1; rm -rf "$work"' EXIT
export FOODCO_VERIFY_EVIDENCE="${FOODCO_VERIFY_EVIDENCE:-$(mktemp -d "${TMPDIR:-/tmp}/foodco-verify-evidence.XXXXXX")}"
export FOODCO_PG_PORT="${FOODCO_PG_PORT:-$(free_port)}" FOODCO_APP_PORT="${FOODCO_APP_PORT:-$(free_port)}" FOODCO_STRIPE_PORT="${FOODCO_STRIPE_PORT:-$(free_port)}"
export FOODCO_VERIFY_APP="$work/app" FOODCO_VERIFY_RUN="$work/run"
mkdir -p "$FOODCO_VERIFY_EVIDENCE"
"$SKILL/scripts/build.sh" "$FOODCO_VERIFY_APP" >/dev/null || exit 1

if [ $# -gt 0 ]; then names=("$@"); else
  names=(); for f in "$SKILL"/scripts/journey-*.mjs; do n=$(basename "$f" .mjs); names+=("${n#journey-}"); done
fi

summary="$FOODCO_VERIFY_EVIDENCE/run-all.txt"
echo "run-all $(git rev-parse --short HEAD) $(date -u +%FT%TZ) app=:$FOODCO_APP_PORT pg=:$FOODCO_PG_PORT" | tee "$summary"
pass=0; fail=0
for name in "${names[@]}"; do
  "$SKILL/scripts/teardown.sh" >/dev/null
  start=$SECONDS
  if ! "$SKILL/scripts/launch.sh" --no-build >/dev/null 2>"$FOODCO_VERIFY_EVIDENCE/launch-$name.err"; then
    echo "FAIL $name (launch; see launch-$name.err)" | tee -a "$summary"; fail=$((fail+1)); continue
  fi
  if node "$SKILL/scripts/journey-$name.mjs" >"$FOODCO_VERIFY_EVIDENCE/run-$name.out" 2>&1; then
    echo "PASS $name ($((SECONDS-start))s)" | tee -a "$summary"; pass=$((pass+1))
  else
    echo "FAIL $name ($((SECONDS-start))s; see run-$name.out)" | tee -a "$summary"; fail=$((fail+1))
    cp "$FOODCO_VERIFY_RUN/app.log" "$FOODCO_VERIFY_EVIDENCE/app-$name.log" 2>/dev/null
  fi
done
echo "pass=$pass fail=$fail evidence=$FOODCO_VERIFY_EVIDENCE" | tee -a "$summary"
[ "$fail" -eq 0 ]
