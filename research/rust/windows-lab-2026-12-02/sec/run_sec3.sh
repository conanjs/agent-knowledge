set -u
cd /lab
echo "memory.max=$(cat /sys/fs/cgroup/memory.max 2>/dev/null)"
rustc --edition 2024 -O -o /tmp/s1b s1b_alloc_limits.rs 2>&1 | grep -E "^error" -A5
for m in try_reserve_claimed fill_claimed fill_capped; do echo "--- $m"; /tmp/s1b $m > /tmp/o.txt 2>&1; echo "exit=$?"; sed '/^$/d' /tmp/o.txt; done