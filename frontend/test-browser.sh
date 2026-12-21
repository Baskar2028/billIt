#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
npm run build > /tmp/atexra-test-build.log 2>&1
tmp=$(mktemp -d)
export BILLING_DATABASE=sqlite BILLING_DB=$tmp/test.db BILLING_API_PORT=5012 TEST_DB_ONLY=yes TEST_URL=http://127.0.0.1:5192
../.venv/bin/python ../backend/test_fixture.py "$BILLING_DB"
../.venv/bin/python -m flask --app ../backend/app run --port "$BILLING_API_PORT" >"$tmp/api.log" 2>&1 &
api=$!
node node_modules/vite/bin/vite.js preview --port 5192 >"$tmp/web.log" 2>&1 &
web=$!
trap 'kill "$web" "$api" 2>/dev/null || true' EXIT
for i in {1..50};do
 if curl -s "$TEST_URL/api/state" | grep -q 'Sign in required';then break;fi
 sleep .2
done
kill -0 "$web" "$api"
node mobile-test.mjs &
mobile=$!
node smoke.mjs
wait "$mobile"
