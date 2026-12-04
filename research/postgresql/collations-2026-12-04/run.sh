#!/usr/bin/env bash
# T-130 lab: collations. Run from this folder in Git Bash (or any POSIX shell) with Docker.
set -euo pipefail
export MSYS_NO_PATHCONV=1
docker rm -f -v c1-t130-pg >/dev/null 2>&1 || true
docker run -d --name c1-t130-pg -e POSTGRES_PASSWORD=lab -v "$(pwd -W 2>/dev/null || pwd):/lab:ro" postgres:18
sleep 5
docker exec c1-t130-pg bash -c "psql -U postgres -X -f /lab/collations.sql 2>&1" > out-collations.txt 2>&1
{ docker exec c1-t130-pg bash -c "psql -U postgres -X -f /lab/drift.sql 2>&1"
  docker exec c1-t130-pg bash -c "psql -U postgres -X -f /lab/drift2.sql 2>&1"
  docker exec c1-t130-pg bash -c "psql -U postgres -X -f /lab/drift3.sql 2>&1"; } > out-drift.txt 2>&1
docker exec c1-t130-pg bash -c 'ldd --version | head -1; dpkg-query -W -f="\${Package} \${Version}\n" libc6 libicu76 2>/dev/null; locale -a' > out-env.txt 2>&1
docker image inspect postgres:18 --format 'image postgres:18 {{index .RepoDigests 0}}' >> out-env.txt
docker rm -f -v c1-t130-pg
