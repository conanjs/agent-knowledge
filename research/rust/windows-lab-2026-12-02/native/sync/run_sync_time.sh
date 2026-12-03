set -u
cd /lab
cargo build --release -q --bin y11_spin_vs_block 2>&1 | grep -E "^error" -A5
echo "=== y11_spin_vs_block"; ./target/release/y11_spin_vs_block
for b in y06_counters y07_lock_kinds y08_sharded_map y02_worker_pool y10_rayon y05_config_reload y18_actor; do echo "=== $b"; ./target/release/$b; done
