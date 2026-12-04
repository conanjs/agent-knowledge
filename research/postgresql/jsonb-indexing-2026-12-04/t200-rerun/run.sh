#!/usr/bin/env bash
# T-200 L4 Q4 host wrapper. From this folder in Git Bash: sh run.sh <stage> > out/<stage>.txt 2>&1
# Stages: start | smoke | q4 | clean. The container has no network (--network none); no download.
set -euo pipefail
export MSYS_NO_PATHCONV=1
C=t200-l4-jsonb
HERE=$(pwd -W 2>/dev/null || pwd)
case "$1" in
start)
  docker rm -f -v $C >/dev/null 2>&1 || true
  docker run -d --name $C --network none -e POSTGRES_PASSWORD=lab -v "$HERE:/lab:ro" postgres:18
  until docker logs $C 2>&1 | grep -q "PostgreSQL init process complete"; do sleep 1; done
  until docker exec $C pg_isready -U postgres -q; do sleep 1; done
  docker image inspect postgres:18 --format 'image postgres:18 {{index .RepoDigests 0}} id={{.Id}} size={{.Size}}'
  docker inspect $C --format 'container {{.Name}} image={{.Image}} networks=[{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}]'
  ;;
smoke) docker exec $C psql -U postgres -XAtc 'select version()' ;;
q4) docker exec $C psql -U postgres -X -f /lab/q4.sql ;;
clean) docker rm -f -v $C ;;
esac
