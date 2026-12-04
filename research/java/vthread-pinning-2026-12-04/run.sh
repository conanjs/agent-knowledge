#!/usr/bin/env bash
# T-97 lab: detecting virtual-thread pinning on JDK 21 and JDK 25. Run from this folder in Git Bash with Docker.
# Expected run time: about 1 minute. Containers are named t97-jdk21 / t97-jdk25 and removed by --rm.
set -uo pipefail
export MSYS_NO_PATHCONV=1
HERE="$(pwd -W 2>/dev/null || pwd)"
rm -rf out; mkdir -p out
{ echo "date (UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)"; docker version --format 'docker client {{.Client.Version}}, server {{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'
  for i in eclipse-temurin:21-jdk eclipse-temurin:25-jdk; do docker image inspect $i --format "image $i {{index .RepoDigests 0}} size={{.Size}} created={{.Created}}"; done
} > out/env.txt 2>&1
for j in 21 25; do
  docker run --rm --name t97-jdk$j -v "$HERE:/lab:ro" -v "$HERE/out:/out" eclipse-temurin:$j-jdk bash /lab/probe.sh jdk$j
  echo "probe.sh jdk$j exit $?" >> out/env.txt
done
echo "done: $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> out/env.txt
