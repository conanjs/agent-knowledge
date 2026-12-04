#!/usr/bin/env bash
# T-131 lab: JSONB operators against no index, GIN jsonb_ops, GIN jsonb_path_ops and expression indexes.
# Run from this folder (Git Bash on Windows: pwd -W gives the Windows path for the bind mount).
set -euo pipefail
export MSYS_NO_PATHCONV=1
docker run -d --name c1-t131-pg -e POSTGRES_PASSWORD=lab -v "$(pwd -W 2>/dev/null || pwd):/lab:ro" postgres:18 \
  -c shared_buffers=512MB -c maintenance_work_mem=512MB
sleep 5
# smoke: 10 000 documents (the output of this step was saved as out-smoke-10k.txt)
docker exec c1-t131-pg psql -U postgres -X -v n=10000 -f /lab/setup.sql > /dev/null
docker exec c1-t131-pg psql -U postgres -X -f /lab/indexes.sql > out-smoke-10k.txt 2>&1
# full run: 1 000 000 documents
docker exec c1-t131-pg psql -U postgres -X -v n=1000000 -f /lab/setup.sql > out-setup.txt 2>&1
docker exec c1-t131-pg psql -U postgres -X -f /lab/indexes.sql > out-indexes.txt 2>&1
docker exec c1-t131-pg psql -U postgres -X -f /lab/subscripting.sql > out-subscripting.txt 2>&1
docker exec c1-t131-pg psql -U postgres -X -f /lab/q7-forced.sql > out-q7-forced.txt 2>&1
docker rm -f -v c1-t131-pg
