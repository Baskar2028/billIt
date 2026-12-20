#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
frontend=http://127.0.0.1:5173
backend=http://127.0.0.1:5000
children=()
stop_started_services() {
  for pid in "${children[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
}
trap stop_started_services EXIT

# Probe without a session. The expected 401 identifies the protected API.
api_running() {
  curl -s --max-time 2 "$1/api/state" | grep -q '"Sign in required"'
}
frontend_running() {
  curl -fs --max-time 2 "$frontend/" | grep -q 'ATEXRA • Billing'
}

if api_running "$backend"; then
  if [[ -n ${BILLING_DB:-} ]]; then
    echo "Stop the existing backend before selecting another database." >&2
    exit 1
  fi
  echo "Reusing Flask at $backend"
else
  .venv/bin/python backend/app.py &
  children+=("$!")
fi
if frontend_running; then
  echo "Reusing Vite at $frontend"
else
  (cd frontend && exec node node_modules/vite/bin/vite.js --port 5173) &
  children+=("$!")
fi

for attempt in {1..50}; do
  if frontend_running && api_running "$frontend"; then
    echo "Billing is ready at $frontend/"
    if (( ${#children[@]} )); then
      wait -n "${children[@]}"
    fi
    exit 0
  fi
  sleep 0.2
done
echo "Could not reach the billing API through Vite. Check ports 5000 and 5173." >&2
exit 1
