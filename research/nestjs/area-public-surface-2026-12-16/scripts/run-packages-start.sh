#!/usr/bin/env bash
# Option E, P7 and the NestJS questions: build, unit tests, one start of the API against PostgreSQL, how many copies
# of the framework packages are installed, a second copy of typeorm made by hand, nest build and nest start.
# Needs the container of "bash scripts/lab.sh e-up". Usage (from the lab folder): bash scripts/lab.sh e-start
set -euo pipefail
. scripts/lib.sh
E=$SHOP/e-packages
BIN=$E/node_modules/.bin
[ -d "$SHOP/node_modules" ] && { echo "shop/node_modules exists; remove it first (see README)." >&2; exit 2; }
cd "$E"
tsc() { "$BIN/tsc" "$@"; }
vitest() { "$BIN/vitest" "$@"; }
PG=pkge-postgres
summary() { grep -E '^ *(✓|×|Test Files|Tests) ' | sed -E 's/ [0-9]+ms$//' | awk '!seen[$0]++'; }
header "Option E, P7: build, unit tests and one start of the API program (shop/e-packages). TypeScript $(tsc -v | cut -d' ' -f2), Vitest $(vitest --version | cut -d' ' -f1 | sed 's#vitest/##'), $(docker exec $PG psql -U postgres -d shop -tAc 'show server_version' | sed 's/^/PostgreSQL /')"
echo "# one run each"
export DB_HOST=127.0.0.1 DB_PORT=56650 DB_NAME=shop DB_USER=postgres DB_PASSWORD=lab-only-password
export PAYMENTS_PROVIDER_URL=http://127.0.0.1:56669 PAYMENTS_API_KEY=sk_test_lab_only
schema() { export DB_SCHEMA=$1; docker exec $PG psql -U postgres -d shop -qc "DROP SCHEMA IF EXISTS $1 CASCADE; CREATE SCHEMA $1" >/dev/null 2>&1; }
drop() { docker exec $PG psql -U postgres -d shop -qc "DROP SCHEMA IF EXISTS $1 CASCADE" >/dev/null 2>&1; }
# stop_port <port>: stops the process that listens on the port (a child of a CLI is not reached by kill on Windows)
stop_port() { local pid; pid=$(netstat -ano | grep "127.0.0.1:$1 .*LISTENING" | awk '{print $NF}' | head -1 || true); [ -n "$pid" ] && taskkill //F //PID "$pid" >/dev/null 2>&1 || true; }
# start_api <port> <command...>: starts the program, waits for it, prints what it logged and the two requests, stops it
start_api() {
  local port=$1; shift
  export HTTP_PORT=$port
  "$@" > "$E/start.log" 2>&1 &
  local pid=$! ok=no
  for _ in $(seq 1 60); do curl -s -o /dev/null "http://127.0.0.1:$port/orders" && { ok=yes; break; }; kill -0 "$pid" 2>/dev/null || break; sleep 0.5; done
  grep -E 'Nest application successfully started|ERROR|Error|error TS' "$E/start.log" | sed -E 's/^\[Nest\] [0-9]+ +- [^A-Z]*(LOG|ERROR)/[Nest] \1/' | cut -c1-400 | head -4
  echo "Nest log lines 'dependencies initialized': $(grep -c 'dependencies initialized' "$E/start.log"); routes mapped: $(grep -c 'Mapped {' "$E/start.log")"
  if [ "$ok" = yes ]; then
    echo "GET /orders          -> $(curl -s -w ' [HTTP %{http_code}]' "http://127.0.0.1:$port/orders")"
    echo "GET /order-summaries -> $(curl -s -w ' [HTTP %{http_code}]' "http://127.0.0.1:$port/order-summaries")"
  else
    echo "the program did not answer on port $port"
  fi
  stop_port "$port"; kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true
  rm -f "$E/start.log"
}
# copies: how many different folders each package name resolves to, asked from every workspace package
copies() {
  node -e "
const fs=require('fs'),path=require('path');
const names=['@nestjs/common','@nestjs/core','@nestjs/typeorm','typeorm','reflect-metadata','rxjs'];
for(const n of names){const seen=new Map();
  for(const p of fs.readdirSync('packages')){try{const real=fs.realpathSync(path.join('packages',p,'node_modules',n));const key=real.includes('.pnpm')?'node_modules/.pnpm/'+path.basename(path.resolve(real,n.startsWith('@')?'../../..':'../..')):'packages/'+p+'/node_modules/'+n+' (a folder of its own, not a link)';seen.set(key,[...(seen.get(key)||[]),p])}catch{}}
  console.log(n+': '+seen.size+' folder(s)'+[...seen].map(([k,v])=>'\n    '+k.replace(/_[0-9a-f]{32}$/,'_<hash>')+'  <- '+v.join(', ')).join(''))}"
}

h "the build: tsc -b from the workspace root, after every dist/ folder was removed"
find packages -name dist -prune -exec rm -rf {} +
run tsc -b
for pkg in $(ls packages); do printf '%s ' "$pkg: $(find "packages/$pkg/dist" -name '*.js' | wc -l) .js, $(find "packages/$pkg/dist" -name '*.d.ts' | wc -l) .d.ts;"; done; echo
echo "files in the seven dist/ folders: $(find packages -path '*/dist/*' -type f | wc -l); compiled specs among them: $(find packages -path '*/dist/*' -name '*.spec.js' | wc -l); entry files of the app package: $(cd packages/app/dist && ls *.js | tr '\n' ' ')"

h "the unit tests: vitest run from the workspace root (packages/*/src/**/*.spec.ts)"
printf '$ vitest run\n'; set +e; vitest run --reporter=verbose 2>&1 | summary; echo "[exit ${PIPESTATUS[0]}]"; set -e

h "one copy of each framework package"
copies

h "the start: migrate, then the API program, then two requests"
schema pkge_e
run node packages/app/dist/migrate.js
printf '$ node packages/app/dist/main.js   (HTTP_PORT=56660 DB_SCHEMA=pkge_e), then two requests, then the process is stopped\n'
start_api 56660 node packages/app/dist/main.js
drop pkge_e

h "pnpm-workspace.yaml gets dedupePeerDependents: false, then pnpm install --offline: still one copy"
cp pnpm-workspace.yaml pnpm-workspace.yaml.saved; cp pnpm-lock.yaml pnpm-lock.yaml.saved
printf 'dedupePeerDependents: false\n' >> pnpm-workspace.yaml
printf '$ pnpm install --offline\n'; set +e; pnpm install --offline 2>&1 | grep -E 'ERR_|WARN|Done|Packages:' | sed -E 's/ in [0-9.]+m?s / in <time> /'; echo "[exit ${PIPESTATUS[0]}]"; set -e
copies | grep -E '^[^ ]'
mv pnpm-workspace.yaml.saved pnpm-workspace.yaml; mv pnpm-lock.yaml.saved pnpm-lock.yaml
printf '$ pnpm install --frozen-lockfile --offline   (the committed files again)\n'; set +e; pnpm install --frozen-lockfile --offline 2>&1 | grep -E 'ERR_|Done' | sed -E 's/ in [0-9.]+m?s / in <time> /'; echo "[exit ${PIPESTATUS[0]}]"; set -e

h "a second copy of typeorm, made by hand: the link packages/inventory/node_modules/typeorm is replaced by a copy of the folder it points to"
echo "# pnpm did not install a second copy in this lab, so this one is made by hand. The copy finds typeorm's own dependencies through NODE_PATH."
real=$(cd packages/inventory/node_modules/typeorm && pwd -P)
cmd //c "rmdir packages\\inventory\\node_modules\\typeorm"
cp -r "$real" packages/inventory/node_modules/typeorm
copies | grep -A2 '^typeorm:'
schema pkge_dup
run node packages/app/dist/migrate.js
printf '$ NODE_PATH=node_modules/.pnpm/node_modules node packages/app/dist/main.js   (HTTP_PORT=56661 DB_SCHEMA=pkge_dup)\n'
NODE_PATH="$(pwd -W)/node_modules/.pnpm/node_modules" start_api 56661 node packages/app/dist/main.js
drop pkge_dup
rm -rf packages/inventory/node_modules/typeorm
printf '$ pnpm install --frozen-lockfile --offline   (the link again)\n'; set +e; pnpm install --frozen-lockfile --offline 2>&1 | grep -E 'ERR_|Done' | sed -E 's/ in [0-9.]+m?s / in <time> /'; echo "[exit ${PIPESTATUS[0]}]"; set -e
copies | grep -E '^typeorm:'

h "nest build and nest start in the app package (Nest CLI $(cd packages/app && node_modules/.bin/nest --version), no nest-cli.json)"
find packages -name dist -prune -exec rm -rf {} +
echo '--- nest build with no package built yet'
(cd packages/app && set +e; printf '$ nest build -p tsconfig.json\n'; node_modules/.bin/nest build -p tsconfig.json 2>&1 | grep -vE '^\s*$' | head -4; echo "[exit ${PIPESTATUS[0]}]"; echo "files in packages/app/dist: $(find dist -type f 2>/dev/null | wc -l); in the other six dist/ folders: $(find ../kernel ../platform ../orders ../inventory ../payments ../queries -path '*/dist/*' -type f 2>/dev/null | wc -l)")
echo '--- nest build after tsc -b built the six other packages'
find packages -name dist -prune -exec rm -rf {} +
tsc -b packages/kernel packages/platform packages/orders packages/inventory packages/payments packages/queries
(cd packages/app && set +e; printf '$ nest build -p tsconfig.json\n'; node_modules/.bin/nest build -p tsconfig.json 2>&1 | grep -vE '^\s*$' | head -4; echo "[exit ${PIPESTATUS[0]}]"; echo "files in packages/app/dist: $(find dist -type f 2>/dev/null | wc -l)")
echo '--- nest start in the app package (it builds the app package, then runs dist/main.js)'
schema pkge_nest
node packages/app/dist/migrate.js
printf '$ nest start -p tsconfig.json   (HTTP_PORT=56662 DB_SCHEMA=pkge_nest)\n'
(cd packages/app && start_api 56662 node_modules/.bin/nest start -p tsconfig.json)
drop pkge_nest
find packages -name dist -prune -exec rm -rf {} +
