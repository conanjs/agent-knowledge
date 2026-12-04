#!/usr/bin/env bash
# T-97 lab: six review additions, PostgreSQL part (F5, F8, F11, F12, F16).
# Run from this folder in Git Bash (or any POSIX shell) with Docker. Expected run time: about 3 minutes.
# Containers, networks and volumes are prefixed t97- and removed at the end; images are kept.
set -uo pipefail
source ./lib.sh
mkdir -p out

{ echo "date (UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)"; docker version --format 'docker client {{.Client.Version}}, server {{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'
  for i in postgres:18 postgres:17; do docker image inspect $i --format "image $i {{index .RepoDigests 0}} size={{.Size}} created={{.Created}}"; done
  docker run --rm postgres:18 bash -c 'cat /etc/debian_version; dpkg-query -W -f="\${Package} \${Version}\n" libc6 libicu76 postgresql-18 postgresql-18-btree-gist 2>&1'
  docker run --rm postgres:17 bash -c 'cat /etc/debian_version; dpkg-query -W -f="\${Package} \${Version}\n" libc6 libicu76 postgresql-17 2>&1'
  docker run --rm postgres:18 bash -c '/usr/lib/postgresql/18/bin/pg_upgrade --help | grep -i -E "statistic|swap"; /usr/lib/postgresql/18/bin/vacuumdb --help | grep -i -E "stages|missing"'
} > out/env.txt 2>&1

for v in 18 17; do
  start_pg t97-pg$v postgres:$v || exit 1
  psql_file t97-pg$v f5-without-overlaps.sql > out/f5-pg$v.txt 2>&1
  psql_file t97-pg$v f8-not-null.sql > out/f8-pg$v.txt 2>&1
  docker exec t97-pg$v psql -U postgres -X -q -c "CREATE DATABASE cnt" -c "CREATE DATABASE ri"
  { for f in f8-counters-setup f8-counters-read f8-counters-alter f8-counters-read; do echo "### session: $f.sql"; psql_file t97-pg$v $f.sql cnt; done; } > out/f8-counters-pg$v.txt 2>&1
  psql_file t97-pg$v f11-replica-identity.sql ri > out/f11-pg$v.txt 2>&1
  docker rm -f -v t97-pg$v >/dev/null

  # F11 end to end: publisher and subscriber databases in one cluster with wal_level=logical
  start_pg t97-pg$v-logical postgres:$v -c wal_level=logical || exit 1
  { docker exec t97-pg$v-logical psql -U postgres -X -q -c "CREATE DATABASE pub" -c "CREATE DATABASE sub"
    echo "### session: f11-sub-setup-pub.sql (db pub)"; psql_file t97-pg$v-logical f11-sub-setup-pub.sql pub
    echo "### session: f11-sub-setup-sub.sql (db sub)"; psql_file t97-pg$v-logical f11-sub-setup-sub.sql sub
    for i in $(seq 1 60); do r=$(docker exec t97-pg$v-logical psql -U postgres -X -At -d sub -c "SELECT count(*) FROM pg_subscription_rel WHERE srsubstate = 'r'"); [ "$r" = 2 ] && break; sleep 1; done
    echo "### tables in state r (ready): $r"
    echo "### session: f11-sub-change-pub.sql (db pub)"; psql_file t97-pg$v-logical f11-sub-change-pub.sql pub
    for i in $(seq 1 60); do r=$(docker exec t97-pg$v-logical psql -U postgres -X -At -d sub -c "SELECT count(*) FROM full_t"); [ "$r" = 2 ] && break; sleep 1; done
    sleep 3   # give the failing apply worker time to retry once more before reading the log
    echo "### session: f11-sub-read.sql (db sub)"; psql_file t97-pg$v-logical f11-sub-read.sql sub
    echo "### server log lines about logical replication"; docker logs t97-pg$v-logical 2>&1 | grep -E "logical replication|ERROR" | sed -n '1,12p'
  } > out/f11-e2e-pg$v.txt 2>&1
  docker rm -f -v t97-pg$v-logical >/dev/null

  # F12: transaction_timeout = 1s server-wide, max_prepared_transactions = 5
  start_pg t97-pg$v-2pc postgres:$v -c max_prepared_transactions=5 -c transaction_timeout=1s || exit 1
  { echo "### session A: f12-prepare.sql"; psql_file t97-pg$v-2pc f12-prepare.sql; echo "### psql exit code: $?"
    echo "### session B: f12-check.sql"; psql_file t97-pg$v-2pc f12-check.sql; } > out/f12-pg$v.txt 2>&1
  docker rm -f -v t97-pg$v-2pc >/dev/null
done

# F16: pg_upgrade 18 -> 18 (only the postgres:18 image) and 17 -> 18 (PostgreSQL 17 binaries copied from postgres:17)
docker volume rm t97-pg17lib t97-pg17share >/dev/null 2>&1
docker volume create t97-pg17lib >/dev/null; docker volume create t97-pg17share >/dev/null
docker run --rm --name t97-pg17copy -v t97-pg17lib:/l -v t97-pg17share:/s postgres:17 \
  bash -c 'cp -a /usr/lib/postgresql/17/. /l/ && cp -a /usr/share/postgresql/17/. /s/'
docker rm -f -v t97-pgup >/dev/null 2>&1
docker run -d --name t97-pgup -v "$LABDIR:/lab:ro" -v t97-pg17lib:/usr/lib/postgresql/17:ro \
  -v t97-pg17share:/usr/share/postgresql/17:ro --entrypoint sleep postgres:18 infinity >/dev/null
docker exec -u postgres t97-pgup bash /lab/f16-upgrade.sh 17 > out/f16-upgrade-17-to-18.txt 2>&1
docker exec -u postgres t97-pgup bash /lab/f16-upgrade.sh 18 > out/f16-upgrade-18-to-18.txt 2>&1
docker rm -f -v t97-pgup >/dev/null
docker volume rm t97-pg17lib t97-pg17share >/dev/null
echo "done: $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> out/env.txt
