#!/usr/bin/env bash
# probe.sh (T-188): which Linux perf events and sampling modes work user-only in WSL 2 on this laptop, with
# perf_event_paranoid left at 2 (no sudo, no sysctl change). Every command is printed before it runs, with its
# exit code and perf's own messages after it.
# Run (from Windows): wsl -d Ubuntu-24.04 --exec bash /mnt/d/Company/labs-windows/round-1203/w9-t188/scripts/probe.sh
P=/usr/lib/linux-tools/6.8.0-151-generic/perf
C=~/node-lab/node-v24.22.3-linux-x64/bin/node
N=~/node-pc/node-v24.22.3-linux-x64-pointer-compression/bin/node
mkdir -p ~/t188/probe && cd ~/t188 || exit 1
cp /mnt/d/Company/labs-windows/round-1203/w9-t188/scripts/*.mjs ~/t188/
W="$N --allow-natives-syntax proto-one.mjs literal 1"   # one timed round, about 0.5 s
run() { echo; echo "\$ $*"; "$@" 2>&1; echo "exit $?"; }
echo "== date: $(date -Is) | $(date -u -Is)"
echo "== uname: $(uname -a)"
echo "== perf: $($P --version)"
echo "== /proc/sys/kernel/perf_event_paranoid: $(cat /proc/sys/kernel/perf_event_paranoid)"
echo "== /proc/sys/kernel/kptr_restrict: $(cat /proc/sys/kernel/kptr_restrict)"
echo "== /proc/sys/kernel/perf_event_max_sample_rate: $(cat /proc/sys/kernel/perf_event_max_sample_rate)"
echo "== /proc/sys/kernel/perf_event_mlock_kb: $(cat /proc/sys/kernel/perf_event_mlock_kb)"
for f in /sys/bus/event_source/devices/cpu/caps/*; do echo "== $f: $(cat "$f")"; done
echo "== /sys/bus/event_source/devices/cpu/events: $(ls /sys/bus/event_source/devices/cpu/events | tr '\n' ' ')"
echo "== /sys/bus/event_source/devices/cpu/format: $(ls /sys/bus/event_source/devices/cpu/format | tr '\n' ' ')"
echo "== node builds"; file -L "$C" "$N"; "$C" -p 'process.versions.v8'; "$N" -p 'process.versions.v8'

echo; echo "######## 1. counting (perf stat), user space only"
run $P stat -e cycles:u,instructions:u,branches:u,branch-misses:u,task-clock -- $W
run $P stat -e ref-cycles:u,cache-references:u,cache-misses:u -- $W
run $P stat -e L1-dcache-loads:u,L1-dcache-load-misses:u,LLC-loads:u,LLC-load-misses:u,dTLB-load-misses:u -- $W
run $P stat -e cycle_activity.stalls_total:u,cycle_activity.stalls_mem_any:u,resource_stalls.any:u,uops_issued.any:u,uops_retired.retire_slots:u -- $W
run $P stat -e idq_uops_not_delivered.core:u,int_misc.recovery_cycles:u,mem_load_retired.l1_miss:u,mem_inst_retired.all_loads:u -- $W
run $P stat --topdown -- $W

echo; echo "######## 2. sampling (perf record), user space only; then the sample count and the top of the report"
rec() { local name=$1; shift; echo; echo "---- $name"; echo "\$ $P record -o probe/$name.data $* -- $W"
  $P record -o probe/$name.data "$@" -- $W 2>&1; local rc=$?; echo "exit $rc"
  if [ $rc -eq 0 ] && [ -s probe/$name.data ]; then
    $P report -i probe/$name.data --stdio --no-children --sort dso,sym --percent-limit 3 -g none 2>&1 | grep -v '^$' | head -14
    echo "size: $(stat -c %s probe/$name.data) bytes"
  fi; }
rec cycles-u -e cycles:u -c 200003
rec cycles-up -e cycles:up -c 200003
rec cycles-upp -e cycles:upp -c 200003
rec cycles-uppp -e cycles:uppp -c 200003
rec cycles-P -e cycles:uP -c 200003
rec instructions-u -e instructions:u -c 500009
rec instructions-upp -e instructions:upp -c 500009
rec inst-prec-dist-upp -e inst_retired.prec_dist:upp -c 500009
rec cycles-u-fp -e cycles:u -c 200003 -g
rec cycles-u-lbr -e cycles:u -c 200003 --call-graph lbr
rec cycles-u-dwarf -e cycles:u -c 2000003 --call-graph dwarf,8192
rec cycles-u-b -e cycles:u -c 200003 -b
rec cycles-u-j -e cycles:u -c 200003 -j any,u
rec cycles-u-fp-F -e cycles:u -F 20000 -g

echo; echo "######## 3. frame-pointer call chains: the first samples with a chain (cycles-u-fp)"
$P script -i probe/cycles-u-fp.data -F ip,sym,dso 2>&1 | head -60
echo; echo "######## 4. frame-pointer call chains: callers of the hottest C++ functions (cycles-u-fp)"
$P report -i probe/cycles-u-fp.data --stdio --no-children --sort sym -g caller,0.5,callee,function,percent --percent-limit 5 2>&1 | grep -v '^$' | head -80
echo; echo "== done: $(date -Is)"
