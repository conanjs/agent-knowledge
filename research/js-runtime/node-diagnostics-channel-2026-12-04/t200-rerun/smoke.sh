#!/usr/bin/env bash
# T-202 smoke step: the local image starts under the same limits, in a named container without --rm.
# Run from this folder in Git Bash: ./smoke.sh > out/smoke.txt 2>&1
set -u
IMG=node:24.22.1-bookworm-slim
echo "# smoke, run at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC)"
echo "image: $(docker image inspect "$IMG" --format '{{.Id}} {{json .RepoDigests}}')"
echo "docker: $(docker version --format 'server {{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}, client {{.Client.Version}}')"
echo "host: $(docker info --format 'kernel {{.KernelVersion}}, {{.OperatingSystem}}, cgroup v{{.CgroupVersion}}')"
echo '$ docker run --name t202-smoke --network none --memory=128m --memory-swap=128m '"$IMG"' node -e "console.log(process.version)"'
docker run --name t202-smoke --network none --memory=128m --memory-swap=128m "$IMG" node -e "console.log(process.version)"
echo "exit: $?"
echo '$ docker inspect -f "{{.State.OOMKilled}} {{.State.ExitCode}}" t202-smoke'
docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}' t202-smoke
echo '$ docker inspect -f "{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.HostConfig.NetworkMode}} {{.HostConfig.AutoRemove}}" t202-smoke'
docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.HostConfig.NetworkMode}} {{.HostConfig.AutoRemove}}' t202-smoke
docker rm t202-smoke
