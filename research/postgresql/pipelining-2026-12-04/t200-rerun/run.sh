#!/usr/bin/env bash
# T-200 L4 Q5/Q6 host wrapper. From this folder in Git Bash: sh run.sh <stage> > out/<stage>.txt 2>&1
# Stages: start | smoke | install | q5 | q6-smoke | machine | q6 | clean
# Network: the container starts on the default bridge for the apt step only, then is disconnected.
set -euo pipefail
export MSYS_NO_PATHCONV=1
C=t200-l4-pipe
HERE=$(pwd -W 2>/dev/null || pwd)
DSN="host=127.0.0.1 user=postgres password=lab dbname=postgres"
case "$1" in
start)
  docker rm -f -v $C >/dev/null 2>&1 || true
  docker run -d --name $C -e POSTGRES_PASSWORD=lab -v "$HERE:/lab:ro" postgres:18
  until docker logs $C 2>&1 | grep -q "PostgreSQL init process complete"; do sleep 1; done
  until docker exec $C pg_isready -U postgres -q; do sleep 1; done
  docker image inspect postgres:18 --format 'image postgres:18 {{index .RepoDigests 0}} id={{.Id}} size={{.Size}}'
  docker inspect $C --format 'container {{.Name}} image={{.Image}} networks=[{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}]'
  ;;
smoke) docker exec $C psql -U postgres -XAtc 'select version()' ;;
install)
  docker exec $C bash -c 'apt-get update 2>&1 | tail -n 3; apt-get install -y --no-install-recommends python3-psycopg python3-psycopg-c 2>&1'
  docker network disconnect bridge $C
  docker inspect $C --format 'after apt: networks=[{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}]'
  docker exec $C bash -c "dpkg-query -W -f='\${Package} \${Version} \${Installed-Size}KiB\n' python3-psycopg python3-psycopg-c python3 python3.13 libpython3.13-stdlib libpq5 python3-typing-extensions 2>&1"
  ;;
q5) docker exec $C python3 /lab/q5.py "$DSN" ;;
q6-smoke) docker exec $C python3 /lab/q6.py "$DSN" 100 1 ;;
machine)
  date -u '+%Y-%m-%dT%H:%M:%SZ (UTC)'
  echo "--- docker ps (all running containers)"; docker ps --format '{{.Names}}  {{.Image}}  {{.Status}}'
  echo "--- docker stats --no-stream"; docker stats --no-stream --format '{{.Name}}  cpu={{.CPUPerc}}  mem={{.MemUsage}}'
  echo "--- docker info"; docker info --format 'server={{.ServerVersion}} kernel={{.KernelVersion}} os={{.OperatingSystem}} ncpu={{.NCPU}} memtotal={{.MemTotal}}'
  echo "--- container nproc"; docker exec $C nproc
  echo "--- host (PowerShell CIM)"
  powershell.exe -NoProfile -Command "Get-CimInstance Win32_Processor | Format-List Name,NumberOfCores,NumberOfLogicalProcessors,LoadPercentage; Get-CimInstance Win32_OperatingSystem | Format-List Caption,Version,TotalVisibleMemorySize,FreePhysicalMemory; Get-CimInstance Win32_ComputerSystem | Format-List Model,TotalPhysicalMemory"
  ;;
q6) docker exec $C python3 /lab/q6.py "$DSN" 10000 3 ;;
clean) docker rm -f -v $C ;;
esac
