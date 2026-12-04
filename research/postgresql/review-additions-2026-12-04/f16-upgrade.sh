#!/usr/bin/env bash
# F16: runs INSIDE a postgres:18 container as user postgres. $1 = old major (17 or 18).
# Old binaries: /usr/lib/postgresql/$1/bin. New binaries: /usr/lib/postgresql/18/bin.
set -u
OLD=$1; OB=/usr/lib/postgresql/$OLD/bin; NB=/usr/lib/postgresql/18/bin
W=/var/lib/postgresql/up-$OLD; rm -rf "$W"; mkdir -p "$W"; cd "$W"
echo "### old binaries: $($OB/postgres --version); new binaries: $($NB/postgres --version)"
echo "### initdb old ($OLD, default options)"
$OB/initdb -D "$W/old" -U postgres >/dev/null 2>&1; echo "initdb old exit $?"
$OB/pg_controldata "$W/old" | grep -i "checksum"
$OB/pg_ctl -D "$W/old" -o "-p 5440 -k $W" -l "$W/old.log" -w start >/dev/null; echo "old start exit $?"
$OB/psql -X -a -h "$W" -p 5440 -U postgres -d postgres -f /lab/f16-old-cluster.sql 2>&1
$OB/pg_ctl -D "$W/old" -w stop >/dev/null; echo "old stop exit $?"
echo "### initdb new (18, default options)"
$NB/initdb -D "$W/new" -U postgres >/dev/null 2>&1; echo "initdb new exit $?"
$NB/pg_controldata "$W/new" | grep -i "checksum"
echo "### pg_upgrade --check"
$NB/pg_upgrade -b $OB -B $NB -d "$W/old" -D "$W/new" -U postgres --check 2>&1; echo "pg_upgrade --check exit $?"
if ! $NB/pg_upgrade -b $OB -B $NB -d "$W/old" -D "$W/new" -U postgres --check >/dev/null 2>&1; then
  echo "### checksum mismatch path: re-run initdb new with --no-data-checksums"
  rm -rf "$W/new"; $NB/initdb -D "$W/new" -U postgres --no-data-checksums >/dev/null 2>&1; echo "initdb new --no-data-checksums exit $?"
  $NB/pg_controldata "$W/new" | grep -i "checksum"
  $NB/pg_upgrade -b $OB -B $NB -d "$W/old" -D "$W/new" -U postgres --check 2>&1; echo "pg_upgrade --check exit $?"
fi
echo "### pg_upgrade"
$NB/pg_upgrade -b $OB -B $NB -d "$W/old" -D "$W/new" -U postgres 2>&1; echo "pg_upgrade exit $?"
$NB/pg_ctl -D "$W/new" -o "-p 5441 -k $W -c autovacuum=off" -l "$W/new.log" -w start >/dev/null; echo "new start exit $? (autovacuum=off so no automatic ANALYZE runs)"
$NB/psql -X -a -h "$W" -p 5441 -U postgres -d postgres -f /lab/f16-new-cluster.sql 2>&1
echo "### vacuumdb --all --analyze-in-stages --missing-stats-only"
$NB/vacuumdb -h "$W" -p 5441 -U postgres --all --analyze-in-stages --missing-stats-only 2>&1; echo "vacuumdb exit $?"
$NB/psql -X -a -h "$W" -p 5441 -U postgres -d postgres -f /lab/f16-after-analyze.sql 2>&1
echo "### vacuumdb --all --analyze-only"
$NB/vacuumdb -h "$W" -p 5441 -U postgres --all --analyze-only 2>&1; echo "vacuumdb exit $?"
$NB/psql -X -h "$W" -p 5441 -U postgres -d postgres -c "SELECT relname, analyze_count FROM pg_stat_user_tables ORDER BY 1" 2>&1
$NB/pg_ctl -D "$W/new" -w stop >/dev/null; echo "new stop exit $?"
