#!/usr/bin/env bash
# T-133 lab, run inside the container: bash /lab/lab.sh <part>
set -u
P="psql -U postgres -X"
case "$1" in
install)
  apt-get update -qq >/dev/null 2>&1
  apt-get install -y --no-install-recommends postgresql-18-pgtap libtap-parser-sourcehandler-pgtap-perl 2>&1 | grep -E "^(Need to get|After this|Setting up)"
  dpkg-query -W -f='${Package} ${Version} ${Installed-Size}KiB\n' postgresql-18-pgtap libtap-parser-sourcehandler-pgtap-perl
  $P -Atc 'select version()'; pg_prove --version
  ;;
prove)
  $P -c 'DROP DATABASE IF EXISTS testdb' -c 'CREATE DATABASE testdb' >/dev/null
  $P -d testdb -q -f /lab/schema.sql
  echo "=== P1 pg_prove on t/ (verbose)"
  cd /lab && pg_prove -U postgres -d testdb -v t/*.sql; echo "exit=$?"
  echo "=== P2 pg_prove on t-fail/ (a wrong expectation)"
  cd /lab && pg_prove -U postgres -d testdb t-fail/*.sql; echo "exit=$?"
  echo "=== P3 rows left in accounts after both runs"
  $P -d testdb -Atc 'select count(*) from accounts'
  ;;
fixtures)
  $P -d testdb -f /lab/fixtures.sql 2>&1
  ;;
templates)
  $P -d postgres -f /lab/templates.sql 2>&1
  echo "=== T3 clone while another session is connected to the template (that session sleeps 15 s)"
  $P -d app_template -Atc 'select pg_sleep(15)' >/dev/null &
  sleep 2
  $P -d postgres -Atc "select 'sessions on app_template: '||count(*) from pg_stat_activity where datname = 'app_template'"
  $P -d postgres -c 'CREATE DATABASE test_run_3 TEMPLATE app_template' 2>&1
  wait
  echo "=== T4 the same after that session ended"
  $P -d postgres -c 'CREATE DATABASE test_run_3 TEMPLATE app_template' 2>&1
  echo "=== T5 drop the clones"
  for d in test_run_1 test_run_2 test_run_3; do $P -d postgres -c "DROP DATABASE $d" 2>&1; done
  ;;
esac
