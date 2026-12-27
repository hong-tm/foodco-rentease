#!/usr/bin/env bash
# Production build of fc-back + fc-front into a self-contained app dir. Usage: build.sh <out-dir>
# The worktree's fc-back/dist and fc-back/webpage are not touched, so parallel runs never share a build.
set -euo pipefail
source "$(dirname "$0")/env.sh"
out="${1:?usage: build.sh <out-dir>}"
mkdir -p "$out"
out="$(cd "$out" && pwd)" # pnpm -C changes directory, so a relative path would land elsewhere
pnpm -C "$ROOT/fc-back" exec tsc --outDir "$out/dist" >"$out/build-back.log" 2>&1 \
  || { echo "backend build failed; see $out/build-back.log" >&2; tail -20 "$out/build-back.log" >&2; exit 1; }
NODE_ENV=production pnpm -C "$ROOT/fc-front" exec vite build --outDir "$out/webpage" --emptyOutDir >"$out/build-front.log" 2>&1 \
  || { echo "frontend build failed; see $out/build-front.log" >&2; tail -20 "$out/build-front.log" >&2; exit 1; }
cp "$ROOT/fc-back/package.json" "$out/package.json"
ln -sfn "$ROOT/fc-back/node_modules" "$out/node_modules"
echo "build: $out ($(git -C "$ROOT" rev-parse --short HEAD))"
