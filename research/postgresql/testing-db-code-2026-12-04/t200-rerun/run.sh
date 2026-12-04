#!/usr/bin/env bash
# T-200 L4 Q1/Q2 host wrapper. From this folder in Git Bash: sh run.sh <stage> > out/<stage>.txt 2>&1
# Stages: start | smoke | install | setup | q1 | q2 | clean
set -euo pipefail
export MSYS_NO_PATHCONV=1
C=t200-l4-pgtap
LAB=$(cd .. && (pwd -W 2>/dev/null || pwd))
ex() { docker exec $C bash /lab/t200-rerun/lab.sh "$1"; }
case "$1" in
start)
  docker rm -f -v $C >/dev/null 2>&1 || true
  docker run -d --name $C -e POSTGRES_PASSWORD=lab -v "$LAB:/lab:ro" postgres:18
  until docker logs $C 2>&1 | grep -q "PostgreSQL init process complete"; do sleep 1; done
  until docker exec $C pg_isready -U postgres -q; do sleep 1; done
  docker image inspect postgres:18 --format 'image postgres:18 {{index .RepoDigests 0}} id={{.Id}} size={{.Size}}'
  docker inspect $C --format 'container {{.Name}} image={{.Image}} networks={{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}'
  ;;
smoke) ex smoke ;;
install)
  ex install
  docker network disconnect bridge $C
  docker inspect $C --format 'after apt: networks=[{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}]'
  ;;
setup|q1|q2) ex "$1" ;;
clean) docker rm -f -v $C ;;
esac
