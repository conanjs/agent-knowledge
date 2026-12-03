#!/usr/bin/env bash
# T-129 lab, run inside the container as root: bash /lab/lab.sh <part>
# Parts: setup | hba | md5 | ssl | clientcert | reload | oauth
set -u
HBA=$(su postgres -c "psql -XAtc 'show hba_file'")
admin() { su postgres -c "psql -X -v ON_ERROR_STOP=0 $*"; }       # local socket as postgres (trust line 1)
sql() { su postgres -c "psql -XAtc \"$1\""; }
write_hba() { printf '%s\n' "local all postgres trust" "$@" > "$HBA"; sql "select pg_reload_conf()" >/dev/null; sleep 1; }
rules() { sql "select concat_ws(' ', line_number, type, array_to_string(database,','), array_to_string(user_name,','), coalesce(address,'-'), auth_method, array_to_string(options,','), 'ERROR: '||error) from pg_hba_file_rules order by line_number"; }
hashes() { sql "select rolname||' stored as '||case when rolpassword like 'SCRAM-SHA-256%' then 'SCRAM-SHA-256' when rolpassword like 'md5%' then 'md5 (hash not printed)' else 'other' end from pg_authid where rolname in ('alice','bob','carol') order by 1"; }
# try <label> <password> <conninfo>: one TCP login, prints user and TLS state or the error
try() {
  local label=$1 pw=$2 conn=$3
  local out
  out=$(PGPASSWORD=$pw psql -wXAt "$conn" -c "select current_user||' ssl='||ssl||coalesce(' '||version,'') from pg_stat_ssl where pid=pg_backend_pid()" 2>&1 | tr '\n' ' ')
  printf '%-58s -> %s\n' "$label" "$out"
}

case "$1" in
setup)
  echo "--- versions"; sql "select version()"; openssl version
  echo "--- defaults"; sql "show password_encryption"; sql "show ssl"; sql "show md5_password_warnings" 2>&1
  echo "--- throwaway certificates (inside the container only, /certs)"
  mkdir -p /certs && cd /certs
  openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj "/CN=c1-lab-ca" -keyout ca.key -out ca.crt 2>/dev/null
  openssl req -newkey rsa:2048 -nodes -subj "/CN=pg-server" -keyout server.key -out server.csr 2>/dev/null
  openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 2 -out server.crt 2>/dev/null
  openssl req -newkey rsa:2048 -nodes -subj "/CN=alice" -keyout alice.key -out alice.csr 2>/dev/null
  openssl x509 -req -in alice.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 2 -out alice.crt 2>/dev/null
  chown postgres:postgres server.key server.crt ca.crt && chmod 600 server.key alice.key ca.key
  openssl x509 -in server.crt -noout -subject -issuer; openssl x509 -in alice.crt -noout -subject
  sql "alter system set ssl_cert_file='/certs/server.crt'"; sql "alter system set ssl_key_file='/certs/server.key'"
  sql "alter system set ssl_ca_file='/certs/ca.crt'"; sql "alter system set ssl=on"; sql "select pg_reload_conf()"; sleep 1
  sql "show ssl"
  echo "--- roles"
  sql "create role alice login password 'alice-pw'"; sql "create role bob login password 'bob-pw'"
  admin "-c \"set password_encryption='md5'\" -c \"create role carol login password 'carol-pw'\""
  hashes
  ;;
hba)
  echo "=== H1 broad scram line first, bob reject second"
  write_hba "host all all all scram-sha-256" "host all bob all reject"; rules
  try "bob, correct password" bob-pw "host=127.0.0.1 user=bob dbname=postgres sslmode=disable"
  echo "=== H2 bob reject first, broad line second"
  write_hba "host all bob all reject" "host all all all scram-sha-256"; rules
  try "bob, correct password" bob-pw "host=127.0.0.1 user=bob dbname=postgres sslmode=disable"
  try "alice, correct password" alice-pw "host=127.0.0.1 user=alice dbname=postgres sslmode=disable"
  echo "=== H3 no fall-through: a failed password does not try the next line"
  write_hba "host all alice all scram-sha-256" "host all alice all trust"; rules
  try "alice, wrong password (trust line below)" wrong "host=127.0.0.1 user=alice dbname=postgres sslmode=disable"
  echo "=== H4 no line matches"
  write_hba "host all alice 10.0.0.0/8 scram-sha-256"; rules
  try "alice from 127.0.0.1" alice-pw "host=127.0.0.1 user=alice dbname=postgres sslmode=disable"
  ;;
md5)
  echo "=== M1 method scram-sha-256: alice (SCRAM hash) and carol (MD5 hash)"
  write_hba "host all all all scram-sha-256"
  try "alice" alice-pw "host=127.0.0.1 user=alice dbname=postgres sslmode=disable"
  try "carol" carol-pw "host=127.0.0.1 user=carol dbname=postgres sslmode=disable"
  echo "=== M2 method md5: both"
  write_hba "host all all all md5"
  try "alice (SCRAM hash, md5 line)" alice-pw "host=127.0.0.1 user=alice dbname=postgres sslmode=disable"
  try "carol (MD5 hash, md5 line)" carol-pw "host=127.0.0.1 user=carol dbname=postgres sslmode=disable"
  echo "=== M3 which exchange ran: alice on the md5 line with a client that allows only SCRAM"
  try "alice, require_auth=scram-sha-256" alice-pw "host=127.0.0.1 user=alice dbname=postgres sslmode=disable require_auth=scram-sha-256"
  try "carol, require_auth=scram-sha-256" carol-pw "host=127.0.0.1 user=carol dbname=postgres sslmode=disable require_auth=scram-sha-256"
  try "carol, require_auth=md5" carol-pw "host=127.0.0.1 user=carol dbname=postgres sslmode=disable require_auth=md5"
  echo "=== M4 migrate carol: password_encryption=scram-sha-256, set the password again, scram line"
  sql "alter role carol password 'carol-pw'"
  hashes
  write_hba "host all all all scram-sha-256"
  try "carol after reset" carol-pw "host=127.0.0.1 user=carol dbname=postgres sslmode=disable"
  ;;
ssl)
  write_hba "host all all all scram-sha-256"
  C="user=alice dbname=postgres"
  echo "=== S1 server ssl=on, certificate CN=pg-server signed by c1-lab-ca; client has no ~/.postgresql/root.crt"
  ls ~/.postgresql 2>&1
  for m in disable allow prefer require verify-ca verify-full; do try "host=pg-server sslmode=$m" alice-pw "host=pg-server $C sslmode=$m"; done
  try "host=pg-server (no sslmode: default)" alice-pw "host=pg-server $C"
  echo "=== S2 with sslrootcert=/certs/ca.crt"
  for m in require verify-ca verify-full; do try "host=pg-server sslmode=$m +rootcert" alice-pw "host=pg-server $C sslmode=$m sslrootcert=/certs/ca.crt"; done
  try "host=localhost sslmode=verify-ca +rootcert" alice-pw "host=localhost $C sslmode=verify-ca sslrootcert=/certs/ca.crt"
  try "host=localhost sslmode=verify-full +rootcert" alice-pw "host=localhost $C sslmode=verify-full sslrootcert=/certs/ca.crt"
  echo "=== S3 a root.crt in the default location turns require into verify-ca"
  mkdir -p ~/.postgresql && cp /certs/server.crt ~/.postgresql/root.crt
  try "host=pg-server sslmode=require, root.crt = wrong cert" alice-pw "host=pg-server $C sslmode=require"
  rm -rf ~/.postgresql
  echo "=== S4 hostssl only: a client with sslmode=disable"
  write_hba "hostssl all all all scram-sha-256"
  try "sslmode=disable" alice-pw "host=pg-server $C sslmode=disable"
  try "sslmode=prefer" alice-pw "host=pg-server $C sslmode=prefer"
  echo "=== S5 server ssl=off (downgrade): prefer and require"
  write_hba "host all all all scram-sha-256"
  sql "alter system set ssl=off"; sql "select pg_reload_conf()" >/dev/null; sleep 1; sql "show ssl"
  try "sslmode=prefer" alice-pw "host=pg-server $C sslmode=prefer"
  try "sslmode=require" alice-pw "host=pg-server $C sslmode=require"
  sql "alter system set ssl=on"; sql "select pg_reload_conf()" >/dev/null; sleep 1; sql "show ssl"
  ;;
clientcert)
  C="dbname=postgres sslmode=verify-full sslrootcert=/certs/ca.crt host=pg-server"
  K="sslcert=/certs/alice.crt sslkey=/certs/alice.key"
  echo "=== K1 method cert (client certificate CN=alice)"
  write_hba "hostssl all all all cert"; rules
  try "alice with cert" none "$C user=alice $K"
  try "bob with alice's cert" none "$C user=bob $K"
  try "alice without a cert" none "$C user=alice"
  echo "=== K2 scram-sha-256 clientcert=verify-full: certificate and password"
  write_hba "hostssl all all all scram-sha-256 clientcert=verify-full"; rules
  try "alice with cert, right password" alice-pw "$C user=alice $K"
  try "alice with cert, wrong password" wrong "$C user=alice $K"
  try "bob with alice's cert, right password" bob-pw "$C user=bob $K"
  echo "=== K3 scram-sha-256 clientcert=verify-ca: any trusted certificate"
  write_hba "hostssl all all all scram-sha-256 clientcert=verify-ca"; rules
  try "bob with alice's cert, right password" bob-pw "$C user=bob $K"
  try "bob without a cert" bob-pw "$C user=bob"
  ;;
reload)
  echo "=== R1 a file with an error (its line 2 would reject alice): view, reload, log in"
  write_hba "host all all all scram-sha-256"
  printf '%s\n' "local all postgres trust" "host all alice all reject" "host all bob all bogus_method" "host all all all scram-sha-256" > "$HBA"
  echo "pg_hba_file_rules before the reload (reads the file on disk):"; rules
  sql "select pg_reload_conf()"; sleep 1
  try "alice after reload of the broken file" alice-pw "host=127.0.0.1 user=alice dbname=postgres sslmode=disable"
  echo "=== R2 remove the bad line, view, reload"
  printf '%s\n' "local all postgres trust" "host all alice all reject" "host all all all scram-sha-256" > "$HBA"
  rules; sql "select pg_reload_conf()"; sleep 1
  try "alice after reload of the fixed file" alice-pw "host=127.0.0.1 user=alice dbname=postgres sslmode=disable"
  ;;
oauth)
  echo "=== O1 an oauth line with no validator library configured"
  sql "show oauth_validator_libraries"
  printf '%s\n' "local all postgres trust" "hostssl all all all oauth issuer=https://issuer.invalid scope=openid" "host all all all scram-sha-256" > "$HBA"
  rules
  echo "=== O2 an oauth line without scope"
  printf '%s\n' "local all postgres trust" "hostssl all all all oauth issuer=https://issuer.invalid" > "$HBA"
  rules
  write_hba "host all all all scram-sha-256"
  ;;
esac
