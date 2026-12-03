#!/usr/bin/env bash
# Container side of the JDK 21 -> 25 upgrade lab, run from a host shell with a local Docker engine:
#   1. run.sh inside the image (no network), outputs under <work-dir>/run/;
#   2. cases that need container limits or root inside the container: collector and heap ergonomics,
#      the CompletableFuture default executor under --cpus, the default time zone when /etc/localtime
#      and /etc/timezone disagree, and jlink after conf/security/java.security was edited.
# Usage: bash container.sh <image-ref> <new-work-dir>
#   Git Bash on Windows: host paths go through cygpath -m; container paths stay as written.
set -uo pipefail
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
img=$1
work=$2
here=$(cd "$(dirname "$0")" && pwd)
host() { if command -v cygpath > /dev/null 2>&1; then cygpath -m "$1"; else printf '%s\n' "$1"; fi; }
if [[ -e $work ]]; then echo "work dir $work must not exist" >&2; exit 2; fi
mkdir -p "$work" && cd "$work" || exit 2
work=$PWD
tag=$(docker run --rm --network none "$img" sh -c 'java -XshowSettings:properties -version 2>&1' | sed -n 's/^ *java.specification.version = //p' | tr -d '\r')
names=()
cleanup() { for n in "${names[@]}"; do docker rm -f "$n" > /dev/null 2>&1; done; }
trap cleanup EXIT
# drun <case> <docker run options and command...>: a named, removed-on-exit container
drun() {
  local n=r1203-b2-t115-$tag-$1; shift
  names+=("$n")
  docker run --rm --name "$n" "$@"
}

echo "== image"
{
  docker image inspect --format '{{index .RepoDigests 0}}' "$img"
  docker version --format 'Docker server {{.Server.Version}}'
  docker info --format 'Kernel {{.KernelVersion}} cgroup v{{.CgroupVersion}} CPUs {{.NCPU}} MemTotal {{.MemTotal}}'
} > c00-image.txt

echo "== run.sh inside the container"
drun run --network none -v "$(host "$here/.."):/src:ro" -v "$(host "$work"):/work" "$img" \
  bash /src/upgrade-21-to-25/run.sh /opt/java/openjdk/bin /work/run > c01-run-log.txt 2>&1
app="$(host "$work/run/classes"):/app:ro"

echo "== collector and heap size chosen under container limits"
f=c02-ergonomics.txt
for lim in "1 1g" "2 1g" "2 2g" "4 4g"; do
  read -r c m <<< "$lim"
  echo "# --cpus=$c --memory=$m" >> $f
  drun ergo-$c-$m --network none --cpus=$c --memory=$m "$img" java -XX:+PrintFlagsFinal -version 2> /dev/null \
    | grep -E ' (UseSerialGC|UseG1GC|MaxHeapSize|ActiveProcessorCount) ' | tr -s ' ' >> $f
done
echo "# -XshowSettings:system with --cpus=2 --memory=1g" >> $f
drun settings --network none --cpus=2 --memory=1g "$img" java -XshowSettings:system -version >> $f 2>&1

echo "== CompletableFuture default executor under --cpus"
f=c03-cf.txt
for c in 1 2 4; do
  echo "# --cpus=$c" >> $f
  drun cf-$c --network none --cpus=$c -v "$app" "$img" java -cp /app UpgradeLab cf >> $f 2>&1
done

echo "== default time zone"
f=c04-tz.txt
echo "# image as built: /etc/localtime -> Etc/UTC, no /etc/timezone" >> $f
drun tz-plain --network none -v "$app" "$img" java -cp /app UpgradeLab tz default 2>&1 | grep 'tz default' >> $f
echo "# /etc/localtime -> Asia/Tokyo, /etc/timezone says Europe/Paris" >> $f
drun tz-mismatch --network none -v "$app" "$img" sh -c \
  'ln -sf /usr/share/zoneinfo/Asia/Tokyo /etc/localtime && echo Europe/Paris > /etc/timezone && java -cp /app UpgradeLab tz default' 2>&1 | grep 'tz default' >> $f
echo "# the same, plus TZ=America/New_York" >> $f
drun tz-env --network none -e TZ=America/New_York -v "$app" "$img" sh -c \
  'ln -sf /usr/share/zoneinfo/Asia/Tokyo /etc/localtime && echo Europe/Paris > /etc/timezone && java -cp /app UpgradeLab tz default' 2>&1 | grep 'tz default' >> $f

echo "== jlink after editing conf/security/java.security"
f=c05-jlink.txt
drun jlink-edited --network none "$img" sh -c \
  'echo "# local edit" >> /opt/java/openjdk/conf/security/java.security; jlink --add-modules java.base --output /tmp/rt; echo "exit=$?"' >> $f 2>&1

echo "done: $(ls c0*.txt | wc -l) files plus run/ in $work"
