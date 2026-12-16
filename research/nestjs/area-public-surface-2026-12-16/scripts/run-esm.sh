#!/usr/bin/env bash
# The folder import a barrel is written for, in an ES module project (shop/esm-probe). Usage (from the lab folder): bash scripts/lab.sh esm
set -euo pipefail
. scripts/lib.sh
tsc() { "$BIN/tsc" "$@"; }
header "A folder import in an ES module project ('type': 'module', module nodenext). TypeScript $(tsc -v | cut -d' ' -f2); one run"
cd "$SHOP/esm-probe"; rm -rf dist
for f in main-folder.ts main-index.ts main-file.ts; do echo "--- $f: $(grep "^import" "$f")"; done
run tsc -p tsconfig.json
echo "files emitted in spite of the error: $(find dist -name '*.js' | wc -l)"
printf '$ node dist/main-folder.js\n'; set +e; node dist/main-folder.js 2>&1 | grep -E "^Error|code:|folder import" ; echo "[exit ${PIPESTATUS[0]}]"; set -e
run node dist/main-index.js
run node dist/main-file.js
rm -rf dist
