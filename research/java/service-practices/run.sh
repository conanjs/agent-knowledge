#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
# Git Bash or MSYS2 on Windows: docker and curl are Windows programs. Give them Windows paths (cygpath -m prints
# D:/x/y) and turn off MSYS's argument conversion, which would rewrite "$here:/src:ro" as a list of paths.
if command -v cygpath >/dev/null 2>&1; then
  export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
  hostpath() { cygpath -m "$1"; }
else
  hostpath() { printf '%s\n' "$1"; }
fi
mode=${1:-all}
case "$mode" in core|jdbc|all) ;; *) echo "usage: bash run.sh [core|jdbc|all]" >&2; exit 2 ;; esac
jdk=eclipse-temurin:21-jdk@sha256:8ad118b146aa92da815b576441acd6b42b38236797ad0b6edc8c200b85bb0734
pg=postgres:18@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328

if [[ $mode != jdbc ]]; then
  docker run --rm --network none -v "$(hostpath "$here"):/src:ro" "$jdk" sh -ec '
    java --version
    javac --release 21 -d /tmp /src/PracticesLab.java /src/LanguageLab.java /src/PagingLab.java /src/AsyncLab.java
    java -cp /tmp LanguageLab
    java -cp /tmp PagingLab
    java -cp /tmp AsyncLab
    java -cp /tmp PracticesLab /tmp/work.jfr
    jfr summary /tmp/work.jfr | grep lab.LookupWork
  '
fi
[[ $mode != core ]] || exit 0

tmp=$(mktemp -d)
cid=
cleanup() {
  if [[ -n $cid ]]; then docker rm -fv "$cid" >/dev/null; fi
  rm -f "$tmp/driver.jar"
  rmdir "$tmp"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
curl -fsSL --connect-timeout 8 --max-time 60 -o "$(hostpath "$tmp")/driver.jar" \
  https://repo.maven.apache.org/maven2/org/postgresql/postgresql/42.7.8/postgresql-42.7.8.jar
cid=$(docker run --rm -d --network none -e POSTGRES_DB=practices -e POSTGRES_HOST_AUTH_METHOD=trust \
  "$pg" -c listen_addresses=127.0.0.1)
for ((i=0;i<100;i++)); do
  if docker exec "$cid" pg_isready -qh 127.0.0.1 -d practices; then break; fi
  sleep 0.2
done
docker exec "$cid" psql -X -h 127.0.0.1 -U postgres -d practices -v ON_ERROR_STOP=1 \
  -c 'CREATE ROLE lab_app LOGIN; GRANT CREATE ON SCHEMA public TO lab_app'
# Share only the disposable server's loopback, not a host port or a company network.
docker run --rm --network "container:$cid" -v "$(hostpath "$here"):/src:ro" \
  -v "$(hostpath "$tmp")/driver.jar:/deps/driver.jar:ro" "$jdk" sh -ec '
  echo "2a32a9dcbc42d67a50ad3a0de5efd102c8d2be46720045f2cbd6689f160ab7c7  /deps/driver.jar" | sha256sum -c -
  javac --release 21 -d /tmp /src/JdbcBoundaryLab.java
  java -cp /tmp:/deps/driver.jar JdbcBoundaryLab
'
