#!/usr/bin/env bash
# E3: what `cargo new` does inside a workspace (members list, inherited keys),
# and how a `members` glob treats a folder without Cargo.toml.
# Runs in tmp/ (gitignored), with --vcs none so no nested repositories appear.
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/.."
rm -rf tmp/ws-new && mkdir -p tmp/ws-new/crates && cd tmp/ws-new
write_root() {  # $1 = members line
cat > Cargo.toml <<TOML
[workspace]
resolver = "3"
$1

[workspace.package]
version = "0.1.0"
edition = "2024"
rust-version = "1.85"
license = "MIT OR Apache-2.0"

[workspace.lints.rust]
unsafe_code = "forbid"
TOML
}
echo "== A. explicit members list, first member created with cargo new"
write_root 'members = []'
cat Cargo.toml | sed -n '1,3p'
cargo +stable new --vcs none --lib crates/billing 2>&1
echo "---- root [workspace] after cargo new"; sed -n '1,4p' Cargo.toml
echo "---- crates/billing/Cargo.toml"; cat crates/billing/Cargo.toml
echo "== B. glob members: cargo new crates/orders"
write_root 'members = ["crates/*"]'
cargo +stable new --vcs none crates/orders 2>&1
echo "---- root [workspace] after cargo new"; sed -n '1,4p' Cargo.toml
echo "---- crates/orders/Cargo.toml"; cat crates/orders/Cargo.toml
echo "== C. cargo build with both members"; cargo +stable build -q; echo "exit $?"
echo "== D. a folder matched by the glob that has no Cargo.toml (crates/notes/README.md)"
mkdir -p crates/notes && echo "design notes" > crates/notes/README.md
cargo +stable build -q; echo "exit $?"
echo "== E. the same with exclude = [\"crates/notes\"]"
sed -i 's|^members = \["crates/\*"\]|members = ["crates/*"]\nexclude = ["crates/notes"]|' Cargo.toml
sed -n '1,4p' Cargo.toml
cargo +stable build -q; echo "exit $?"
echo "== F. a member that tries to inherit name: name.workspace = true"
sed -i 's|^name = "orders"|name.workspace = true|' crates/orders/Cargo.toml
cargo +stable build -q; echo "exit $?"
cd ../.. && rm -rf tmp/ws-new
