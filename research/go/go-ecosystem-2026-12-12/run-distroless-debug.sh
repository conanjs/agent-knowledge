#!/usr/bin/env bash
# Distroless :debug follow-up (2026-12-13) for knowledge/go/runtime/running-go-in-containers.md.
# Runs on the host with the Docker CLI (bash, tar). Needs golang:1.27.4 and the four
# distroless base images (:latest, :nonroot, :debug, :debug-nonroot) already pulled
# (see README.md). Builds the four distroless stages of containerlab/Dockerfile with
# --pull=false --network none, compares :debug with :latest/:nonroot, uses the busybox
# shell, and removes the four images it built. All runs use --network none.
# Output: out/distroless-debug.txt
set -u
cd "$(dirname "$0")"
export MSYS_NO_PATHCONV=1
OUT=out/distroless-debug.txt
D=gcr.io/distroless/static-debian13
TAG=2026-12-13
IMGS="golab-distroless:$TAG golab-distroless-nonroot:$TAG golab-distroless-debug:$TAG golab-distroless-debug-nonroot:$TAG"

exec > >(tr -d '\r' | tee "$OUT") 2>&1
echo "# go-ecosystem-2026-12-12: distroless :debug follow-up"
echo "# command: bash run-distroless-debug.sh"
echo "# modules: none (containerlab is standard library only)"
echo "# date: $(date -u +%Y-%m-%d)"
echo "# docker: $(docker version --format 'client {{.Client.Version}}, engine {{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}')"
echo "# host: $(docker info --format '{{.OperatingSystem}}, cgroup v{{.CgroupVersion}}, {{.NCPU}} CPUs')"
echo "# builder image: golang:1.27.4 ($(docker run --rm --network none golang:1.27.4 go version))"
for t in latest nonroot debug debug-nonroot; do echo "# base image: $D:$t $(docker image inspect --format '{{index .RepoDigests 0}} {{.Os}}/{{.Architecture}}' $D:$t | sed 's/.*@//')"; done
echo

echo "## 1. Build: docker build --pull=false --network none --target distroless|distroless-nonroot|distroless-debug|distroless-debug-nonroot"
for t in distroless distroless-nonroot distroless-debug distroless-debug-nonroot; do
  docker build -q --pull=false --network none --target $t -t golab-$t:$TAG containerlab >/dev/null && echo "  built golab-$t:$TAG"
done
echo "image sizes (docker image inspect .Size):"
for i in $D:latest $D:nonroot $D:debug $D:debug-nonroot $IMGS; do printf '  %-44s %s bytes\n' "$i" "$(docker image inspect --format '{{.Size}}' $i)"; done
s() { docker image inspect --format '{{.Size}}' "$1"; }
echo "  difference :debug - :latest (bases):                 $(( $(s $D:debug) - $(s $D:latest) )) bytes"
echo "  difference :debug-nonroot - :nonroot (bases):        $(( $(s $D:debug-nonroot) - $(s $D:nonroot) )) bytes"
echo "  difference golab-distroless-debug - golab-distroless: $(( $(s golab-distroless-debug:$TAG) - $(s golab-distroless:$TAG) )) bytes"
echo "image config (User, WorkingDir, Entrypoint, Env):"
for i in $D:debug $D:debug-nonroot golab-distroless-debug:$TAG golab-distroless-debug-nonroot:$TAG; do
  printf '  %-44s User=%s WorkingDir=%s Entrypoint=%s Env=%s\n' "$i" "$(docker image inspect --format '{{json .Config.User}}' $i)" \
    "$(docker image inspect --format '{{json .Config.WorkingDir}}' $i)" "$(docker image inspect --format '{{json .Config.Entrypoint}}' $i)" \
    "$(docker image inspect --format '{{json .Config.Env}}' $i)"
done
echo

echo "## 2. Default user (the binary's info mode)"
for i in golab-distroless-debug:$TAG golab-distroless-debug-nonroot:$TAG; do
  echo "\$ docker run --rm --network none $i info"
  docker run --rm --network none $i info
  echo
done

echo "## 3. The busybox shell"
for i in golab-distroless-debug:$TAG golab-distroless-debug-nonroot:$TAG; do
  for sh in sh /busybox/sh /bin/sh; do
    echo "\$ docker run --rm --network none --entrypoint $sh $i -c 'echo hi; id'"
    docker run --rm --network none --entrypoint $sh $i -c 'echo hi; id' 2>&1 | sed 's/^/  /'
    echo "  exit=${PIPESTATUS[0]}"
  done
done
I=golab-distroless-debug-nonroot:$TAG
echo "\$ docker run --rm --network none --entrypoint sh $I -c 'which sh; ls -l /busybox/sh /busybox/busybox; busybox | head -1'"
docker run --rm --network none --entrypoint sh $I -c 'which sh; ls -l /busybox/sh /busybox/busybox; busybox | head -1' 2>&1 | sed 's/^/  /'
echo "\$ docker run --rm --network none --entrypoint sh $I -c 'busybox --list | wc -l'"
docker run --rm --network none --entrypoint sh $I -c 'busybox --list | wc -l' 2>&1 | sed 's/^/  /'
echo "applets (busybox --list, one line):"
docker run --rm --network none --entrypoint sh $I -c 'busybox --list | tr "\n" " "' 2>&1 | fold -s -w 100 | sed 's/^/  /'
echo
echo "\$ docker run --rm --network none --entrypoint sh $I -c 'ls /busybox | wc -l; find /busybox -type l | wc -l'"
docker run --rm --network none --entrypoint sh $I -c 'ls /busybox | wc -l; find /busybox -type l | wc -l' 2>&1 | sed 's/^/  /'
echo "applets compiled in but with no link in /busybox (so not found on PATH; run as 'busybox <applet>'):"
docker run --rm --network none --entrypoint sh $I -c 'for a in $(busybox --list); do [ -e "/busybox/$a" ] || printf "%s " "$a"; done; echo' 2>&1 | sed 's/^/  /'
echo "common debugging tools: compiled in (busybox --list) / on PATH (which)"
for a in wget nslookup nc ping ps top netstat ip vi less tar env cat ls id curl strace; do
  printf '  %-9s %s\n' "$a" "$(docker run --rm --network none --entrypoint sh $I -c "busybox --list | grep -qx $a && printf 'compiled-in=yes ' || printf 'compiled-in=no '; which $a >/dev/null && echo on-PATH=yes || echo on-PATH=no")"
done
echo

echo "## 4. File system: :debug-nonroot compared with :nonroot (docker create, then docker export | tar)"
TMP=$(mktemp -d)
for t in nonroot debug-nonroot; do
  c=$(docker create $D:$t /none); docker export "$c" > "$TMP/$t.tar"; docker rm "$c" >/dev/null
  echo "entries in $D:$t: $(tar -tf "$TMP/$t.tar" | wc -l)"
done
echo "entries only in :debug-nonroot, by top-level directory:"
comm -13 <(tar -tf "$TMP/nonroot.tar" | sort) <(tar -tf "$TMP/debug-nonroot.tar" | sort) | cut -d/ -f1 | sort | uniq -c | sed 's/^ */  /'
echo "entries only in :nonroot: $(comm -23 <(tar -tf "$TMP/nonroot.tar" | sort) <(tar -tf "$TMP/debug-nonroot.tar" | sort) | wc -l)"
cmp -s <(tar -xOf "$TMP/nonroot.tar" etc/passwd) <(tar -xOf "$TMP/debug-nonroot.tar" etc/passwd) && echo "etc/passwd: identical" || echo "etc/passwd: differs"
rm -rf "$TMP"
echo

echo "## 5. A typical debugging session: the service runs as PID 1, a shell joins it with docker exec"
c=$(docker run -d --network none $I)
sleep 2
for cmd in 'id' 'ps' 'wget -q -O- -S http://127.0.0.1:8080/readyz 2>&1; echo' 'ls /etc/ssl/certs' 'ls /usr/share/zoneinfo | head -3' 'nslookup example.com; echo "exit=$?"' 'busybox nslookup example.com; echo "exit=$?"'; do
  echo "\$ docker exec <c> sh -c '$cmd'"
  docker exec "$c" sh -c "$cmd" 2>&1 | sed 's/^/  /'
done
docker rm -f "$c" >/dev/null
echo

echo "## 6. Cleanup"
docker rmi $IMGS >/dev/null && echo "  removed the four golab-*:$TAG images; kept golang:1.27.4 and the four $D bases"
docker ps -a --filter ancestor=golab-distroless-debug:$TAG --filter ancestor=golab-distroless-debug-nonroot:$TAG --format '{{.Names}}' | wc -l | sed 's/^/  containers left from the lab: /'
