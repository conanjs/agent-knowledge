#!/usr/bin/env bash
# The JDBC part of research/java/service-practices/run.sh with the JDK image as a parameter, so the same
# JdbcBoundaryLab runs on JDK 21 and JDK 25 against the same throwaway PostgreSQL 18 (no network, no host
# port, non-superuser role). The pgJDBC jar is downloaded from Maven Central and its SHA-256 checked.
# Usage: bash fixtures-jdbc.sh <jdk-image-ref>
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
if command -v cygpath > /dev/null 2>&1; then
  export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
  hostpath() { cygpath -m "$1"; }
else
  hostpath() { printf '%s\n' "$1"; }
fi
jdk=$1
pg=postgres:18@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328
sp=$here/../service-practices
tmp=$(mktemp -d)
cid=
cleanup() {
  if [[ -n $cid ]]; then docker rm -fv "$cid" > /dev/null; fi
  rm -f "$tmp/driver.jar"
  rmdir "$tmp"
}
trap cleanup EXIT
curl -fsSL --connect-timeout 8 --max-time 60 -o "$(hostpath "$tmp")/driver.jar" \
  https://repo.maven.apache.org/maven2/org/postgresql/postgresql/42.7.8/postgresql-42.7.8.jar
cid=$(docker run --rm -d --name "r1203-b2-t115-pg-$$" --network none -e POSTGRES_DB=practices \
  -e POSTGRES_HOST_AUTH_METHOD=trust "$pg" -c listen_addresses=127.0.0.1)
for ((i = 0; i < 100; i++)); do
  if docker exec "$cid" pg_isready -qh 127.0.0.1 -d practices; then break; fi
  sleep 0.2
done
docker exec "$cid" psql -X -h 127.0.0.1 -U postgres -d practices -v ON_ERROR_STOP=1 \
  -c 'CREATE ROLE lab_app LOGIN; GRANT CREATE ON SCHEMA public TO lab_app'
docker run --rm --name "r1203-b2-t115-jdbc-$$" --network "container:$cid" -v "$(hostpath "$sp"):/src:ro" \
  -v "$(hostpath "$tmp")/driver.jar:/deps/driver.jar:ro" "$jdk" sh -ec '
  echo "2a32a9dcbc42d67a50ad3a0de5efd102c8d2be46720045f2cbd6689f160ab7c7  /deps/driver.jar" | sha256sum -c -
  java -version 2>&1 | head -1
  javac --release 21 -d /tmp /src/JdbcBoundaryLab.java
  java -cp /tmp:/deps/driver.jar JdbcBoundaryLab
'
