#!/usr/bin/env bash
# Starts the lab's PostgreSQL and Redis containers. Names start with rsvc-,
# ports are published on 127.0.0.1 only (56400-56499: on this machine Windows
# reserves 55942-56241, so 56000-56099 cannot be bound).
set -u
docker rm -f -v rsvc-postgres rsvc-redis >/dev/null 2>&1   # -v: also the anonymous volumes of an earlier run
docker run -d --name rsvc-postgres -e POSTGRES_PASSWORD=lab -p 127.0.0.1:56432:5432 postgres:17 \
  -c shared_preload_libraries=pg_stat_statements -c pg_stat_statements.track=all >/dev/null
docker run -d --name rsvc-redis -p 127.0.0.1:56479:6379 redis:8 >/dev/null
for i in $(seq 1 60); do
  docker exec rsvc-postgres pg_isready -U postgres -h 127.0.0.1 >/dev/null 2>&1 \
    && docker exec rsvc-redis redis-cli ping 2>/dev/null | grep -q PONG && break
  sleep 0.5
done
sleep 1
echo "PostgreSQL: $(docker exec rsvc-postgres psql -U postgres -At -c 'show server_version')"
echo "Redis: $(docker exec rsvc-redis redis-server --version)"
docker ps --filter name=rsvc- --format '{{.Names}}  {{.Image}}  {{.Ports}}'
