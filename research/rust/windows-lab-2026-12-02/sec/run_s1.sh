set -u
cd /lab
# The S1 block of run_sec_final.sh, with the binaries built beforehand by build_s1.sh, plus the commit figures and s1d.
echo "overcommit_memory=$(cat /proc/sys/vm/overcommit_memory) memory.max=$(cat /sys/fs/cgroup/memory.max)"
grep -E "MemTotal|SwapTotal|CommitLimit|Committed_AS" /proc/meminfo | tr -s ' ' | tr '\n' ' '; echo
run() { echo "--- $*"; "$@" > /tmp/o.txt 2>&1; echo "exit=$?"; sed '/^$/d' /tmp/o.txt; }
echo "=== S1 allocation size limits"
run /tmp/s1_alloc_limits with_capacity_max
run /tmp/s1_alloc_limits catch_unwind_overflow
for m in with_capacity_1tib with_capacity_2pow62 catch_unwind_2pow62 try_reserve_1tib try_reserve_2pow62; do run /tmp/s1c_alloc_limits $m; done
run /tmp/s1_alloc_limits capped
echo "=== s1d try_reserve sizes"
run /tmp/s1d_alloc_sizes