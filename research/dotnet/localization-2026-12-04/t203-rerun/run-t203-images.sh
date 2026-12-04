#!/usr/bin/env bash
# T-203, 2026-12-04, claim 3: which official .NET 10.0.12 runtime-deps images set invariant globalization.
# Run from Git Bash in this folder:  bash run-t203-images.sh > out/07-images.txt 2>&1
# 1. Config only (no layers): the linux/amd64 image config of each runtime-deps 10.0.12 variant, via
#    `docker buildx imagetools inspect`. Prints its DOTNET_* environment variables.
# 2. One pull: the Alpine 3.24 image by tag, then `docker image inspect` and a look for ICU libraries inside it.
set -u
REPO=mcr.microsoft.com/dotnet/runtime-deps
echo "date: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "docker client/server: $(docker version --format '{{.Client.Version}} / {{.Server.Version}}')"
echo
echo "== 1. image config of each 10.0.12 variant, linux/amd64 (config only, no layers pulled)"
for tag in 10.0.12 10.0.12-noble 10.0.12-noble-chiseled 10.0.12-noble-chiseled-extra \
           10.0.12-alpine3.24 10.0.12-alpine3.24-extra 10.0.12-azurelinux3.0 \
           10.0.12-azurelinux3.0-distroless 10.0.12-azurelinux3.0-distroless-extra; do
  digest=$(docker buildx imagetools inspect "$REPO:$tag" --format '{{json .Manifest.Digest}}' 2>&1)
  envs=$(docker buildx imagetools inspect "$REPO:$tag" --format '{{json (index .Image "linux/amd64").Config.Env}}' 2>&1)
  echo "$tag  index digest $digest"
  echo "   Env: $envs"
done
echo
TAG=10.0.12-alpine3.24
echo "== 2. docker pull $REPO:$TAG (linux/amd64)"
docker pull --platform linux/amd64 "$REPO:$TAG"
echo "exit $?"
echo "-- docker image inspect"
docker image inspect "$REPO:$TAG" --format 'Id={{.Id}}
RepoDigests={{json .RepoDigests}}
Os/Arch={{.Os}}/{{.Architecture}} Created={{.Created}} Size={{.Size}}
Env={{json .Config.Env}}'
echo "-- DOTNET_SYSTEM_GLOBALIZATION_INVARIANT inside a container, and ICU libraries (libicu*) in the image"
MSYS_NO_PATHCONV=1 docker run --rm --name t203n-alpine-icu --network none "$REPO:$TAG" \
  sh -c 'echo "DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=$DOTNET_SYSTEM_GLOBALIZATION_INVARIANT"; cat /etc/alpine-release; n=$(find / -xdev -name "libicu*" 2>/dev/null | wc -l); echo "libicu* files: $n"; apk info 2>/dev/null | grep -i icu || echo "apk: no package named *icu*"'
echo "exit $?"
