#!/usr/bin/env bash
# S6: configuration. The probe over the shop workspace, then configlab:
# other loaders on a broken environment, secrets, a global static, set_var.
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/.."
drop() { grep -v -E "^ *(Compiling|Finished|Running|Blocking|Locking|Updating|Downloaded|Downloading|Checking)"; }
scripts/probe.sh config

cd configlab
echo
echo "######## configlab: versions"; cargo +stable tree -q -e normal --depth 1
echo
echo "######## four loaders, one broken environment: HTTP listen address malformed, ORDERS max quantity malformed, DB url missing"
APP_HTTP__LISTEN=localhost:eighty APP_ORDERS__MAX_QUANTITY=many APP_HTTP_LISTEN=localhost:eighty APP_ORDERS_MAX_QUANTITY=many cargo +stable run -q --bin loaders 2>&1; echo "exit $?"
echo
echo "######## a secret in {:?} output: cargo run --bin secrets"
cargo +stable run -q --bin secrets 2>&1; echo "exit $?"
echo "---- printing a secrecy::SecretString with {} (--features lab-secrecy-display)"
cargo +stable build -q --bin secrets --features lab-secrecy-display 2>&1 | drop | head -14; echo "exit ${PIPESTATUS[0]}"
echo
echo "######## a global static and two tests that need different limits"
echo "---- cargo test --test global_static -- --test-threads=1"
cargo +stable test -q --test global_static -- --test-threads=1 2>&1 | sed -E 's/\([0-9]+\) panicked/(<thread id>) panicked/' | grep -v -E "^\s*$"; echo "exit ${PIPESTATUS[0]}"
echo "---- the failing test alone: cargo test --test global_static b_limit"
cargo +stable test -q --test global_static b_limit 2>&1 | grep -E "^(test result|running)"; echo "exit ${PIPESTATUS[0]}"
echo "---- the same two tests with the limit as a parameter: cargo test --test injected"
cargo +stable test -q --test injected 2>&1 | grep -E "^(test result|running)"; echo "exit ${PIPESTATUS[0]}"
echo
echo "######## std::env::set_var in a test, edition 2024 (--features lab-set-var)"
cargo +stable test -q --test set_var --features lab-set-var 2>&1 | drop | head -12; echo "exit ${PIPESTATUS[0]}"
