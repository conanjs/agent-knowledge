#!/usr/bin/env bash
# Linux side of cross.sh: copies the JDK 21 directory of the JDK 21 image into a throwaway Docker volume,
# then runs cross.sh inside the JDK 25 image with that volume mounted at /jdk21 (no network).
# Usage: bash container-cross.sh <jdk21-image-ref> <jdk25-image-ref> <new-work-dir>
set -uo pipefail
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
img21=$1
img25=$2
work=$3
here=$(cd "$(dirname "$0")" && pwd)
host() { if command -v cygpath > /dev/null 2>&1; then cygpath -m "$1"; else printf '%s\n' "$1"; fi; }
if [[ -e $work ]]; then echo "work dir $work must not exist" >&2; exit 2; fi
mkdir -p "$work" && cd "$work" || exit 2
work=$PWD
vol=r1203-b2-t115-jdk21
cleanup() {
  docker rm -f r1203-b2-t115-copy21 r1203-b2-t115-cross > /dev/null 2>&1
  docker volume rm "$vol" > /dev/null 2>&1
}
trap cleanup EXIT
docker volume create "$vol" > /dev/null
docker run --rm --name r1203-b2-t115-copy21 --network none -v "$vol:/jdk21" "$img21" cp -a /opt/java/openjdk/. /jdk21/
docker run --rm --name r1203-b2-t115-cross --network none -v "$vol:/jdk21:ro" -v "$(host "$here/.."):/src:ro" \
  -v "$(host "$work"):/work" "$img25" bash /src/upgrade-21-to-25/cross.sh /jdk21/bin /opt/java/openjdk/bin /work/cross
