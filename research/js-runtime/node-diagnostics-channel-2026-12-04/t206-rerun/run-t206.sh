#!/usr/bin/env bash
# T-206 part 5: why a report run in a 128 MiB container exits with 139, and what the report's resourceUsage.rss counts.
# Run from this folder in Git Bash: ./run-t206.sh <case>...   (cases below; "all" runs every case in order)
# Each case runs in a named container t206j-<case>, kept until ./rm-containers.sh, so docker inspect can read its State.
set -u
IMG=node:24.22.1-bookworm-slim
LAB=$(cd .. && (pwd -W 2>/dev/null || pwd))     # the original lab folder, mounted as /lab
REL=t206-rerun/out
LIM=(--network none --memory=128m --memory-swap=128m)
REP=(--report-on-fatalerror --report-exclude-env --report-exclude-network)

run_case() {  # run_case <case> <docker options before the image, as one string> <command...>
  local c=$1 dopts=$2; shift 2
  local name="t206j-$c"
  mkdir -p "out/reports-$c"
  {
    echo "# $c, run at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC), image $IMG"
    echo "\$ docker run --name $name ${LIM[*]} $dopts -v <lab>:/lab -w /lab/cases $IMG $*"
    # shellcheck disable=SC2086
    MSYS_NO_PATHCONV=1 docker run --name "$name" "${LIM[@]}" $dopts -v "$LAB:/lab" -w /lab/cases "$IMG" "$@"
    echo "exit (docker run): $?"
  } > "out/$c.run.txt" 2>&1
  docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}' "$name" > "out/$c.inspect-oomkilled-exitcode.txt" 2>&1
  docker inspect -f '{{json .State}}' "$name" > "out/$c.inspect-state.json" 2>&1
  docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.HostConfig.NetworkMode}} {{.HostConfig.Init}} {{json .Config.Cmd}}' "$name" > "out/$c.inspect-config.txt" 2>&1
  { echo "reports written: $(ls "out/reports-$c" | wc -l)"; ls -la "out/reports-$c";
    for f in out/reports-$c/*.json; do
      [ -e "$f" ] || continue
      echo "--- summary of $(basename "$f")"
      node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const r=j.resourceUsage;console.log(JSON.stringify({event:j.header.event,trigger:j.header.trigger,memoryLimit:j.javascriptHeap.memoryLimit,usedMemory:j.javascriptHeap.usedMemory,rss:r.rss,maxRss:r.maxRss,constrained_memory:r.constrained_memory,available_memory:r.available_memory}))' "$f"
    done; } > "out/$c.reports.txt" 2>&1
  echo "$c: $(cat "out/$c.inspect-oomkilled-exitcode.txt") | $(head -1 "out/$c.reports.txt")"
}

for c in "$@"; do
  case $c in
    smoke)
      { echo "# smoke, run at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC)"
        echo "image: $(docker image inspect "$IMG" --format '{{.Id}} {{json .RepoDigests}}')"
        echo "docker: $(docker version --format 'server {{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}, client {{.Client.Version}}')"
        echo "host: $(docker info --format 'kernel {{.KernelVersion}}, {{.OperatingSystem}}, cgroup v{{.CgroupVersion}}')"
        echo "\$ docker run --rm --name t206j-smoke ${LIM[*]} --init $IMG sh -c 'node --version; echo pid1=\$(cat /proc/1/comm); getconf PAGESIZE; ls /sys/fs/cgroup/memory.peak /sys/fs/cgroup/memory.stat'"
        MSYS_NO_PATHCONV=1 docker run --rm --name t206j-smoke "${LIM[@]}" --init "$IMG" sh -c 'node --version; echo pid1=$(cat /proc/1/comm); getconf PAGESIZE; ls /sys/fs/cgroup/memory.peak /sys/fs/cgroup/memory.stat'
        echo "exit: $?"
      } > out/smoke.txt 2>&1 ;;
    # Exit code: node as PID 1 (the T-205 setting), without the report flag, under docker --init, and under sh.
    e1-pid1-report)   run_case e1-pid1-report   ""      node --max-old-space-size=64 "${REP[@]}" --report-directory=/lab/$REL/reports-e1-pid1-report oom.js ;;
    e2-pid1-noreport) run_case e2-pid1-noreport ""      node --max-old-space-size=64 oom.js ;;
    e3-init-report)   run_case e3-init-report   "--init" node --max-old-space-size=64 "${REP[@]}" --report-directory=/lab/$REL/reports-e3-init-report oom.js ;;
    e4-sh-report)     run_case e4-sh-report     ""      sh -c "node --max-old-space-size=64 ${REP[*]} --report-directory=/lab/$REL/reports-e4-sh-report oom.js; s=\$?; echo \"node exit status seen by sh (PID 1): \$s\"; exit \$s" ;;
    # The same contrast for --abort-on-uncaught-exception (no heap pressure).
    e5-pid1-abort)    run_case e5-pid1-abort    ""      node --abort-on-uncaught-exception -e "throw new Error('t206 uncaught')" ;;
    e6-init-abort)    run_case e6-init-abort    "--init" node --abort-on-uncaught-exception -e "throw new Error('t206 uncaught')" ;;
    # rss: the probe case, as PID 1 with the report flag, at two heap limits that wrote a report in T-205.
    r1-probe-120)     run_case r1-probe-120     ""      node --max-old-space-size=120 "${REP[@]}" --report-directory=/lab/$REL/reports-r1-probe-120 /lab/t206-rerun/cases/rss-probe.js ;;
    r2-probe-64)      run_case r2-probe-64      ""      node --max-old-space-size=64 "${REP[@]}" --report-directory=/lab/$REL/reports-r2-probe-64 /lab/t206-rerun/cases/rss-probe.js ;;
    r3-probe-96)      run_case r3-probe-96      ""      node --max-old-space-size=96 "${REP[@]}" --report-directory=/lab/$REL/reports-r3-probe-96 /lab/t206-rerun/cases/rss-probe.js ;;
    # What is at the faulting offset that the kernel log names (out/dmesg.txt): libc.so.6 file offset 0x2650f.
    l1-libc-at)
      { echo "# l1-libc-at, run at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC), image $IMG"
        echo "\$ docker run --rm --name t206j-l1 --network none -v <lab>:/lab $IMG sh -c 'dpkg-query -W libc6; readlink -f /lib/x86_64-linux-gnu/libc.so.6; sha256sum /lib/x86_64-linux-gnu/libc.so.6; node /lab/t206-rerun/cases/elf-at.js /lib/x86_64-linux-gnu/libc.so.6 2650f'"
        MSYS_NO_PATHCONV=1 docker run --rm --name t206j-l1 --network none -v "$LAB:/lab" "$IMG" sh -c 'dpkg-query -W libc6; readlink -f /lib/x86_64-linux-gnu/libc.so.6; sha256sum /lib/x86_64-linux-gnu/libc.so.6; node /lab/t206-rerun/cases/elf-at.js /lib/x86_64-linux-gnu/libc.so.6 2650f'
        echo "exit: $?"
      } > out/l1-libc-at.txt 2>&1 ;;
    dmesg-*)  # dmesg-<label>: the trap and OOM lines of the kernel log, to out/<case>.txt (one file per read)
      { echo "# kernel log of the Docker Desktop WSL 2 VM, read at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC)"
        echo "\$ wsl -d docker-desktop sh -c 'uname -r; cat /proc/uptime; cat /proc/sys/debug/exception-trace'"
        MSYS_NO_PATHCONV=1 wsl -d docker-desktop sh -c 'uname -r; cat /proc/uptime; cat /proc/sys/debug/exception-trace'
        echo "\$ wsl -d docker-desktop dmesg | grep -n -E 'traps:|segfault|general protection|oom|Killed process|node\\[' "
        MSYS_NO_PATHCONV=1 wsl -d docker-desktop dmesg | grep -n -E 'traps:|segfault|general protection|oom|Killed process|node\['
        echo "grep exit: $?"
      } > "out/$c.txt" 2>&1 ;;
    oomblock-*)  # oomblock-<label>: every OOM-kill block of the kernel log, from 'invoked oom-killer' through 'Killed process'
      { echo "# kernel log, OOM-kill blocks, read at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC)"
        echo "\$ wsl -d docker-desktop dmesg | awk '/invoked oom-killer/{on=1} on{print NR\": \"\$0} /Killed process/{on=0}'"
        MSYS_NO_PATHCONV=1 wsl -d docker-desktop dmesg | awk '/invoked oom-killer/{on=1} on{print NR": "$0} /Killed process/{on=0}'
        echo "exit: $?"
      } > "out/$c.txt" 2>&1 ;;
    *) echo "unknown case $c"; exit 2 ;;
  esac
done
