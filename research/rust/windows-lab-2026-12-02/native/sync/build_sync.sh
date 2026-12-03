set -u
cd /lab
# Pin the crate versions of the 2026-12-01 lab (front-matter of synchronization-patterns-deep-dive.md), then build every binary.
[ -f Cargo.lock ] || cargo generate-lockfile -q
for p in tokio@1.54.1 tokio-util@0.7.20 futures@0.3.34 rayon@1.12.0 crossbeam-channel@0.5.17 crossbeam-utils@0.8.23 parking_lot@0.13@0.13.0 arc-swap@1.9.5 dashmap@6.2.1 tracing@0.1.44 tracing-subscriber@0.3.23; do
  cargo update -q -p ${p%@*} --precise ${p##*@} 2>&1 | grep -E "^error" -A3
done
cargo tree -q --depth 1 | sed 1d
cargo build --release 2>&1 | grep -E "^(error|warning: unused)|Finished" | head -20
ls target/release | grep -E '^y[0-9]+_[a-z_]+$' | tr '\n' ' '; echo