#!/usr/bin/env bash
# T-202: re-run the m03 (and m02) OOM cases of ../run-oom-container.sh in named containers WITHOUT --rm,
# so that `docker inspect` can report State.OOMKilled after the exit.
# Run from this folder in Git Bash: ./run-oom.sh  (writes out/<case>.*.txt; containers are kept, see rm-containers.sh)
set -u
IMG=node:24.22.1-bookworm-slim
LAB=$(cd .. && (pwd -W 2>/dev/null || pwd))     # the original lab folder, mounted as /lab as in run-oom-container.sh
REL=t200-rerun/out
run_case() {  # $1 case, $2 container name, rest: node flags
  local c=$1 name=$2; shift 2
  mkdir -p "out/reports-$c"
  {
    echo "# $c, run at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC), image $IMG"
    echo "\$ docker run --name $name --network none --memory=128m --memory-swap=128m -v <lab>:/lab -w /lab/cases $IMG node $* --report-on-fatalerror --report-exclude-env --report-exclude-network --report-directory=/lab/$REL/reports-$c oom.js"
    MSYS_NO_PATHCONV=1 docker run --name "$name" --network none --memory=128m --memory-swap=128m -v "$LAB:/lab" -w /lab/cases "$IMG" \
      node "$@" --report-on-fatalerror --report-exclude-env --report-exclude-network --report-directory="/lab/$REL/reports-$c" oom.js
    echo "exit (docker run): $?"
  } > "out/$c.run.txt" 2>&1
  docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}' "$name" > "out/$c.inspect-oomkilled-exitcode.txt" 2>&1
  docker inspect -f '{{json .State}}' "$name" > "out/$c.inspect-state.json" 2>&1
  docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.HostConfig.NetworkMode}} {{.HostConfig.AutoRemove}}' "$name" > "out/$c.inspect-hostconfig.txt" 2>&1
  { echo "reports written: $(ls "out/reports-$c" | wc -l)"; ls -la "out/reports-$c"; } > "out/$c.reports.txt" 2>&1
}
run_case m03 t202-m03 --max-old-space-size=512
run_case m02 t202-m02
echo done
