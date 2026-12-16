#!/usr/bin/env bash
# P1: the service builds, passes its unit tests and starts as the API program against PostgreSQL.
# P4: the unit tests of the two inner rings, with the imports of their spec files.
# Needs the container of "bash scripts/lab.sh up". Usage (from the lab folder): bash scripts/lab.sh start
set -euo pipefail
. scripts/lib.sh
summary() { grep -E '^ *(✓|×|Test Files|Tests) ' | sed -E 's/ [0-9]+ms$//' | awk '!seen[$0]++'; }
psql() { docker exec clean-postgres psql -U postgres -d shop "$@"; }
header "P1 and P4: build, unit tests and one start of the API program. TypeScript $(tsc -v | cut -d' ' -f2), Vitest $(vitest --version | cut -d' ' -f1 | sed 's#vitest/##'), NestJS $(version_of @nestjs/core), TypeORM $(version_of typeorm), pg $(version_of pg), $(psql -tAc 'show server_version' | sed 's/^/PostgreSQL /')"
echo "# one run"
cd "$SHOP"; rm -rf dist

h "P1.1: build"
run tsc -p tsconfig.build.json
echo "files in dist/: $(find dist -type f | wc -l); files at the top of dist/: $(cd dist && ls *.js | tr '\n' ' ')"
echo "the compiled use case dist/areas/orders/application/place-order.js, its require() calls: $(grep -o 'require("[^"]*")' dist/areas/orders/application/place-order.js | tr '\n' ' ')"
echo "files with a decorator or metadata call (__decorate, __metadata) under dist/areas/orders/domain and application: $(grep -rlE '__decorate|__metadata' dist/areas/orders/domain dist/areas/orders/application | wc -l); under dist/areas/orders/adapters: $(grep -rlE '__decorate|__metadata' dist/areas/orders/adapters | wc -l)"

h "P1.2: every unit test (vitest run)"
printf '$ vitest run\n'; set +e; vitest run --reporter=verbose 2>&1 | summary; echo "[exit ${PIPESTATUS[0]}]"; set -e

h "P4: the unit tests of the inner rings import no framework"
for f in src/areas/orders/domain/order.spec.ts src/areas/orders/application/place-order.spec.ts; do
  echo "imports of $f:"; grep -E '^import ' "$f" | sed 's/^/    /'
done
printf '$ vitest run src/areas/orders/domain src/areas/orders/application\n'; set +e; vitest run src/areas/orders/domain src/areas/orders/application --reporter=verbose 2>&1 | summary; echo "[exit ${PIPESTATUS[0]}]"; set -e
echo "lines with createTestingModule, @nestjs, typeorm or reflect-metadata, per spec file: $(grep -cE 'createTestingModule|@nestjs|typeorm|reflect-metadata' src/areas/orders/domain/order.spec.ts src/areas/orders/application/place-order.spec.ts | tr '\n' ' ')"

h "P1.3: one start of the API program on PostgreSQL"
schema=clean_shop; port=56710; provider=56719
export DB_HOST=127.0.0.1 DB_PORT=56700 DB_NAME=shop DB_USER=postgres DB_PASSWORD=lab-only-password DB_SCHEMA=$schema
export HTTP_PORT=$port PAYMENTS_PROVIDER_URL=http://127.0.0.1:$provider PAYMENTS_API_KEY=sk_test_lab_only
psql -qc "DROP SCHEMA IF EXISTS $schema CASCADE; CREATE SCHEMA $schema" >/dev/null 2>&1
run node dist/migrate.js
psql -qc "INSERT INTO $schema.stock (sku, name, on_hand, unit_price_cents) VALUES ('pen', 'Pen', 10, 150), ('ink', 'Ink', 4, 700)"
echo "seeded: pen 10 on hand at 150 cents, ink 4 on hand at 700 cents; the stand-in payment provider (scripts/fake-provider.cjs) declines amounts over 1000"
node "$LAB/scripts/fake-provider.cjs" $provider 1000 &
fake=$!
printf '$ node dist/main.js   (HTTP_PORT=%s DB_SCHEMA=%s), then the requests below, then the process is stopped\n' "$port" "$schema"
node dist/main.js > start.log 2>&1 &
pid=$!
for _ in $(seq 1 40); do curl -s -o /dev/null "http://127.0.0.1:$port/orders" && break; sleep 0.5; done
grep -E 'Nest application successfully started|ERROR|Error' start.log | sed -E 's/^\[Nest\] [0-9]+ +- [^A-Z]*(LOG|ERROR)/[Nest] \1/' | head -3
echo "Nest log lines 'dependencies initialized': $(grep -c 'dependencies initialized' start.log); routes mapped: $(grep -c 'Mapped {' start.log)"
state() { echo "    state: orders=$(psql -tAc "select count(*) from $schema.orders") pen_on_hand=$(psql -tAc "select on_hand from $schema.stock where sku='pen'") outbox=$(psql -tAc "select count(*) from $schema.outbox")"; }
get() { echo "GET $1 -> $(curl -s -w ' [HTTP %{http_code}]' "http://127.0.0.1:$port$1")"; }
post() { echo "POST /orders $1 -> $(curl -s -w ' [HTTP %{http_code}]' -H 'content-type: application/json' -d "$1" "http://127.0.0.1:$port/orders")"; state; }
echo "--- the two requests of the earlier lab (research/nestjs/area-public-surface-2026-12-16, P7)"
get /orders
get /order-summaries
echo "--- the use case through HTTP"
state
post '{"sku":"pen","qty":2}'
post '{"sku":"pen","qty":7}'
post '{"sku":"pen","qty":101}'
get /orders
get /order-summaries
echo "the stored row (id, sku, qty, total_cents, payment_token): $(psql -tAc "select id, sku, qty, total_cents, payment_token from $schema.orders")"
echo "the outbox row (type, data): $(psql -tAc "select type, data from $schema.outbox")"
kill "$pid" "$fake" 2>/dev/null || true; wait "$pid" "$fake" 2>/dev/null || true
rm -f start.log; rm -rf dist
psql -qc "DROP SCHEMA $schema CASCADE" >/dev/null 2>&1
