#!/usr/bin/env bash
# Tests and build (U1, E1, E2, B1 to B6). E1 and E2 need PostgreSQL. Usage (from the lab folder): bash scripts/lab.sh tests
set -euo pipefail
. scripts/lib.sh
TSC=$LAB/node_modules/.bin/tsc
tsc() { "$TSC" "$@"; }
nest() { "$BIN/nest" "$@"; }
vitest() { "$BIN/vitest" "$@"; }
# summary: the result lines of a Vitest run, without the timing lines
summary() { grep -E '^ *(✓|×|Test Files|Tests) ' | sed -E 's/ [0-9]+ms$//' | awk '!seen[$0]++'; }
schemas() { docker exec nsvc-postgres psql -U postgres -d shop -tAc "SELECT count(*) FROM pg_namespace WHERE nspname LIKE 't\\_%'"; }
header "Tests and build: Vitest $(vitest --version | cut -d' ' -f1 | sed 's#vitest/##'), TypeScript $(tsc -v | cut -d' ' -f2), Nest CLI $(nest --version)"
cd "$SHOP"

h "U1: unit tests, the *.spec.ts files beside the code (no database, no container)"
find src -name '*.spec.ts' | sort | sed 's/^/  /'
printf '$ vitest run\n'; set +e; vitest run --reporter=verbose 2>&1 | summary; echo "[exit ${PIPESTATUS[0]}]"; set -e

h "E1: end-to-end tests, two files run in parallel, each in a schema of its own"
find test -type f | sort | sed 's/^/  /'
printf '$ vitest run --config vitest.config.e2e.mts\n'; set +e; vitest run --config vitest.config.e2e.mts --reporter=verbose 2>&1 | summary; echo "[exit ${PIPESTATUS[0]}]"; set -e
echo "test schemas left in the database afterwards: $(schemas)"

h "E2: the same two files on one shared schema"
tsc -p tsconfig.lab.json
node dist-lab/lab/reset-schema.js t_shared
printf '$ TEST_SHARED_SCHEMA=t_shared vitest run --config vitest.config.e2e.mts\n'
set +e; TEST_SHARED_SCHEMA=t_shared vitest run --config vitest.config.e2e.mts --reporter=verbose 2>&1 | summary; echo "[exit ${PIPESTATUS[0]}]"; set -e
docker exec nsvc-postgres psql -U postgres -d shop -qc 'DROP SCHEMA t_shared CASCADE' >/dev/null 2>&1

h "B1: the build (tsconfig.build.json: rootDir src, outDir dist, spec files excluded)"
rm -rf dist
run tsc -p tsconfig.build.json
echo "files in dist/: $(find dist -type f | wc -l); of them *.spec.js: $(find dist -name '*.spec.js' | wc -l); entry files: $(cd dist && ls *.js | tr '\n' ' ')"
echo "first line of dist/main.js: $(head -1 dist/main.js)"
echo "package.json has a \"type\" field: $(grep -c '"type"' package.json)"

h "B2: the same build without the exclude"
cat > tsconfig.b2.json <<'JSON'
{ "extends": "./tsconfig.json", "compilerOptions": { "noEmit": false, "rootDir": "./src", "outDir": "./tmp/dist-b2" }, "include": ["src"] }
JSON
run tsc -p tsconfig.b2.json
echo "of the files in the output, *.spec.js: $(find tmp/dist-b2 -name '*.spec.js' | wc -l)"
echo "a compiled spec requires the test runner: $(grep -c 'require("vitest")' tmp/dist-b2/areas/inventory/stock-rules.spec.js) line(s) with require(\"vitest\"), a devDependency"

h "B3: the build with test/ in include (rootDir is then the project folder)"
cat > tsconfig.b3.json <<'JSON'
{ "extends": "./tsconfig.json", "compilerOptions": { "noEmit": false, "outDir": "./tmp/dist-b3" }, "include": ["src", "test"], "exclude": ["**/*.spec.ts", "**/*.e2e-spec.ts"] }
JSON
run tsc -p tsconfig.b3.json
echo "top of the output folder: $(ls tmp/dist-b3 | tr '\n' ' ')"
printf '$ node tmp/dist-b3/main.js\n'; set +e; node tmp/dist-b3/main.js 2>&1 | grep -E '^Error' ; echo "[exit ${PIPESTATUS[0]}]"; set -e
rm -f tsconfig.b2.json tsconfig.b3.json; rm -rf tmp/dist-b2 tmp/dist-b3

h "B4: nest build (Nest CLI, standard mode) on the same project"
find dist -type f | sort > tmp/tsc-files.txt
run nest build
find dist -type f | sort > tmp/nest-files.txt
echo "file list of dist/ after nest build equals the one after tsc: $(cmp -s tmp/tsc-files.txt tmp/nest-files.txt && echo yes || echo no) ($(wc -l < tmp/nest-files.txt) files)"
rm -f tmp/tsc-files.txt tmp/nest-files.txt

h "B5: a tsconfig paths alias against a package.json subpath import (alt/paths)"
cd "$LAB/alt/paths"; rm -rf dist
grep -E '"paths"|"imports"' tsconfig.json package.json | sed 's/^/  /'
echo '--- built with tsc'
run tsc -p tsconfig.json
echo "  dist/with-alias.js:   $(grep -o 'require(".*")' dist/with-alias.js)"
echo "  dist/with-subpath.js: $(grep -o 'require(".*")' dist/with-subpath.js)"
printf '$ node dist/with-alias.js\n'; set +e; node dist/with-alias.js 2>&1 | grep -E "^Error|alias:"; echo "[exit ${PIPESTATUS[0]}]"; set -e
run node dist/with-subpath.js
run node dist/with-relative.js
echo '--- built with nest build (the Nest CLI rewrites the alias while it compiles)'
run nest build
echo "  dist/with-alias.js:   $(grep -o 'require(".*")' dist/with-alias.js)"
run node dist/with-alias.js

h "B6: the lockfile"
cd "$LAB"
printf '$ pnpm install --frozen-lockfile --offline   (lab folder, lockfile and manifests agree)\n'; set +e; pnpm install --frozen-lockfile --offline 2>&1 | grep -E 'Lockfile is up to date|Already up to date|ERR_' ; echo "[exit ${PIPESTATUS[0]}]"; set -e
mkdir -p "$SHOP/tmp/lockfile"; cd "$SHOP/tmp/lockfile"; rm -rf node_modules pnpm-lock.yaml
echo '{ "name": "lockfile-probe", "private": true, "version": "0.0.0", "packageManager": "pnpm@12.21.0" }' > package.json
pnpm install --ignore-workspace --offline >/dev/null 2>&1
echo '{ "name": "lockfile-probe", "private": true, "version": "0.0.0", "packageManager": "pnpm@12.21.0", "dependencies": { "zod": "4.6.7" } }' > package.json
printf '$ pnpm install --frozen-lockfile --offline   (a dependency was added to package.json after the lockfile was written)\n'
set +e; pnpm install --ignore-workspace --frozen-lockfile --offline 2>&1 | grep -E 'ERR_|specifiers|dependency was added'; echo "[exit ${PIPESTATUS[0]}]"; set -e
cd "$SHOP"; rm -rf tmp/lockfile
