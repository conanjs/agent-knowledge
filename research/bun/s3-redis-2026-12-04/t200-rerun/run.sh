#!/usr/bin/env bash
# T-200 L12, 2026-12-04: B1 (Redis re-subscribe after a restart), B2 (stat() then slice) and B3 (presigned POST upload),
# Bun 1.4.5 against redis:8 and SeaweedFS 4.56. Reuses the set-up of ../run.sh and ../s3-server/run.sh.
# Run from Git Bash: bash run.sh [smoke]. Creates network t200-l12-net and containers t200-l12-*, removes them at the end.
# The keys in ../s3-server/s3-config.json are lab labels, not credentials.
set -u
cd "$(dirname "$0")"
LAB="$(cd .. && pwd -W)"            # the original lab folder, mounted at /lab
CFG="$(cd ../s3-server && pwd -W)"  # holds s3-config.json
export MSYS_NO_PATHCONV=1
BUN=oven/bun:1.4.5
REDIS=redis:8
WEED=chrislusf/seaweedfs:4.56
NET=t200-l12-net
MODE="${1:-all}"
mkdir -p out
run_bun() { docker run --rm --network $NET -v "$LAB:/lab" -w /lab/t200-rerun "$@"; }
client_curl() { docker run --rm --network $NET --entrypoint curl $WEED "$@"; }
cleanup() {
  docker rm -f t200-l12-redis t200-l12-weed t200-l12-bun-b1 >/dev/null 2>&1
  docker network rm $NET >/dev/null 2>&1
  echo "left: containers=$(docker ps -a --filter name=t200-l12- -q | wc -l) networks=$(docker network ls --filter name=$NET -q | wc -l)"
}

{
  echo "date: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "docker: $(docker version --format '{{.Server.Version}}')"
  for i in $BUN $REDIS $WEED; do docker image inspect "$i" --format "$i {{index .RepoDigests 0}} size={{.Size}} arch={{.Architecture}}"; done
  docker run --rm --entrypoint weed $WEED version 2>&1 | grep -m1 '^version'
  docker run --rm --entrypoint curl $WEED --version 2>&1 | head -1
} > out/versions.txt 2>&1

docker network create $NET >/dev/null
docker run -d --name t200-l12-redis --network $NET $REDIS >/dev/null
docker run -d --name t200-l12-weed --network $NET -v "$CFG:/cfg:ro" $WEED \
  mini -dir=/data -s3.config=/cfg/s3-config.json -bucket=lab-bucket -s3.domainName=t200-l12-weed -master.telemetry=false >/dev/null
code=000
for i in $(seq 1 90); do
  code=$(docker exec t200-l12-weed curl -s -o /dev/null -w '%{http_code}' http://localhost:8333/ 2>/dev/null)
  [ "$code" != "000" ] && break
  sleep 1
done
echo "S3 port answered: HTTP $code (unsigned GET /)" > out/ready.txt
sleep 3 # let -bucket=lab-bucket finish creating the bucket

# Smoke: Bun version, Redis PING, one S3 write and read. Stop on any failure.
{
  echo "--- bun --version"; run_bun $BUN bun --version; echo "exit $?"
  echo "--- bun --revision"; run_bun $BUN bun --revision; echo "exit $?"
  echo "--- redis PING"
  run_bun $BUN bun -e 'const c = new Bun.RedisClient("redis://t200-l12-redis:6379"); console.log(await c.send("PING", [])); c.close()'; echo "exit $?"
  echo "--- s3 smoke"; run_bun $BUN bun run s3-b2-b3.ts smoke; echo "exit $?"
} > out/smoke.txt 2>&1
if grep -q '^exit [^0]' out/smoke.txt || ! grep -q '^1.4.5+a7733435c' out/smoke.txt; then
  echo "smoke failed, see out/smoke.txt"; docker logs t200-l12-weed > out/weed-server.txt 2>&1; cleanup >> out/ready.txt; exit 1
fi

if [ "$MODE" != "smoke" ]; then
  # B1: the script prints RESTART-NOW, the host restarts the Redis container; HOST-CHECK-NOW, the host asks redis-cli.
  docker run -d --name t200-l12-bun-b1 --network $NET -v "$LAB:/lab" -w /lab/t200-rerun $BUN bun run b1-redis.ts >/dev/null
  {
    for i in $(seq 1 120); do docker logs t200-l12-bun-b1 2>&1 | grep -q RESTART-NOW && break; sleep 0.5; done
    echo "host: docker restart t200-l12-redis"
    docker restart t200-l12-redis
    for i in $(seq 1 120); do docker logs t200-l12-bun-b1 2>&1 | grep -q HOST-CHECK-NOW && break; sleep 0.5; done
    echo "host: redis-cli PUBSUB NUMSUB news news-ctl news-c"
    docker exec t200-l12-redis redis-cli PUBSUB NUMSUB news news-ctl news-c
    echo "host: redis-cli CLIENT LIST"
    docker exec t200-l12-redis redis-cli CLIENT LIST
    echo "host: docker wait t200-l12-bun-b1 (exit code of the Bun script)"
    docker wait t200-l12-bun-b1
  } > out/b1-host.txt 2>&1
  docker logs t200-l12-bun-b1 > out/b1-redis.txt 2>&1
  docker logs t200-l12-redis > out/b1-redis-server.txt 2>&1

  # B2
  run_bun $BUN bun run s3-b2-b3.ts b2 > out/b2-s3.txt 2>&1; echo "exit $?" >> out/b2-s3.txt

  # B3: presigned POST URL used by curl. .urls.tmp holds live presigned URLs; it is deleted below.
  m() { sed -E 's/[0-9a-f]{64}/<64 hex>/g; s/[0-9]{8}T[0-9]{6}Z/<now>/g'; }
  {
    echo "--- bun: presign POST, GET and PUT for t200/post.txt"
    run_bun $BUN bun run s3-b2-b3.ts b3-presign; echo "exit $?"
    POST=$(grep '^post=' .urls.tmp | cut -d= -f2-); GET=$(grep '^get=' .urls.tmp | cut -d= -f2-)
    echo "--- curl: POST with the POST URL (body 'uploaded by post'), response headers and body"
    client_curl -s -i -w '\nhttp=%{http_code}\n' -X POST --data-binary 'uploaded by post' "$POST" | m
    echo "--- bun: what is stored after the POST"
    run_bun $BUN bun run s3-b2-b3.ts b3-check; echo "exit $?"
    echo "--- curl: PUT with the POST URL (body 'put with the post url')"
    client_curl -s -w '\nhttp=%{http_code}\n' -X PUT --data-binary 'put with the post url' "$POST" | m
    echo "--- curl: GET with the POST URL"
    client_curl -s -w '\nhttp=%{http_code}\n' "$POST" | m
    echo "--- curl: GET with the GET URL"
    client_curl -s -w '\nhttp=%{http_code}\n' "$GET" | m
    echo "--- bun: what is stored after the PUT with the POST URL"
    run_bun $BUN bun run s3-b2-b3.ts b3-check; echo "exit $?"
  } > out/b3-post-presign.txt 2>&1
  rm -f .urls.tmp
fi

docker logs t200-l12-weed > out/weed-server.txt 2>&1
cleanup >> out/ready.txt
