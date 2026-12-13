#!/usr/bin/env bash
# Distroless follow-up (2026-12-13) for knowledge/go/runtime/running-go-in-containers.md.
# Runs on the host with the Docker CLI (bash, tar). Needs golang:1.27.4 and the two
# distroless base images already pulled (see README.md). Builds the four final stages
# of containerlab/Dockerfile with --pull=false --network none, compares them, inspects
# the distroless file system, and removes the four images it built.
# Output: out/distroless.txt
set -u
cd "$(dirname "$0")"
export MSYS_NO_PATHCONV=1
OUT=out/distroless.txt
D=gcr.io/distroless/static-debian13
TAG=2026-12-13
IMGS="golab-minimal:$TAG golab-hardened:$TAG golab-distroless:$TAG golab-distroless-nonroot:$TAG"

exec > >(tr -d '\r' | tee "$OUT") 2>&1
echo "# go-ecosystem-2026-12-12: distroless follow-up"
echo "# command: bash run-distroless.sh"
echo "# modules: none (containerlab is standard library only)"
echo "# date: $(date -u +%Y-%m-%d)"
echo "# docker: $(docker version --format 'client {{.Client.Version}}, engine {{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}')"
echo "# host: $(docker info --format '{{.OperatingSystem}}, cgroup v{{.CgroupVersion}}, {{.NCPU}} CPUs')"
echo "# builder image: golang:1.27.4 ($(docker run --rm --network none golang:1.27.4 go version))"
for t in latest nonroot; do echo "# base image: $D:$t $(docker image inspect --format '{{index .RepoDigests 0}}' $D:$t | sed 's/.*@//')"; done
echo

echo "## 1. Build: docker build --pull=false --network none --target minimal|hardened|distroless|distroless-nonroot"
for t in minimal hardened distroless distroless-nonroot; do
  docker build -q --pull=false --network none --target $t -t golab-$t:$TAG containerlab >/dev/null && echo "  built golab-$t:$TAG"
done
echo "image sizes (docker image inspect .Size):"
for i in golang:1.27.4 $D:latest $D:nonroot $IMGS; do printf '  %-44s %s bytes\n' "$i" "$(docker image inspect --format '{{.Size}}' $i)"; done
echo "image config (User, WorkingDir, Env):"
for i in $D:latest $D:nonroot $IMGS; do
  printf '  %-44s User=%s WorkingDir=%s Env=%s\n' "$i" "$(docker image inspect --format '{{json .Config.User}}' $i)" \
    "$(docker image inspect --format '{{json .Config.WorkingDir}}' $i)" "$(docker image inspect --format '{{json .Config.Env}}' $i)"
done
echo

echo "## 2. What the process sees (the plain binary: no timetzdata, nothing copied but /app)"
for i in golab-distroless:$TAG golab-distroless-nonroot:$TAG; do
  echo "\$ docker run --rm --network none $i info"
  docker run --rm --network none $i info
  echo
done

echo "## 3. No shell"
for i in golab-distroless:$TAG golab-distroless-nonroot:$TAG; do
  for sh in sh /bin/sh /busybox/sh; do
    echo "\$ docker run --rm --network none --entrypoint $sh $i -c 'echo hi'"
    docker run --rm --network none --entrypoint $sh $i -c 'echo hi' 2>&1 | sed 's/^/  /'
    echo "  exit=${PIPESTATUS[0]}"
  done
done
echo

echo "## 4. File system of $D:nonroot (docker create, then docker export | tar)"
TMP=$(mktemp -d)
c=$(docker create $D:nonroot /none)
docker export "$c" > "$TMP/nonroot.tar"
docker rm "$c" >/dev/null
echo "entries in the image: $(tar -tf "$TMP/nonroot.tar" | wc -l)"
echo "regular files (not directories or links): $(tar -tvf "$TMP/nonroot.tar" | grep -c '^-')"
echo "files under bin/, sbin/, usr/bin/, usr/sbin/: $(tar -tf "$TMP/nonroot.tar" | grep -E '^(usr/)?s?bin/.+[^/]$' | wc -l)"
echo "zoneinfo files under usr/share/zoneinfo/: $(tar -tvf "$TMP/nonroot.tar" usr/share/zoneinfo 2>/dev/null | grep -c '^-')"
echo "usr/share/zoneinfo/America/New_York: $(tar -tf "$TMP/nonroot.tar" | grep -c '^usr/share/zoneinfo/America/New_York$') entry"
echo "--- etc/passwd"; tar -xOf "$TMP/nonroot.tar" etc/passwd
echo "--- etc/group"; tar -xOf "$TMP/nonroot.tar" etc/group
echo "--- etc/os-release is a link to usr/lib/os-release (PRETTY_NAME, NAME, VERSION_ID); etc/debian_version"; tar -xOf "$TMP/nonroot.tar" usr/lib/os-release | grep -E "^(PRETTY_NAME|NAME|VERSION_ID)="; tar -xOf "$TMP/nonroot.tar" etc/debian_version
echo "--- etc/ssl/certs/ and the bundle"
tar -tf "$TMP/nonroot.tar" | grep '^etc/ssl/certs/' | sed 's/^/  /'
echo "  certificates in etc/ssl/certs/ca-certificates.crt: $(tar -xOf "$TMP/nonroot.tar" etc/ssl/certs/ca-certificates.crt | grep -c 'BEGIN CERTIFICATE')"
echo "--- tmp/ and home/ (mode, owner)"
tar -tvf "$TMP/nonroot.tar" | grep -E ' (tmp|home|home/nonroot|root)/$' | awk '{print "  "$1, $2, $NF}'
echo "--- $D:latest compared with :nonroot"
c=$(docker create $D:latest /none)
docker export "$c" > "$TMP/latest.tar"
docker rm "$c" >/dev/null
echo "entries: $(tar -tf "$TMP/latest.tar" | wc -l)"
cmp -s <(tar -xOf "$TMP/latest.tar" etc/passwd) <(tar -xOf "$TMP/nonroot.tar" etc/passwd) && echo "etc/passwd: identical" || echo "etc/passwd: differs"
cmp -s <(tar -tf "$TMP/latest.tar" | sort) <(tar -tf "$TMP/nonroot.tar" | sort) && echo "file list: identical" || echo "file list: differs"
rm -rf "$TMP"
echo

echo "## 5. Cleanup"
docker rmi $IMGS >/dev/null && echo "  removed the four golab-*:$TAG images; kept golang:1.27.4, $D:latest and $D:nonroot"
docker ps -a --filter ancestor=golab-distroless:$TAG --filter ancestor=golab-distroless-nonroot:$TAG --format '{{.Names}}' | wc -l | sed 's/^/  containers left from the lab: /'
