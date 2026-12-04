#!/usr/bin/env bash
# T-205: the oom.js case of ../run-oom-container.sh under --memory=128m --memory-swap=128m with several heap limits,
# in named containers WITHOUT --rm (as ../t200-rerun/run-oom.sh), so docker inspect can read State.OOMKilled.
# Run from this folder in Git Bash: ./run-heap.sh <run label> <heap MiB>...   e.g. ./run-heap.sh r1 64 96 112 120
# Writes out/h<MiB>-<run>.*.txt; containers are kept until ./rm-containers.sh.
set -u
IMG=node:24.22.1-bookworm-slim
LAB=$(cd .. && (pwd -W 2>/dev/null || pwd))     # the original lab folder, mounted as /lab
REL=t205-rerun/out
RUN=$1; shift
for mib in "$@"; do
  c=$(printf 'h%03d-%s' "$mib" "$RUN"); name="t205-$c"
  mkdir -p "out/reports-$c"
  {
    echo "# $c, run at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC), image $IMG"
    echo "\$ docker run --name $name --network none --memory=128m --memory-swap=128m -v <lab>:/lab -w /lab/cases $IMG node --max-old-space-size=$mib --report-on-fatalerror --report-exclude-env --report-exclude-network --report-directory=/lab/$REL/reports-$c oom.js"
    MSYS_NO_PATHCONV=1 docker run --name "$name" --network none --memory=128m --memory-swap=128m -v "$LAB:/lab" -w /lab/cases "$IMG" \
      node --max-old-space-size="$mib" --report-on-fatalerror --report-exclude-env --report-exclude-network --report-directory="/lab/$REL/reports-$c" oom.js
    echo "exit (docker run): $?"
  } > "out/$c.run.txt" 2>&1
  docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}' "$name" > "out/$c.inspect-oomkilled-exitcode.txt" 2>&1
  docker inspect -f '{{json .State}}' "$name" > "out/$c.inspect-state.json" 2>&1
  docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.HostConfig.NetworkMode}} {{.HostConfig.AutoRemove}}' "$name" > "out/$c.inspect-hostconfig.txt" 2>&1
  { echo "\$ docker logs $name (stdout and stderr)"; docker logs "$name" 2>&1; echo "lines: $(docker logs "$name" 2>&1 | wc -l)"; } > "out/$c.docker-logs.txt" 2>&1
  { echo "reports written: $(ls "out/reports-$c" | wc -l)"; ls -la "out/reports-$c";
    for f in out/reports-$c/*.json; do
      [ -e "$f" ] || continue
      echo "--- summary of $(basename "$f") (constrained_memory read as text)"
      node -e 'const t=require("fs").readFileSync(process.argv[1],"utf8");const j=JSON.parse(t);const cm=(t.match(/"constrained_memory":\s*(\d+)/)||[])[1];console.log(JSON.stringify({event:j.header.event,trigger:j.header.trigger,memoryLimit:j.javascriptHeap.memoryLimit,usedMemory:j.javascriptHeap.usedMemory,rss:j.resourceUsage.rss,constrained_memory:cm}))' "$f"
    done; } > "out/$c.reports.txt" 2>&1
  echo "$c: $(cat "out/$c.inspect-oomkilled-exitcode.txt") | $(head -1 "out/$c.reports.txt")"
done
