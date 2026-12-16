#!/usr/bin/env bash
# The six rules inside the final layout (R4.1 to R6) and the compile-time checks (T1 to T3).
# Needs PostgreSQL. Usage (from the lab folder): bash scripts/lab.sh rules
set -euo pipefail
. scripts/lib.sh
TSC=$LAB/node_modules/.bin/tsc
tsc() { "$TSC" "$@"; }
cd "$SHOP"
tsc -p tsconfig.lab.json
node dist-lab/lab/rules.js
node dist-lab/lab/global-pipe.js

# check <variant file>: compiles shop/ with the variant placed in lab/
check() {
  local f=$1
  grep -E '^//' "$LAB/scripts/variants/$f" | head -1
  cp "$LAB/scripts/variants/$f" lab/
  printf '$ tsc -p tsconfig.json\n'; set +e; tsc -p tsconfig.json 2>&1 | grep -E '^(lab|src)/.*error' ; echo "[exit ${PIPESTATUS[0]}]"; set -e
  rm -f "lab/${f:?}"
}
h "T1: the branded Tx type (rule 5 at compile time)"; check t1-tx-brand.ts
h "T2: bindPort() checks the adapter against the port (rule 2 at compile time)"; check t2-bind-port.ts
h "T3: reaching what an area keeps private"; check t3-private.ts
