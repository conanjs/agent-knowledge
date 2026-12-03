set -u
cd /lab
for pass in 2 3; do
  for b in y06_counters y07_lock_kinds y08_sharded_map y02_worker_pool y10_rayon y05_config_reload y18_actor y11_spin_vs_block; do echo "=== pass $pass $b"; ./target/release/$b; done
done
