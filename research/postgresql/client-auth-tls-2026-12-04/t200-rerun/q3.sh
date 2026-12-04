#!/usr/bin/env bash
# T-200 L4 Q3, run inside the container: bash /lab/q3.sh
# Does changing password_encryption rewrite a verifier that is already stored? Prints only the verifier type
# and whether it equals a snapshot taken right after the role was created; never the hash itself.
set -u
P="psql -U postgres -X -v ON_ERROR_STOP=0"
STATE="select 'q3_role stored as '||case when a.rolpassword like 'SCRAM-SHA-256\$%' then 'SCRAM-SHA-256'
  when a.rolpassword like 'md5%' then 'md5' else 'other' end
  ||' | equal to snapshot: '||(a.rolpassword = s.verifier)
  ||' | password_encryption in this session: '||current_setting('password_encryption')
  from pg_authid a, q3_snap s where a.rolname = 'q3_role'"
echo "=== versions and default"
$P -Atc 'select version()'
$P -Atc 'show password_encryption'
echo "=== Q3.1 create q3_role with a password (default password_encryption), snapshot its verifier"
$P -c "create role q3_role login password 'q3-lab-pw'"
$P -q -c "create table q3_snap as select rolpassword as verifier from pg_authid where rolname = 'q3_role'"
$P -Atc "$STATE"
echo "=== Q3.2 SET password_encryption = 'md5' in a session, then read the stored verifier in that session"
$P -At -c "set password_encryption = 'md5'" -c "$STATE"
echo "=== Q3.3 ALTER SYSTEM SET password_encryption = 'md5' + pg_reload_conf(), new session"
$P -c "alter system set password_encryption = 'md5'" -c "select pg_reload_conf()"
sleep 1
$P -Atc "$STATE"
echo "=== Q3.4 ALTER ROLE q3_role PASSWORD (same password) while password_encryption = md5"
$P -c "alter role q3_role password 'q3-lab-pw'" 2>&1
$P -Atc "$STATE"
echo "=== Q3.5 ALTER SYSTEM RESET password_encryption + reload, new session: is the md5 verifier rewritten back?"
$P -q -c "update q3_snap set verifier = (select rolpassword from pg_authid where rolname = 'q3_role')"
$P -c "alter system reset password_encryption" -c "select pg_reload_conf()"
sleep 1
$P -Atc "$STATE"
echo "=== Q3.6 ALTER ROLE q3_role PASSWORD again, now under scram-sha-256"
$P -c "alter role q3_role password 'q3-lab-pw'" 2>&1
$P -Atc "$STATE"
