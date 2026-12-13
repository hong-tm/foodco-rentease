#!/usr/bin/env bash
# Deploy fc-front build + fc-back dist to foodco PROD (foodco.nullsoul.com,
# pm2-managed node on :3000). Frontend lands in webpage/, backend dist is
# rebuilt and swapped with a restart of the exact pm2 process.
# Rollback: /www/wwwroot/foodco.nullsoul.com/{webpage,dist}.bak-<stamp>
set -euo pipefail

SSH="ssh -i ~/.ssh/omo_key -o IdentitiesOnly=yes -o ConnectTimeout=15"
HOST=root@2a13:a5c7:2000:100::103
REMOTE_DIR=/www/wwwroot/foodco.nullsoul.com
STAMP=$(date +%Y%m%d-%H%M%S)
PORT=3000
READY_TIMEOUT=60

listener_pid() { ss -tlnpH "sport = :$1" | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2; }
wait_ready() {
  local port=$1 old=$2 deadline=$((SECONDS + $3)) pid='' code=''
  while [ "$SECONDS" -lt "$deadline" ]; do
    pid=$(listener_pid "$port")
    if [ -n "$pid" ] && [ "$pid" != "$old" ]; then
      code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "http://127.0.0.1:$port/" || true)
      if [ "$code" = 200 ]; then echo "$pid"; return 0; fi
    fi
    sleep 1
  done
  echo "last pid=${pid:-none} http=${code:-none}" >&2
  return 1
}

echo '--- build ---'
# Tag both bundles with the shipped commit so Sentry groups errors per release.
VITE_SENTRY_RELEASE="$(git rev-parse --short HEAD)" pnpm -C fc-front build
SENTRY_RELEASE="$(git rev-parse --short HEAD)" pnpm -C fc-back build
LOCAL_MD5=$(md5sum fc-back/webpage/index.html | awk '{print $1}')
echo "local  md5: $LOCAL_MD5"

echo '--- backup ---'
$SSH $HOST "cd $REMOTE_DIR && tar -czf webpage.bak-$STAMP.tgz webpage && tar -czf dist.bak-$STAMP.tgz dist && ls *.bak-$STAMP.tgz"

echo '--- sync + swap webpage ---'
$SSH $HOST "rm -rf $REMOTE_DIR/webpage.new && mkdir -p $REMOTE_DIR/webpage.new"
tar -C fc-back/webpage -cf - . | $SSH $HOST "tar -C $REMOTE_DIR/webpage.new -xf -"
$SSH $HOST "cd $REMOTE_DIR && mv webpage webpage.prev && mv webpage.new webpage && rm -rf webpage.prev"

echo '--- sync + swap dist ---'
$SSH $HOST "rm -rf $REMOTE_DIR/dist.new && mkdir -p $REMOTE_DIR/dist.new"
tar -C fc-back/dist -cf - . | $SSH $HOST "tar -C $REMOTE_DIR/dist.new -xf -"
$SSH $HOST "cd $REMOTE_DIR && mv dist dist.prev && mv dist.new dist && rm -rf dist.prev"

echo "--- restart :$PORT by exact pid ---"
PID=$($SSH $HOST "$(declare -f listener_pid); listener_pid $PORT")
if [ -z "$PID" ]; then echo "no listener on :$PORT — refusing to start a second process"; exit 1; fi
$SSH $HOST "kill $PID"
NEWPID=$($SSH $HOST "$(declare -f listener_pid wait_ready); wait_ready $PORT $PID $READY_TIMEOUT") || {
  echo "restart failed: no new pid serving 200 on :$PORT within ${READY_TIMEOUT}s (pm2 should revive it — check PM2_HOME=/home/www/.pm2)"
  exit 1
}
echo "restarted pid=$NEWPID (was $PID), serving 200"

echo '--- verify ---'
REMOTE_MD5=$($SSH $HOST "md5sum $REMOTE_DIR/webpage/index.html" | awk '{print $1}')
echo "remote md5: $REMOTE_MD5"
[ "$REMOTE_MD5" = "$LOCAL_MD5" ] || { echo 'MD5 MISMATCH'; exit 1; }
CODE=$(curl -s -o /dev/null -w '%{http_code}' https://foodco.nullsoul.com/)
CODE2=$(curl -s -o /dev/null -w '%{http_code}' https://foodco.nullsoul.com/)
ASSET=$(curl -s https://foodco.nullsoul.com/ | grep -o 'assets/index-[^"]*\.js' | head -1)
echo "codes: $CODE $CODE2 | served asset: $ASSET"
echo 'deploy OK (rollback: restore webpage/dist .bak-'$STAMP'.tgz)'
