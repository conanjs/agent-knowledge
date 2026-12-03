set -u
cd /lab
for b in y09_lock_props y13_callback_deadlock y16_notify y19_rwlock_order y20_interval y21_block_in_place y22_instrument y15_semaphore; do echo "=== $b"; ./target/release/$b 2>&1 | grep -v "^note: run with"; echo "exit=$?"; done
echo "=== y01_queue_growth"; for m in unbounded bounded; do ./target/release/y01_queue_growth $m; done
echo "=== y11_spin_vs_block"; ./target/release/y11_spin_vs_block
echo "=== static init"; rustc --edition 2024 -o /tmp/si static_init_ok.rs 2>&1 | grep -E "^error" -A3; /tmp/si; rustc --edition 2024 -o /tmp/sb static_init_bad.rs 2>&1 | grep -E "^error|-->|= note|help" | head -8
