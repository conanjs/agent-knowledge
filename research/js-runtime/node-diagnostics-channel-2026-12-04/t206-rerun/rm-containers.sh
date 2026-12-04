#!/usr/bin/env bash
# Records the ID and State of every kept t206j-* container (to match the kernel log's memcg paths), then removes them.
# Run from this folder in Git Bash after the outputs are saved: ./rm-containers.sh > out/rm-containers.txt 2>&1
set -u
echo "# t206j-* containers, read at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC)"
for n in $(docker ps -a --filter name=t206j- --format '{{.Names}}' | sort); do
  docker inspect -f '{{.Name}} {{.Id}} OOMKilled={{.State.OOMKilled}} ExitCode={{.State.ExitCode}} FinishedAt={{.State.FinishedAt}}' "$n"
done
echo "\$ docker rm (each)"
for n in $(docker ps -a --filter name=t206j- --format '{{.Names}}' | sort); do docker rm "$n"; done
echo "left: $(docker ps -a --filter name=t206j- --format '{{.Names}}' | wc -l)"
