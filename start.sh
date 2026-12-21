#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
frontend=http://127.0.0.1:5173
backend=http://127.0.0.1:5000
export BILLING_API_PORT=5000
if [[ ! -x .venv/bin/python ]]; then
  python3 -m venv .venv
fi
if ! .venv/bin/python -c 'import flask_sqlalchemy, libsql, dotenv' 2>/dev/null; then
  .venv/bin/python -m pip install -r backend/requirements.txt
fi
if [[ ! -f frontend/node_modules/vite/bin/vite.js ]]; then
  (cd frontend && npm ci)
fi

mode=$(.venv/bin/python -c 'import os; from dotenv import load_dotenv; load_dotenv(".env",interpolate=False); print(os.getenv("BILLING_DATABASE","turso").lower())')
case "$mode" in
  turso|sqlite) export BILLING_DATABASE="$mode" ;;
  *) echo "BILLING_DATABASE must be turso or sqlite" >&2; exit 1 ;;
esac

children=()
stop_started_services() {
  for pid in "${children[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
}
trap stop_started_services EXIT

# Probe without a session. The expected 401 identifies the protected API.
api_running() {
  curl --noproxy "*" -s --max-time 2 "$1/api/state" | grep -q '"Sign in required"'
}
frontend_running() {
  curl --noproxy "*" -fs --max-time 2 "$frontend/" | grep -q 'ATEXRA • Billing'
}

if api_running "$backend"; then
  if [[ -n ${BILLING_DB:-} && "$mode" == sqlite ]]; then
    echo "Stop the existing backend before selecting another database." >&2
    exit 1
  fi
  if ! curl --noproxy "*" -fs --max-time 18 "$backend/api/health" | grep -q "$mode"; then
    echo "Port 5000 is serving an older or unhealthy backend. Stop it before relaunching." >&2
    exit 1
  fi
  echo "Reusing Flask at $backend"
else
  .venv/bin/python backend/app.py &
  api_pid=$!
  children+=("$api_pid")
  # Do not expose the UI until Flask has started accepting requests.
  for attempt in {1..50}; do
    if api_running "$backend"; then break; fi
    if ! kill -0 "$api_pid" 2>/dev/null; then
      echo "Flask failed to start. Check the database and port 5000." >&2
      exit 1
    fi
    sleep 0.2
  done
  if ! api_running "$backend"; then
    echo "Flask did not become ready on port 5000." >&2
    exit 1
  fi
fi
if frontend_running; then
  echo "Reusing Vite at $frontend"
else
  (cd frontend && exec node node_modules/vite/bin/vite.js --port 5173) &
  children+=("$!")
fi

for attempt in {1..50}; do
  for pid in "${children[@]}"; do
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "A service stopped during startup. See its error above." >&2
      exit 1
    fi
  done
  if frontend_running && api_running "$frontend"; then
    if ! curl --noproxy "*" -fs --max-time 18 "$frontend/api/health" | grep -q "$mode"; then
      echo "The $mode database health check failed. Check /api/health and backend settings." >&2
      exit 1
    fi
    echo "Billing is ready at $frontend/ ($mode)"
    if (( ${#children[@]} )); then
      wait -n "${children[@]}"
    fi
    exit 0
  fi
  sleep 0.2
done
echo "Could not reach the billing API through Vite. Check ports 5000 and 5173." >&2
exit 1
