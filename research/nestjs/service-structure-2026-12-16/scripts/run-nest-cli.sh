#!/usr/bin/env bash
# What the Nest CLI generates in standard mode and in monorepo mode.
# Online: `nest generate app` runs the package manager, which downloads from registry.npmjs.org.
# Usage (from the lab folder): bash scripts/lab.sh nest-cli
set -euo pipefail
. scripts/lib.sh
header "Nest CLI $($BIN/nest --version): nest new, nest generate app, nest generate library"
T=$SHOP/tmp; mkdir -p "$T"; cd "$T"; rm -rf std-esm std-cjs mono
NEST=$BIN/nest
quiet() { "$@" 2>&1 | grep -E '^(CREATE|UPDATE|DELETE|Not prompting|.*Added |.*Packages installed)' | sed 's/([0-9]* bytes)//'; }

h "N1: nest new (default: ESM, Vitest)"
echo '$ nest new std-esm --skip-install --skip-git -p pnpm --no-observe --skip-skills --no-interactive'
quiet $NEST new std-esm --skip-install --skip-git -p pnpm --no-observe --skip-skills --no-interactive
h "N2: nest new --type cjs (CommonJS, Jest)"
echo '$ nest new std-cjs --type cjs --skip-install --skip-git -p pnpm --no-observe --skip-skills --no-interactive'
quiet $NEST new std-cjs --type cjs --skip-install --skip-git -p pnpm --no-observe --skip-skills --no-interactive
for f in package.json tsconfig.json tsconfig.build.json nest-cli.json test/jest-e2e.json src/main.ts; do printf -- '--- std-cjs/%s\n' $f; cat std-cjs/$f; echo; done
echo '--- diff std-cjs/package.json std-esm/package.json'; diff std-cjs/package.json std-esm/package.json || true
for f in vitest.config.ts vitest.config.e2e.ts; do printf -- '--- std-esm/%s\n' $f; cat std-esm/$f; done
echo '--- "types" in std-esm/tsconfig.json'; grep -n '"types"' std-esm/tsconfig.json

h "N3: nest generate app worker (the project becomes a monorepo)"
cp -r std-cjs mono; cd mono
echo '$ nest generate app worker --no-interactive'
quiet $NEST generate app worker --no-interactive
h "N4: nest generate library inventory"
echo '$ nest generate library inventory --no-interactive'
quiet $NEST generate library inventory --no-interactive
echo '--- files'; tree . | grep -v -E 'README.md|AGENTS.md|pnpm-lock.yaml|\.prettierrc|\.gitattributes'
echo '--- nest-cli.json'; cat nest-cli.json; echo
echo '--- tsconfig.json: paths, files, references'; node -e 'const t=require("./tsconfig.json");console.log(JSON.stringify({paths:t.compilerOptions.paths,files:t.files,references:t.references},null,1))'
echo '--- libs/inventory/src/index.ts'; cat libs/inventory/src/index.ts
echo '--- libs/inventory/tsconfig.lib.json'; cat libs/inventory/tsconfig.lib.json
echo '--- apps/worker/src/main.ts'; cat apps/worker/src/main.ts
echo '--- package.json: scripts.start:prod and the dependencies the generator added'; grep -n -E 'start:prod|rspack|webpack|fork-ts' package.json
ls node_modules/.pnpm | grep -v -E '^(node_modules|lock.yaml)$' | sed -E 's/_.*//' | sort -u > "$LAB/out/nest-cli-mono-packages.txt"
echo "--- packages the install put under node_modules/.pnpm: $(wc -l < "$LAB/out/nest-cli-mono-packages.txt") (listed in out/nest-cli-mono-packages.txt)"
echo '--- build scripts pnpm did not run (node_modules/.modules.yaml, ignoredBuilds):'; sed -n '/^ignoredBuilds:/,/^[a-z]/p' node_modules/.modules.yaml | grep '^  ' || echo '  (none listed)'

h "N5: a file the library does not export, imported from an application by its path alias"
cat > libs/inventory/src/stock-secret.ts <<'TS'
// Not exported from libs/inventory/src/index.ts.
export const STOCK_SECRET = 'private to the inventory library';
TS
cat > apps/std-cjs/src/app.service.ts <<'TS'
import { Injectable } from '@nestjs/common';
import { STOCK_SECRET } from '@app/inventory/stock-secret';

@Injectable()
export class AppService {
  getHello(): string {
    return STOCK_SECRET;
  }
}
TS
nest() { "$NEST" "$@"; }
run nest build std-cjs
run nest build worker
( cd dist && find . -type f | sort | sed 's#^\./#  dist/#' )
echo "--- lines of dist/apps/std-cjs/main.js that contain the library's private constant:"
grep -c 'private to the inventory library' dist/apps/std-cjs/main.js || true
