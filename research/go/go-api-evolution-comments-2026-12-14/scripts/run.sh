#!/bin/sh
# Entry point inside the container. Writes only under /tmp/work; /lab is read-only.
set -u
mkdir -p /tmp/work
echo "start $(date -u +%Y-%m-%dT%H:%M:%SZ)"
case "${1:-all}" in
modules) sh /lab/scripts/run-modules.sh ;;
comments) sh /lab/scripts/run-comments.sh ;;
repro) sh /lab/scripts/run-repro.sh ;;
all) sh /lab/scripts/run-modules.sh; sh /lab/scripts/run-comments.sh; sh /lab/scripts/run-repro.sh ;;
esac
echo "end $(date -u +%Y-%m-%dT%H:%M:%SZ)"
