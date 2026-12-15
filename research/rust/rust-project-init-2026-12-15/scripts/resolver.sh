#!/usr/bin/env bash
# E4: a virtual workspace without `resolver`. Member `app` (edition 2024) uses
# `shared` without features as a normal dependency and with feature `extra` as
# a build dependency. Resolver 1 unifies the two; resolver 2 and 3 do not.
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/../resolver"
cp Cargo.toml ../tmp-resolver-root.toml
run() {
  echo "---- Cargo.toml"; cat Cargo.toml
  echo "---- cargo +stable build (Compiling/Finished lines dropped)"; cargo +stable build 2>&1 | grep -v -E "^ *(Compiling|Finished)"; echo "exit ${PIPESTATUS[0]}"
  echo "---- ./target/debug/app"; ./target/debug/app
}
echo "== V1: [workspace] with members only"
printf '[workspace]\nmembers = ["app", "shared"]\n' > Cargo.toml; run
echo "---- the same with -q: cargo +stable build -q"; cargo +stable build -q 2>&1; echo "exit $?"
echo "== V2: plus [workspace.package] edition = \"2024\" (no resolver key)"
printf '[workspace]\nmembers = ["app", "shared"]\n\n[workspace.package]\nedition = "2024"\n' > Cargo.toml; run
echo "== V3: resolver = \"3\""
cp ../tmp-resolver-root.toml Cargo.toml; run
rm ../tmp-resolver-root.toml
