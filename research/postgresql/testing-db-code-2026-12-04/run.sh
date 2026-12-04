#!/usr/bin/env bash
# T-133 lab: pgTAP tests, rollback fixtures and template databases. Run from this folder with Docker.
set -euo pipefail
export MSYS_NO_PATHCONV=1
docker rm -f -v c1-t133-pg >/dev/null 2>&1 || true
docker run -d --name c1-t133-pg -e POSTGRES_PASSWORD=lab -v "$(pwd -W 2>/dev/null || pwd):/lab:ro" postgres:18
sleep 5
for p in install prove fixtures templates; do
  docker exec c1-t133-pg bash /lab/lab.sh $p > out-$p.txt 2>&1
done
docker image inspect postgres:18 --format 'image postgres:18 {{index .RepoDigests 0}}' > out-env.txt
docker rm -f -v c1-t133-pg
