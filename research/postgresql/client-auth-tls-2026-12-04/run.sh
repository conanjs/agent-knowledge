#!/usr/bin/env bash
# T-129 lab: client authentication and TLS. Run from this folder in Git Bash (or any POSIX shell) with Docker.
# Certificates and keys are generated inside the container (/certs) and disappear with it.
set -euo pipefail
export MSYS_NO_PATHCONV=1
docker rm -f -v c1-t129-pg >/dev/null 2>&1 || true
docker run -d --name c1-t129-pg --add-host pg-server:127.0.0.1 -e POSTGRES_PASSWORD=lab \
  -v "$(pwd -W 2>/dev/null || pwd):/lab:ro" postgres:18
sleep 5
for p in setup hba md5 ssl clientcert reload oauth; do
  docker exec c1-t129-pg bash /lab/lab.sh $p > out-$p.txt 2>&1
done
docker logs c1-t129-pg > out-server-log.txt 2>&1
docker image inspect postgres:18 --format 'image postgres:18 {{index .RepoDigests 0}}' > out-env.txt
docker rm -f -v c1-t129-pg
