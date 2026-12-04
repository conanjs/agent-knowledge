#!/usr/bin/env bash
# Remove the T-205 heap containers after their outputs are committed.
docker ps -a --filter name=t205- --format '{{.Names}}' | xargs -r docker rm
