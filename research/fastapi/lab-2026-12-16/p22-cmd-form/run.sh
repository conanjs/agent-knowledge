#!/bin/sh
# Shell-form versus exec-form CMD: `docker stop` time, exit code, and whether the lifespan shutdown ran.
cd "$(dirname "$0")"
for form in exec shell; do
  docker build -q -f Dockerfile.$form -t kb-fastapi-cmd-$form . >/dev/null
  docker run -d --name kb-fastapi-cmd-$form kb-fastapi-cmd-$form >/dev/null
  sleep 4
  s=$(date +%s); docker stop kb-fastapi-cmd-$form >/dev/null; e=$(date +%s)
  code=$(docker inspect -f '{{.State.ExitCode}}' kb-fastapi-cmd-$form)
  pid1=$(docker logs kb-fastapi-cmd-$form 2>&1 | grep -c "lifespan shutdown ran")
  echo "$form form: docker stop took $((e - s)) s, exit code $code, lifespan shutdown lines: $pid1"
  docker rm kb-fastapi-cmd-$form >/dev/null; docker image rm kb-fastapi-cmd-$form >/dev/null
done
