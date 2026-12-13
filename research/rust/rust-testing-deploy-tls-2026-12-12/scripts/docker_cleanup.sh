#!/usr/bin/env bash
# Removes what the 2026-12-13 scripts built or left behind: rlab-* images and volumes, stopped or
# running containers of those images and of redis:5.0 (testcontainers). Pulled base images stay.
set -u
for c in $(docker ps -aq --filter ancestor=redis:5.0); do docker rm -f "$c"; done
for i in $(docker image ls --format "{{.Repository}}:{{.Tag}}" | grep "^rlab-"); do
  for c in $(docker ps -aq --filter ancestor="$i"); do docker rm -f "$c"; done
  docker image rm "$i"
done
for v in $(docker volume ls -q | grep "^rlab-"); do docker volume rm "$v"; done
echo "left: $(docker image ls --format "{{.Repository}}" | grep -c "^rlab-") rlab images, $(docker volume ls -q | grep -c "^rlab-") rlab volumes"
