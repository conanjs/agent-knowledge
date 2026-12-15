#!/usr/bin/env bash
# S1: the shape of the workspace and what the compiler and Cargo refuse.
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/.."
drop() { grep -v -E "^ *(Compiling|Finished|Running|Blocking|Locking|Updating|Downloaded|Downloading|Checking)"; }

echo "== A. layer folders against domain folders (two one-crate programs, in memory, no database)"
for d in by-layer by-domain; do
  echo "---- layouts/$d: source files"; ( cd layouts/$d && find src -name '*.rs' | sort | tr '\n' ' '; echo )
  echo "---- layouts/$d: folders with a file that belongs to inventory: $(cd layouts/$d && find src -path '*inventory*' -name '*.rs' | xargs -n1 dirname | sort -u | tr '\n' ' ')"
  echo "---- layouts/$d: cargo run"; ( cd layouts/$d && cargo +stable run -q 2>&1; echo "exit $?" )
done
echo "---- by-layer: narrow the inventory repository to pub(super) (--features lab-restrict-repo)"
( cd layouts/by-layer && cargo +stable build -q --features lab-restrict-repo 2>&1 | drop | head -30; echo "exit ${PIPESTATUS[0]}" )
echo "---- by-domain: orders reaches into inventory's private repo module (--features lab-reach-into-repo)"
( cd layouts/by-domain && cargo +stable build -q --features lab-reach-into-repo 2>&1 | drop | head -20; echo "exit ${PIPESTATUS[0]}" )

cd shop
echo
echo "== B. the shop workspace: who depends on whom (scripts/deps_table.mjs over cargo metadata)"
node ../scripts/deps_table.mjs
echo "---- cargo build --workspace"; cargo +stable build -q --workspace 2>&1 | drop; echo "exit ${PIPESTATUS[0]}"
echo "---- cargo test --workspace (tests passed per result line, summed)"
cargo +stable test -q --workspace 2>&1 | grep -E "^test result" | awk '{p+=$4; f+=$6} END {print "passed " p ", failed " f}'

echo
echo "== C. what a domain crate can and cannot name"
echo "---- cargo tree -e normal -p orders --depth 1"; cargo +stable tree -q -e normal -p orders --depth 1
echo "---- is serde somewhere below orders? cargo tree -e normal -p orders -i serde --depth 2"; cargo +stable tree -q -e normal -p orders -i serde --depth 2 2>&1 | head -12
echo "---- is axum somewhere below orders? cargo tree -e normal -p orders -i axum"; cargo +stable tree -q -e normal -p orders -i axum 2>&1 | head -3
echo "---- #[derive(serde::Serialize)] on orders::Order (--features lab-serde-on-domain)"
cargo +stable build -q -p orders --features lab-serde-on-domain 2>&1 | drop | head -12; echo "exit ${PIPESTATUS[0]}"
echo "---- orders names a type of the payment provider's adapter (--features lab-uses-provider-types)"
cargo +stable build -q -p orders --features lab-uses-provider-types 2>&1 | drop | head -14; echo "exit ${PIPESTATUS[0]}"
echo "---- api, which does depend on acmepay, names its private dto module (--features lab-uses-provider-dto)"
cargo +stable build -q -p api --features lab-uses-provider-dto 2>&1 | drop | head -18; echo "exit ${PIPESTATUS[0]}"

echo
echo "== D. a function that takes the pool, called while its caller holds a transaction (PostgreSQL)"
cargo +stable run -q -p probes -- pool-vs-tx 2>&1; echo "exit $?"
