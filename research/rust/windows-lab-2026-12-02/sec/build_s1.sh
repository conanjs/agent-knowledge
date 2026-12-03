set -u
cd /lab
# Build step of the overcommit runs (run once, under the host's original mode, before the mode is changed)
for f in s1_alloc_limits s1c_alloc_limits s1d_alloc_sizes; do rustc --edition 2024 -O -o /tmp/$f $f.rs 2>&1 | grep -E "^error" -A5; done
ls /tmp/s1_alloc_limits /tmp/s1c_alloc_limits /tmp/s1d_alloc_sizes