#!/usr/bin/env bash
# Runs the Maestro flows (apps/mobile/.maestro) on the booted simulator or emulator against
# the recorded fixtures, in three passes:
#   1. every flow in config.yaml (not pending/demo/dark), API with a key (CONGRESS_API_KEY=fixtures);
#   2. dark-mode.yaml with the device in dark appearance (then back to light);
#   3. demo-key.yaml after restarting the API with no key (CONGRESS_API_KEY=DEMO_KEY).
# It starts the fixture server and the web app (`next start`, so `npm run build` first) and
# stops them on exit. The app must already be installed, built with EXPO_PUBLIC_API_ORIGIN
# pointing at this API: http://10.0.2.2:$PORT (Android emulator) or http://localhost:$PORT
# (iOS Simulator).
#
#   npm run mobile:e2e                                 (from the repo root)
#   PLATFORM=ios PORT=3000 FIXTURES_PORT=4010 OUT=apps/mobile/.maestro-output apps/mobile/scripts/e2e.sh
#
# PLATFORM: ios or android (default: android if adb sees a device, else ios).
# DEVICE: the simulator UDID / emulator serial (default: the booted one).
# MAESTRO: the maestro binary (default: maestro on PATH, else ~/.maestro/bin/maestro).
# OUT: where reports, screenshots, Maestro debug output and server logs go.
# ONLY: flow files to run in pass 1 instead of the whole folder (space-separated, for local use).
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
FLOWS="$ROOT/apps/mobile/.maestro"
PORT="${PORT:-3000}"
FIXTURES_PORT="${FIXTURES_PORT:-4010}"
OUT="${OUT:-$ROOT/apps/mobile/.maestro-output}"
MAESTRO="${MAESTRO:-$(command -v maestro || echo "$HOME/.maestro/bin/maestro")}"
if [ -z "${PLATFORM:-}" ]; then
  if command -v adb >/dev/null && adb get-state >/dev/null 2>&1; then PLATFORM=android; else PLATFORM=ios; fi
fi
mkdir -p "$OUT"
if [ ! -f "$ROOT/apps/web/.next/BUILD_ID" ]; then
  echo "No web build: run \`npx turbo run build --filter=@congress/web\` (or npm run build) first." >&2
  exit 1
fi
if curl -s -o /dev/null "http://localhost:$PORT/"; then
  echo "Port $PORT is in use (npm run dev?): stop it or set PORT (and build the app for that port)." >&2
  exit 1
fi

pids=()
cleanup() {
  for p in "${pids[@]}"; do kill "$p" 2>/dev/null; done
  wait 2>/dev/null
  appearance light
}
trap cleanup EXIT

appearance() {
  if [ "$PLATFORM" = ios ]; then
    xcrun simctl ui "${DEVICE:-booted}" appearance "$1" >/dev/null 2>&1
  else
    adb ${DEVICE:+-s "$DEVICE"} shell cmd uimode night "$([ "$1" = dark ] && echo yes || echo no)" >/dev/null 2>&1
  fi
}

wait_for() {
  for _ in $(seq 1 90); do
    curl -sf "$1" >/dev/null && return 0
    sleep 1
  done
  echo "Timed out waiting for $1" >&2
  return 1
}

API_PID=
start_api() { # $1: the key, $2: log name
  (cd "$ROOT/apps/web" && CONGRESS_API_KEY="$1" API_RATE_LIMIT=0 API_UPSTREAM_LIMIT=0 API_UPSTREAM_LIMIT_TOTAL=0 \
    CONGRESS_API_BASE="http://localhost:$FIXTURES_PORT/v3" SENATE_BASE="http://localhost:$FIXTURES_PORT" PORT="$PORT" \
    exec "$ROOT/node_modules/.bin/next" start) >"$OUT/$2.log" 2>&1 &
  API_PID=$!
  pids+=("$API_PID")
  wait_for "http://localhost:$PORT/api/config"
}
stop_api() {
  kill "$API_PID" 2>/dev/null
  wait "$API_PID" 2>/dev/null
  # Wait for the port to close (the Go handlers run in a child process).
  for _ in $(seq 1 30); do curl -s -o /dev/null "http://localhost:$PORT/api/config" || return 0; sleep 1; done
}

run_flows() { # $1: pass name, rest: flow files
  local name="$1"
  shift
  "$MAESTRO" ${DEVICE:+--device "$DEVICE"} test --platform "$PLATFORM" --format junit --output "$OUT/$name.xml" \
    --test-output-dir "$OUT/$name" --debug-output "$OUT/$name/debug" --flatten-debug-output "$@"
}

(cd "$ROOT" && FIXTURES_PORT="$FIXTURES_PORT" exec node fixtures/server/server.mjs) >"$OUT/fixtures.log" 2>&1 &
pids+=($!)
wait_for "http://localhost:$FIXTURES_PORT/v3/congress?limit=250&offset=0" || exit 1
start_api fixtures api || exit 1
echo "API on fixtures: http://localhost:$PORT ($PLATFORM)"

# The device log, for failures.
if [ "$PLATFORM" = android ]; then
  adb ${DEVICE:+-s "$DEVICE"} logcat -c
  adb ${DEVICE:+-s "$DEVICE"} logcat >"$OUT/logcat.txt" 2>&1 &
else
  xcrun simctl spawn "${DEVICE:-booted}" log stream --style compact --predicate 'process == "Congress"' >"$OUT/device.log" 2>&1 &
fi
pids+=($!)

status=0
appearance light
# shellcheck disable=SC2086
run_flows flows ${ONLY:-$FLOWS} || status=1

appearance dark
run_flows dark "$FLOWS/dark-mode.yaml" || status=1
appearance light

stop_api
start_api DEMO_KEY api-demo || exit 1
run_flows demo "$FLOWS/demo-key.yaml" || status=1

if grep -q '^miss ' "$OUT/fixtures.log"; then
  echo "Requests with no fixture (add them to fixtures/paths.txt: npm run fixtures:record -- --misses $OUT/fixtures.log):"
  grep '^miss ' "$OUT/fixtures.log" | sort -u
fi
exit $status
