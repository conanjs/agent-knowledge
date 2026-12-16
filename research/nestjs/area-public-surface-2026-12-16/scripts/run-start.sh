#!/usr/bin/env bash
# P7: each source tree builds, passes its unit tests and starts as the API program against PostgreSQL.
# Needs the container of "bash scripts/lab.sh up". Usage (from the lab folder): bash scripts/lab.sh start
set -euo pipefail
. scripts/lib.sh
tsc() { "$BIN/tsc" "$@"; }
vitest() { "$BIN/vitest" "$@"; }
summary() { grep -E '^ *(✓|×|Test Files|Tests) ' | sed -E 's/ [0-9]+ms$//' | awk '!seen[$0]++'; }
header "P7: build, unit tests and one start of the API program per source tree. TypeScript $(tsc -v | cut -d' ' -f2), Vitest $(vitest --version | cut -d' ' -f1 | sed 's#vitest/##'), $(docker exec psurf-postgres psql -U postgres -d shop -tAc 'show server_version' | sed 's/^/PostgreSQL /')"
echo "# options B and C share the source tree shop/bc-files (they differ in their rule files only); one run each"
port=56610
for pair in "a-barrel:psurf_a:A" "bc-files:psurf_bc:B and C" "d-internal:psurf_d:D"; do
  dir=${pair%%:*}; rest=${pair#*:}; schema=${rest%%:*}; label=${rest#*:}
  h "option $label: shop/$dir"
  cd "$SHOP/$dir"; rm -rf dist
  run tsc -p tsconfig.build.json
  echo "files in dist/: $(find dist -type f | wc -l); of them index.js under dist/areas/: $(find dist/areas -name index.js | wc -l); files at the top of dist/: $(cd dist && ls *.js | tr '\n' ' ')"
  printf '$ vitest run\n'; set +e; vitest run --reporter=verbose 2>&1 | summary; echo "[exit ${PIPESTATUS[0]}]"; set -e
  export DB_HOST=127.0.0.1 DB_PORT=56600 DB_NAME=shop DB_USER=postgres DB_PASSWORD=lab-only-password DB_SCHEMA=$schema
  export HTTP_PORT=$port PAYMENTS_PROVIDER_URL=http://127.0.0.1:56619 PAYMENTS_API_KEY=sk_test_lab_only
  docker exec psurf-postgres psql -U postgres -d shop -qc "DROP SCHEMA IF EXISTS $schema CASCADE; CREATE SCHEMA $schema" >/dev/null 2>&1
  run node dist/migrate.js
  printf '$ node dist/main.js   (HTTP_PORT=%s DB_SCHEMA=%s), then two requests, then the process is stopped\n' "$port" "$schema"
  node dist/main.js > start.log 2>&1 &
  pid=$!
  for _ in $(seq 1 40); do curl -s -o /dev/null "http://127.0.0.1:$port/orders" && break; sleep 0.5; done
  grep -E 'Nest application successfully started|ERROR|Error' start.log | sed -E 's/^\[Nest\] [0-9]+ +- [^A-Z]*(LOG|ERROR)/[Nest] \1/' | head -3
  echo "Nest log lines 'dependencies initialized': $(grep -c 'dependencies initialized' start.log); routes mapped: $(grep -c 'Mapped {' start.log)"
  echo "GET /orders          -> $(curl -s -w ' [HTTP %{http_code}]' "http://127.0.0.1:$port/orders")"
  echo "GET /order-summaries -> $(curl -s -w ' [HTTP %{http_code}]' "http://127.0.0.1:$port/order-summaries")"
  kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true
  rm -f start.log
  docker exec psurf-postgres psql -U postgres -d shop -qc "DROP SCHEMA $schema CASCADE" >/dev/null 2>&1
  port=$((port + 1))
done
