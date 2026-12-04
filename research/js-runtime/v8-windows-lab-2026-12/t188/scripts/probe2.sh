#!/usr/bin/env bash
# probe2.sh (T-188): second probe, after probe.sh showed that -g needs --user-callchains under perf_event_paranoid=2
# (perf-install.log) and that -b (LBR branch stacks) works. Checks: call graphs with --user-callchains (fp, lbr,
# dwarf), the cycle counts in the LBR entries, throttling, and the kernel's current maximum sample rate.
# Run (from Windows): wsl -d Ubuntu-24.04 --exec bash /mnt/d/Company/labs-windows/round-1203/w9-t188/scripts/probe2.sh
P=/usr/lib/linux-tools/6.8.0-151-generic/perf
N=~/node-pc/node-v24.22.3-linux-x64-pointer-compression/bin/node
cd ~/t188 || exit 1
W="$N --allow-natives-syntax proto-one.mjs literal 1"
echo "== date: $(date -u -Is)"
echo "== /proc/sys/kernel/perf_event_max_sample_rate now: $(cat /proc/sys/kernel/perf_event_max_sample_rate)"
echo "== /proc/sys/kernel/perf_cpu_time_max_percent: $(cat /proc/sys/kernel/perf_cpu_time_max_percent)"
rec() { local name=$1; shift; echo; echo "---- $name"; echo "\$ $P record -o probe/$name.data $* -- $W"
  $P record -o probe/$name.data "$@" -- $W 2>&1; local rc=$?; echo "exit $rc"
  if [ $rc -eq 0 ] && [ -s probe/$name.data ]; then
    echo "size: $(stat -c %s probe/$name.data) bytes"
    $P report -i probe/$name.data --stats 2>&1 | grep -E -i 'SAMPLE|THROTTLE|LOST' | head -8
  fi; }
rec cycles-u-fp-uc -e cycles:u -c 200003 -g --user-callchains
rec cycles-u-fp-uc-400k -e cycles:u -c 400009 -g --user-callchains
rec cycles-u-lbrcg-uc -e cycles:u -c 400009 --call-graph lbr --user-callchains
rec cycles-u-dwarf-uc -e cycles:u -c 4000037 --call-graph dwarf,8192 --user-callchains
rec cycles-u-b-2m -e cycles:u -c 2000003 -b
rec instructions-u-b-2m -e instructions:u -c 5000011 -b
echo "== /proc/sys/kernel/perf_event_max_sample_rate after: $(cat /proc/sys/kernel/perf_event_max_sample_rate)"

echo; echo "######## frame-pointer call chains with --user-callchains: the first samples"
$P script -i probe/cycles-u-fp-uc-400k.data -F ip,sym,dso 2>&1 | head -70 | cut -c1-200
echo; echo "######## callers of the hottest C++ functions (fp)"
$P report -i probe/cycles-u-fp-uc-400k.data --stdio --no-children --sort sym -g caller,0.5,callee,function,percent --percent-limit 6 2>&1 | grep -v '^$' | head -70 | cut -c1-200
echo; echo "######## inclusive view (--children), fp"
$P report -i probe/cycles-u-fp-uc-400k.data --stdio --children --sort sym -g none --percent-limit 2 2>&1 | grep -v '^$' | head -50 | cut -c1-200
echo; echo "######## LBR call graph: the first samples"
$P script -i probe/cycles-u-lbrcg-uc.data -F ip,sym,dso 2>&1 | head -40 | cut -c1-200
echo; echo "######## dwarf call graph: the first samples"
$P script -i probe/cycles-u-dwarf-uc.data -F ip,sym,dso 2>&1 | head -40 | cut -c1-200
echo; echo "######## LBR branch stacks (-b): ip and brstack of the first 3 samples (from/to/mispred/in_tx/abort/cycles)"
$P script -i probe/cycles-u-b-2m.data -F ip,brstack 2>&1 | head -3 | cut -c1-2000
echo; echo "######## cycle counts in the LBR entries: how many are 0 or '-' (no count) in the first 200 samples"
$P script -i probe/cycles-u-b-2m.data -F brstack 2>&1 | head -200 | tr ' ' '\n' | grep -E '^0x' | awk -F/ '{n++; if ($6=="0"||$6=="-") z++; s+=$6} END {print "entries", n, "zero-or-none", z, "mean cycles", s/n}'
echo; echo "######## brstackinsn of one sample (the instructions between branches, with cycles)"
$P script -i probe/cycles-u-b-2m.data -F ip,brstackinsn 2>&1 | sed -n '1,60p' | cut -c1-200
echo; echo "== done: $(date -u -Is)"
