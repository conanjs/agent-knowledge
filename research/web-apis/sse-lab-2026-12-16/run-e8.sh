#!/usr/bin/env bash
# E8: runs resumable-server.mjs in node:24.22.1-alpine (Linux, so SIGTERM is real) and records every check
# that knowledge/web-apis/server-sent-events/serve-a-resumable-sse-stream.md quotes. Usage: bash run-e8.sh
set -u
cd "$(dirname "$0")"
OUT=out/e8-resumable-server.txt
VOL="$(pwd -W 2>/dev/null || pwd)"
run() { # $1 = name, $2.. = extra docker args
  local name=$1; shift
  MSYS_NO_PATHCONV=1 docker run -d --name "$name" "$@" -p 8794:8793 -v "$VOL:/lab:ro" -w /lab node:24.22.1-alpine node resumable-server.mjs >/dev/null
  until curl -s -o /dev/null --max-time 1 http://localhost:8794/nope; do sleep 1; done
}
{
  echo "# E8 resumable-server.mjs in node:24.22.1-alpine (Docker $(docker version --format '{{.Server.Version}}')), $(date -u +%F), curl $(curl --version | head -1 | cut -d' ' -f2)"
  run e8a -e HEARTBEAT_MS=1000
  sleep 6
  echo "### 1. first connection, 2.5 s: headers, retry and a comment at once, then live events (HEARTBEAT_MS=1000 so the comment shows)"
  curl -sN --max-time 2.5 -D - http://localhost:8794/events | tr -d '\r'
  echo "### 2. reconnect with Last-Event-ID: 3, 1.5 s: replay after id 3, then live"
  curl -sN --max-time 1.5 -H "Last-Event-ID: 3" http://localhost:8794/events
  echo "### 3. first request with ?last_event_id=2 (the query cursor)"
  curl -sN --max-time 0.5 "http://localhost:8794/events?last_event_id=2" | grep '^id:' | head -3
  docker rm -f e8a >/dev/null
  run e8b -e HISTORY_MAX=3
  sleep 12
  echo "### 4. HISTORY_MAX=3, about 12 s of events published, Last-Event-ID: 1 is older than the history"
  curl -sN --max-time 1.2 -H "Last-Event-ID: 1" http://localhost:8794/events
  echo "### 5. drain: 4 streams open, then docker kill --signal=SIGTERM; seconds from the signal to each stream's end"
  for i in 1 2 3 4; do ( curl -sN http://localhost:8794/events >/dev/null; date +%s.%N > out/.end$i ) & done
  sleep 2; K=$(date +%s.%N); docker kill --signal=SIGTERM e8b >/dev/null; sleep 1
  NEW=$(curl -s -o /dev/null --max-time 2 -w "http %{http_code}, curl exit %{exitcode}" http://localhost:8794/events)
  sleep 11
  for i in 1 2 3 4; do awk -v e="$(cat out/.end$i)" -v k="$K" -v i=$i 'BEGIN{printf "stream %d ended %.2f s after SIGTERM\n", i, e-k}'; done
  echo "### 6. a new connection 1 s after SIGTERM: $NEW"
  docker inspect e8b --format 'container exit code {{.State.ExitCode}}'
  rm -f out/.end*; docker rm e8b >/dev/null
} > "$OUT" 2>&1
cat "$OUT"
