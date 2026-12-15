#!/usr/bin/env bash
# E2: the day-1 virtual workspace in init/: toolchain file, lock file under
# resolver 3 with rust-version 1.85, the CI gates, and a toolchain override.
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/../init"
echo "== files (without target/)"; find . -path ./target -prune -o -type f -print | sort
echo "== rustup show active-toolchain (inside init/)"; rustup show active-toolchain
echo "== cargo -V / rustc -V inside init/ (rust-toolchain.toml pins 1.100.0)"; cargo -V; rustc -V
echo "== lock file from scratch in a copy: rm Cargo.lock; cargo generate-lockfile"
rm -rf ../tmp/init-copy && mkdir -p ../tmp && cp -r . ../tmp/init-copy && rm -rf ../tmp/init-copy/target
( cd ../tmp/init-copy && rm Cargo.lock && cargo generate-lockfile 2>&1 && grep -A1 '^name = "serde"$' Cargo.lock )
rm -rf ../tmp/init-copy
echo "== gate 1: cargo fmt --all --check"; cargo fmt --all --check; echo "exit $?"
echo "== gate 2: cargo clippy --workspace --all-targets --locked -- -D warnings"; cargo clippy -q --workspace --all-targets --locked -- -D warnings; echo "exit $?"
echo "== gate 3: cargo test --workspace --locked"; cargo test -q --workspace --locked 2>&1 | grep -E '^(test result|running|error)'; echo "exit ${PIPESTATUS[0]}"
echo "== gate 4: each member alone"
for p in tally-core tally-cli; do cargo build -q -p "$p" --locked; echo "cargo build -p $p --locked: exit $?"; done
echo "== gate 5: RUSTDOCFLAGS=-D warnings cargo doc --workspace --no-deps --locked"; RUSTDOCFLAGS="-D warnings" cargo doc -q --workspace --no-deps --locked; echo "exit $?"
echo "== run the binary"
echo "a project structure" | cargo run -q -p tally-cli; echo "exit $?"
printf '   \n' | cargo run -q -p tally-cli; echo "exit $?"
echo "== cargo +stable build --locked: the +toolchain shorthand beats rust-toolchain.toml"
cargo +stable -V; cargo +stable build -q --locked; echo "exit $?"
echo "== the stable toolchain on this machine has no Clippy or rustfmt component"
cargo +stable clippy -V 2>&1 | head -3; echo "exit ${PIPESTATUS[0]}"
cargo +stable fmt --version 2>&1 | head -3; echo "exit ${PIPESTATUS[0]}"
