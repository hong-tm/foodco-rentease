#!/usr/bin/env bash
# Start an isolated Postgres + the built foodco app. Usage: launch.sh [--no-build]
# Without FOODCO_* overrides it uses a fresh mktemp run dir and free ports, so instances never collide.
# --no-build serves the build in $FOODCO_VERIFY_APP (from build.sh), else fc-back/dist + fc-back/webpage.
set -euo pipefail
source "$(dirname "$0")/env.sh"
[ -n "$PG_BIN" ] || { echo "Postgres binaries not found under /usr/lib/postgresql (apt install postgresql)" >&2; exit 1; }

RUN="${RUN:-$(mktemp -d "${TMPDIR:-/tmp}/foodco-verify.XXXXXX")}"
if [ -e "$RUN/env" ]; then
  echo "refusing: $RUN already holds an instance (or a stale run). Run teardown.sh first." >&2; exit 1
fi
EVIDENCE="${EVIDENCE:-$(mktemp -d "${TMPDIR:-/tmp}/foodco-verify-evidence.XXXXXX")}"
PG_PORT="${PG_PORT:-$(free_port)}"
APP_PORT="${APP_PORT:-$(free_port)}"
mkdir -p "$RUN/pg" "$EVIDENCE"
RUN="$(cd "$RUN" && pwd)" EVIDENCE="$(cd "$EVIDENCE" && pwd)" # used after cd "$APP" and by other scripts
app_env
printf 'export FOODCO_VERIFY_RUN=%q FOODCO_VERIFY_EVIDENCE=%q FOODCO_PG_PORT=%q FOODCO_APP_PORT=%q\n' \
  "$RUN" "$EVIDENCE" "$PG_PORT" "$APP_PORT" >"$RUN/env"

if [ "${1:-}" = "--no-build" ]; then
  APP="${FOODCO_VERIFY_APP:-$ROOT/fc-back}"
  [ -f "$APP/dist/index.js" ] && [ -f "$APP/webpage/index.html" ] || { echo "--no-build but $APP has no dist/ or webpage/" >&2; exit 1; }
else
  APP="$RUN/app"
  "$SKILL/scripts/build.sh" "$APP" >/dev/null
fi

[ "$(id -u)" = 0 ] && chown -R postgres "$RUN"
as_pg "$PG_BIN/initdb" -D "$RUN/pg" -U foodco --auth=trust >"$RUN/initdb.log"
as_pg "$PG_BIN/pg_ctl" -D "$RUN/pg" -l "$RUN/pg.log" -w \
  -o "-p $PG_PORT -k $RUN -c listen_addresses=localhost" start >/dev/null
"$PG_BIN/createdb" -h localhost -p "$PG_PORT" -U foodco foodco

(cd "$APP" && node --input-type=module <"$SKILL/scripts/seed.mjs")

cd "$APP"
nohup node dist/index.js >"$RUN/app.log" 2>&1 &
echo $! >"$RUN/app.pid"

for _ in $(seq 1 60); do
  if grep -q "Server is running on" "$RUN/app.log"; then
    "$SKILL/scripts/doctor.sh" && { echo "source $RUN/env"; exit 0; }
  fi
  if ! kill -0 "$(cat "$RUN/app.pid")" 2>/dev/null; then break; fi
  sleep 0.5
done
echo "app did not become ready; tail of $RUN/app.log:" >&2; tail -20 "$RUN/app.log" >&2; exit 1
