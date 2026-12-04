#!/usr/bin/env bash
# T-205 smoke step: image and versions, a named container under the 128 MiB limits, and the cp-channels case on the host.
# Run from this folder in Git Bash: ./smoke.sh > out/smoke.txt 2>&1
set -u
IMG=node:24.22.1-bookworm-slim
echo "# smoke, run at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC)"
echo "image: $(docker image inspect "$IMG" --format '{{.Id}} {{json .RepoDigests}}')"
echo "docker: $(docker version --format 'server {{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}, client {{.Client.Version}}')"
echo "host: $(docker info --format 'kernel {{.KernelVersion}}, {{.OperatingSystem}}, cgroup v{{.CgroupVersion}}')"
echo '$ docker run --name t205-smoke --network none --memory=128m --memory-swap=128m '"$IMG"' node -e "console.log(process.version)"'
docker run --name t205-smoke --network none --memory=128m --memory-swap=128m "$IMG" node -e "console.log(process.version)"
echo "exit: $?"
docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}} | {{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.HostConfig.NetworkMode}} {{.HostConfig.AutoRemove}}' t205-smoke
docker rm t205-smoke
echo "host node: $(node --version)"
