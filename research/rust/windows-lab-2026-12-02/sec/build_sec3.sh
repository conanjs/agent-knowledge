set -u
cd /lab
rustc --edition 2024 -O -o /tmp/s1b s1b_alloc_limits.rs 2>&1 | grep -E "^error" -A5; ls /tmp/s1b