#!/usr/bin/env bash
# T-200 L4 Q1/Q2, run inside the container: bash /lab/t200-rerun/lab.sh <part>
# /lab is the original lab folder (research/postgresql/testing-db-code-2026-12-04), mounted read-only.
set -u
P="psql -U postgres -X"
R=/lab/t200-rerun
state() {  # catalog state of the objects Q2 touches
  $P -d testdb -Atc "select 'to_regclass(q2_widgets)='||coalesce(to_regclass('q2_widgets')::text,'NULL')
    ||' | accounts.q2_note columns='||(select count(*) from information_schema.columns where table_name='accounts' and column_name='q2_note')
    ||' | to_regclass(q2_accounts_tenant)='||coalesce(to_regclass('q2_accounts_tenant')::text,'NULL')
    ||' | to_regclass(ledger)='||coalesce(to_regclass('ledger')::text,'NULL')"
}
case "$1" in
smoke)
  $P -Atc 'select version()'
  ;;
install)
  apt-get update 2>&1 | tail -n 3
  apt-get install -y --no-install-recommends postgresql-18-pgtap libtap-parser-sourcehandler-pgtap-perl 2>&1
  echo "--- installed versions"
  dpkg-query -W -f='${Package} ${Version} ${Installed-Size}KiB\n' postgresql-18-pgtap libtap-parser-sourcehandler-pgtap-perl
  pg_prove --version
  ;;
setup)
  $P -c 'DROP DATABASE IF EXISTS testdb' -c 'CREATE DATABASE testdb'
  $P -d testdb -q -f /lab/schema.sql
  $P -d testdb -Atc "select 'pgtap '||extversion from pg_extension where extname='pgtap'"
  ;;
q1)
  echo "=== Q1a pg_prove -v on two files (each prints its backend PID and file 1's session-level traces)"
  cd $R && pg_prove -U postgres -d testdb -v t-q1/*.sql 2>&1; echo "exit=$?"
  echo "=== Q1b control: the same two files in ONE psql session (psql -f a -f b)"
  cd $R && $P -d testdb -q -t -A -f t-q1/01-session-a.sql -f t-q1/02-session-b.sql 2>&1; echo "exit=$?"
  echo "=== Q1c pg_prove's own psql command line (pg_prove --verbose --dry-run is not an option; show the source handler's command build)"
  grep -n "psql\|'-f'\|--file\|push @command" "$(perldoc -l TAP::Parser::SourceHandler::pgTAP 2>/dev/null || find / -name pgTAP.pm -path '*SourceHandler*' 2>/dev/null | head -1)" 2>&1 | head -40
  ;;
q2)
  echo "=== Q2 state before the test"; state
  echo "=== Q2 pg_prove -v t-q2/01-ddl.sql (CREATE TABLE, ALTER TABLE ADD COLUMN, CREATE INDEX, DROP TABLE, then ROLLBACK)"
  cd $R && pg_prove -U postgres -d testdb -v t-q2/*.sql 2>&1; echo "exit=$?"
  echo "=== Q2 state after the test"; state
  echo "=== Q2 psql \d accounts"; $P -d testdb -c '\d accounts' 2>&1
  echo "=== Q2 psql \d q2_widgets"; $P -d testdb -c '\d q2_widgets' 2>&1
  echo "=== Q2 psql \d ledger"; $P -d testdb -c '\d ledger' 2>&1
  ;;
esac
