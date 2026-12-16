#!/usr/bin/env bash
# Configuration (C1 to C9). Needs no container. Usage (from the lab folder): bash scripts/lab.sh config
set -euo pipefail
. scripts/lib.sh
cd "$SHOP"
"$LAB/node_modules/.bin/tsc" -p tsconfig.lab.json
node dist-lab/lab/config.js
h "C9: the same three wrong variables given to five libraries (alt/configlibs/compare.cjs)"
echo 'input: HTTP_PORT=eighty, DB_PASSWORD unset, PAYMENTS_TIMEOUT_MS=soon'
cd "$LAB/alt/configlibs" && node compare.cjs
