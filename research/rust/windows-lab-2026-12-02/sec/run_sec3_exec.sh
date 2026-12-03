set -u
cd /lab
# run_sec3.sh without its rustc line: /tmp/s1b was built in this same container (by build_sec3.sh) before the mode changed
echo "memory.max=$(cat /sys/fs/cgroup/memory.max 2>/dev/null) overcommit_memory=$(cat /proc/sys/vm/overcommit_memory)"
for m in try_reserve_claimed fill_claimed fill_capped; do echo "--- $m"; /tmp/s1b $m > /tmp/o.txt 2>&1; echo "exit=$?"; sed '/^$/d' /tmp/o.txt; done