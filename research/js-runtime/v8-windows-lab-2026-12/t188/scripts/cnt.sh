#!/usr/bin/env bash
# cnt.sh (T-188): one `perf stat` job, user space only, in ~/t188; the counters as CSV (-x,) on stderr.
#   a  T-152's counters (cycles, instructions, branches, branch misses, task-clock) plus two stall counters:
#      cycle_activity.stalls_total (cycles in which no micro-operation executed) and
#      cycle_activity.stalls_mem_any (of those, cycles with a load outstanding); 4 general counters + 2 fixed
#   b  the inputs of the top-down level-1 split (perf's --topdown is refused at perf_event_paranoid 2: probe.log):
#      uops_issued.any, uops_retired.retire_slots, idq_uops_not_delivered.core, int_misc.recovery_cycles
#   c, d  front-end counters, added after sets a and b showed the extra cycles in "retiring" and "frontend", not in
#      "backend" (jobs-fe.txt): c = taken branches and where the decoded micro-operations come from (the uop cache,
#      DSB, or the legacy decoders, MITE) and the cycles lost switching between them; d = instruction-cache stalls,
#      branch-target corrections (baclears), cycles with no micro-operation delivered, and microcode micro-operations
# The fourth CSV column is the share of the run the counter was counting: 100.00 means no multiplexing.
# Run (in ~/t188): bash cnt.sh <a|b> <node> <node arguments...>
P=/usr/lib/linux-tools/6.8.0-151-generic/perf
set=$1; shift
case $set in
  a) ev=cycles:u,instructions:u,branches:u,branch-misses:u,cycle_activity.stalls_total:u,cycle_activity.stalls_mem_any:u,task-clock ;;
  b) ev=cycles:u,instructions:u,uops_issued.any:u,uops_retired.retire_slots:u,idq_uops_not_delivered.core:u,int_misc.recovery_cycles:u,task-clock ;;
  c) ev=cycles:u,instructions:u,br_inst_retired.near_taken:u,idq.dsb_uops:u,idq.mite_uops:u,dsb2mite_switches.penalty_cycles:u,task-clock ;;
  d) ev=cycles:u,instructions:u,icache_16b.ifdata_stall:u,baclears.any:u,idq_uops_not_delivered.cycles_0_uops_deliv.core:u,idq.ms_uops:u,task-clock ;;
  *) echo "cnt.sh: unknown set $set" >&2; exit 2 ;;
esac
echo "# $P stat -x, -e $ev -- $*"
exec "$P" stat -x, -e "$ev" -- "$@"
