#!/usr/bin/env bash
# Needs PostgreSQL and Redis (bash scripts/lab.sh up). Usage (from the lab folder): bash scripts/lab.sh messaging
set -euo pipefail
. scripts/lib.sh
cd "$SHOP"
"$LAB/node_modules/.bin/tsc" -p tsconfig.lab.json
node dist-lab/lab/messaging.js
