#!/usr/bin/env bash
# E5: a dependency cycle between two packages, and a dev-dependency cycle.
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/../cycles"
echo "== normal/: orders -> inventory -> orders (both [dependencies])"
( cd normal && cargo +stable build 2>&1 | grep -v -E "^ *(Compiling|Finished)"; echo "exit ${PIPESTATUS[0]}" )
echo "== dev/: orders [dev-dependencies] testkit, testkit [dependencies] orders"
echo "---- cargo +stable build --workspace"; ( cd dev && cargo +stable build -q --workspace 2>&1; echo "exit $?" )
echo "---- cargo +stable test -p orders"; ( cd dev && cargo +stable test -q -p orders 2>&1 | grep -E "^(test result|running|error)"; echo "exit ${PIPESTATUS[0]}" )
echo "---- cargo +stable test -p orders --features mismatch (a unit test hands orders::OrderId to testkit)"
( cd dev && cargo +stable test -q -p orders --features mismatch 2>&1 | grep -v -E "^ *(Compiling|Finished)" | head -40; echo "exit ${PIPESTATUS[0]}" )
