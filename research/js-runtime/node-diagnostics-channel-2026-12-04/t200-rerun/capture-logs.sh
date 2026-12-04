#!/usr/bin/env bash
# T-202: the docker logs capture, run by hand after ./run-oom.sh and before ./rm-containers.sh
# (added to the repo afterwards, with the same commands). Writes out/<case>.docker-logs.txt.
for c in m03 m02; do
  { echo "\$ docker logs t202-$c (stdout and stderr)"; docker logs t202-$c 2>&1; echo "lines: $(docker logs t202-$c 2>&1 | wc -l)"; } > out/$c.docker-logs.txt 2>&1
done
