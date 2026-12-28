#!/usr/bin/env bash
# Start the app of a launched instance, stopping its previous process first. launch.sh calls it;
# a journey calls it again to see what the app does on boot.
set -euo pipefail
source "$(dirname "$0")/env.sh"
need_run
if [ -f "$RUN/app.pid" ]; then
  old=$(cat "$RUN/app.pid")
  kill "$old" 2>/dev/null || true
  for _ in $(seq 1 40); do kill -0 "$old" 2>/dev/null || break; sleep 0.25; done
fi

cd "$RUN/current-app"
nohup node dist/index.js >"$RUN/app.log" 2>&1 &
echo $! >"$RUN/app.pid"

for _ in $(seq 1 60); do
  if grep -q "Server is running on" "$RUN/app.log"; then
    "$SKILL/scripts/doctor.sh" && exit 0
  fi
  if ! kill -0 "$(cat "$RUN/app.pid")" 2>/dev/null; then break; fi
  sleep 0.5
done
echo "app did not become ready; tail of $RUN/app.log:" >&2; tail -20 "$RUN/app.log" >&2; exit 1
