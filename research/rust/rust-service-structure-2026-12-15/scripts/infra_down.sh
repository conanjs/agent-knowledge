#!/usr/bin/env bash
# Removes every container, network and volume whose name starts with rsvc-.
set -u
ids=$(docker ps -aq --filter name=rsvc-); [ -n "$ids" ] && docker rm -f -v $ids >/dev/null
nets=$(docker network ls -q --filter name=rsvc-); [ -n "$nets" ] && docker network rm $nets >/dev/null
vols=$(docker volume ls -q --filter name=rsvc-); [ -n "$vols" ] && docker volume rm $vols >/dev/null
echo "left over: $(docker ps -a --filter name=rsvc- --format '{{.Names}}' | wc -l) container(s), $(docker network ls --filter name=rsvc- -q | wc -l) network(s), $(docker volume ls --filter name=rsvc- -q | wc -l) volume(s)"
