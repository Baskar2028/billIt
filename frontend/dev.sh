#!/usr/bin/env bash
set -euo pipefail

# Respect explicit Vite CLI overrides. For the default dev server, reuse this app.
if (( $# == 0 )) && curl --noproxy '*' -fs --max-time 2 http://127.0.0.1:5173/ | grep -q 'ATEXRA • Billing'; then
  echo 'Billing frontend is already running at http://127.0.0.1:5173/'
  exit 0
fi
exec vite "$@"
