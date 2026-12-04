#!/usr/bin/env bash
# T-140, 2026-12-04: Bun 1.4.5 RedisClient against redis:8, and the S3Client cases that need no server.
# Run from Git Bash in this folder: bash run.sh. Creates network d2-net and containers d2-*, removes them at the end.
set -u
cd "$(dirname "$0")"
LAB="$(pwd -W)"
export MSYS_NO_PATHCONV=1
BUN=oven/bun:1.4.5
run_bun() { docker run --rm --network d2-net -v "$LAB:/lab" -w /lab "$@"; }

{
  echo "docker: $(docker version --format '{{.Server.Version}}')"
  for i in $BUN redis:8; do docker image inspect "$i" --format "$i {{index .RepoDigests 0}} size={{.Size}}"; done
  echo "minio/minio (Docker Hub): $(curl -s -o /dev/null -w '%{http_code}' https://hub.docker.com/v2/repositories/minio/minio/)"
  docker pull minio/minio:latest 2>&1 | tail -1
  docker pull quay.io/minio/minio:latest 2>&1 | tail -1
} > out-versions.txt 2>&1

docker network create d2-net >/dev/null
docker run -d --name d2-redis --network d2-net redis:8 >/dev/null

# Smoke: Bun starts and reaches the server.
run_bun $BUN bun -e 'const c = new Bun.RedisClient("redis://d2-redis:6379"); console.log("smoke", Bun.version, await c.send("PING", [])); c.close()' > out-smoke.txt 2>&1
echo "exit $?" >> out-smoke.txt

# S3 without a server; then credentials from the environment only.
run_bun $BUN bun run s3-offline.ts > out-s3-offline.txt 2>&1; echo "exit $?" >> out-s3-offline.txt
{
  echo "--- S3_* and AWS_* both set"
  run_bun -e S3_ACCESS_KEY_ID=from-S3-var -e S3_SECRET_ACCESS_KEY=x -e AWS_ACCESS_KEY_ID=from-AWS-var -e AWS_SECRET_ACCESS_KEY=y -e S3_BUCKET=b1 -e S3_ENDPOINT=http://d2-minio:9000 $BUN bun run s3-offline.ts env
  echo "--- AWS_* only"
  run_bun -e AWS_ACCESS_KEY_ID=from-AWS-var -e AWS_SECRET_ACCESS_KEY=y -e AWS_REGION=eu-west-1 -e S3_BUCKET=b1 $BUN bun run s3-offline.ts env
  echo "--- S3_REGION and AWS_REGION both set, no endpoint"
  run_bun -e S3_ACCESS_KEY_ID=k -e S3_SECRET_ACCESS_KEY=x -e S3_REGION=ap-south-1 -e AWS_REGION=eu-west-1 -e S3_BUCKET=b1 $BUN bun run s3-offline.ts env
} > out-s3-env.txt 2>&1

# Redis: the script prints RESTART-NOW, the host restarts d2-redis.
docker run -d --name d2-bun --network d2-net -v "$LAB:/lab" -w /lab $BUN bun run redis.ts >/dev/null
for i in $(seq 1 120); do docker logs d2-bun 2>&1 | grep -q RESTART-NOW && break; sleep 0.5; done
echo "host: docker restart d2-redis" > out-redis-host.txt
docker restart d2-redis >> out-redis-host.txt 2>&1
docker wait d2-bun >> out-redis-host.txt
docker logs d2-bun > out-redis.txt 2>&1
docker logs d2-redis > out-redis-server.txt 2>&1

# Clean up.
docker rm -f d2-bun d2-redis >/dev/null
docker network rm d2-net >/dev/null
echo "left: containers=$(docker ps -a --filter name=d2- -q | wc -l) networks=$(docker network ls --filter name=d2-net -q | wc -l)" >> out-redis-host.txt
