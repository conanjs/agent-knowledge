#!/usr/bin/env bash
# T-140, 2026-12-04: Bun 1.4.5 S3Client against SeaweedFS 4.56 (weed mini, S3 gateway on port 8333).
# Run from Git Bash: bash run.sh [smoke]. Creates network s3w-net and containers s3w-*, removes them at the end.
# The keys in s3-config.json are lab labels, not credentials.
set -u
cd "$(dirname "$0")"
DIR="$(pwd -W)"          # .../s3-server
LAB="$(cd .. && pwd -W)" # the lab folder, mounted at /lab
export MSYS_NO_PATHCONV=1
BUN=oven/bun:1.4.5
WEED=chrislusf/seaweedfs:4.56
MODE="${1:-all}"
run_bun() { docker run --rm --network s3w-net -v "$LAB:/lab" -w /lab/s3-server "$@"; }
client_curl() { docker run --rm --network s3w-net --entrypoint curl $WEED "$@"; }

{
  echo "docker: $(docker version --format '{{.Server.Version}}')"
  for i in $BUN $WEED; do docker image inspect "$i" --format "$i {{index .RepoDigests 0}} size={{.Size}} created={{.Created}} arch={{.Architecture}}"; done
  docker run --rm --entrypoint weed $WEED version 2>&1 | grep -m1 '^version'
  docker run --rm --entrypoint curl $WEED --version 2>&1 | head -1
} > out-versions.txt 2>&1
docker run --rm --entrypoint weed $WEED mini -h > out-weed-mini-help.txt 2>&1

docker network create s3w-net >/dev/null
docker run -d --name s3w-weed --network s3w-net --network-alias lab-bucket.s3w-weed -v "$DIR:/cfg:ro" $WEED \
  mini -dir=/data -s3.config=/cfg/s3-config.json -bucket=lab-bucket -s3.domainName=s3w-weed -master.telemetry=false >/dev/null
# Wait until the S3 port answers (any HTTP status); at most 90 tries.
code=000
for i in $(seq 1 90); do
  code=$(docker exec s3w-weed curl -s -o /dev/null -w '%{http_code}' http://localhost:8333/ 2>/dev/null)
  [ "$code" != "000" ] && break
  sleep 1
done
echo "S3 port answered: HTTP $code (unsigned GET /)" > out-ready.txt
sleep 3 # let -bucket=lab-bucket finish creating the bucket

run_bun $BUN bun run s3-server.ts smoke > out-smoke.txt 2>&1; echo "exit $?" >> out-smoke.txt

if [ "$MODE" != "smoke" ]; then
  run_bun $BUN bun run s3-server.ts main > out-s3-server.txt 2>&1; echo "exit $?" >> out-s3-server.txt

  # Presigned PUT from curl, then read back from Bun. .urls.tmp holds live presigned URLs; it is deleted below.
  {
    echo "--- bun: presign"
    run_bun $BUN bun run s3-server.ts put-presign; echo "exit $?"
    PUT=$(grep '^put=' .urls.tmp | cut -d= -f2-); GET=$(grep '^get=' .urls.tmp | cut -d= -f2-); PUT1=$(grep '^put1s=' .urls.tmp | cut -d= -f2-)
    echo "--- curl: PUT with the PUT URL (body 'uploaded by curl')"
    client_curl -s -w '\nhttp=%{http_code}\n' -X PUT --data-binary 'uploaded by curl' "$PUT"
    echo "--- curl: GET with the GET URL"
    client_curl -s -w '\nhttp=%{http_code}\n' "$GET"
    echo "--- curl: GET with the PUT URL (method not signed for GET)"
    client_curl -s -w '\nhttp=%{http_code}\n' "$PUT" | sed -E 's/[0-9a-f]{64}/<64 hex>/g; s/[0-9]{8}T[0-9]{6}Z/<now>/g'
    echo "--- curl: PUT with the expiresIn=1 URL, after sleeping 3 s"
    sleep 3
    client_curl -s -w '\nhttp=%{http_code}\n' -X PUT --data-binary 'too late' "$PUT1"
    echo
    echo "--- bun: read back"
    run_bun $BUN bun run s3-server.ts put-check; echo "exit $?"
  } > out-s3-presign-curl.txt 2>&1
  rm -f .urls.tmp
fi

docker logs s3w-weed > out-weed-server.txt 2>&1

# Clean up.
docker rm -f s3w-weed >/dev/null
docker network rm s3w-net >/dev/null
echo "left: containers=$(docker ps -a --filter name=s3w- -q | wc -l) networks=$(docker network ls --filter name=s3w-net -q | wc -l)" >> out-ready.txt
