#!/usr/bin/env bash
set -eu

api_pid=
web_pid=
shutdown() {
  trap - EXIT TERM INT
  for process in "$web_pid" "$api_pid"; do
    if [[ -n "$process" ]]; then
      kill -TERM "$process" 2>/dev/null || true
    fi
  done
  wait || true
}
trap shutdown EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

python -m uvicorn bachatcopilot.api:app --app-dir backend --host 127.0.0.1 --port 8000 &
api_pid=$!
node frontend/node_modules/next/dist/bin/next start frontend --hostname 0.0.0.0 --port "${PORT:-10000}" &
web_pid=$!
wait -n "$api_pid" "$web_pid"
