#!/usr/bin/env bash
# T-132 lab: pipeline-mode error semantics. Run from this folder in Git Bash or any POSIX shell with Docker.
set -euo pipefail
export MSYS_NO_PATHCONV=1
docker run -d --name c1-t132-pg -e POSTGRES_PASSWORD=lab postgres:18
sleep 4
docker exec c1-t132-pg bash -c 'apt-get update -qq && apt-get install -y -qq python3-psycopg'
docker cp pipeline_lab.py c1-t132-pg:/tmp/pipeline_lab.py
docker exec c1-t132-pg python3 /tmp/pipeline_lab.py "host=127.0.0.1 user=postgres password=lab dbname=postgres" > out-pipeline.txt 2>&1
docker exec c1-t132-pg bash -c "dpkg-query -W -f='\${Package} \${Version} \${Installed-Size}KiB\n' python3-psycopg python3-psycopg-c python3 python3.13 libpython3.13-stdlib libpq5 python3-typing-extensions; psql -U postgres -Atc 'select version()'" > out-env.txt 2>&1
docker image inspect postgres:18 --format 'image postgres:18 {{index .RepoDigests 0}} size={{.Size}}' >> out-env.txt
docker rm -f -v c1-t132-pg
