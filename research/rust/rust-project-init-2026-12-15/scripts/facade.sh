#!/usr/bin/env bash
# E8: crate-per-domain (facade/) against module-per-domain (facade-mono/):
# consumer-owned trait and composition root, the orphan rule, pub(crate)
# across crates and modules, a module cycle, and serde only in the binary.
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/.."
drop() { grep -v -E "^ *(Compiling|Finished|Running|Blocking|Locking|Updating|Downloaded|Downloading)"; }
echo "== facade/: cargo +stable run -q -p app"; ( cd facade && cargo +stable run -q -p app 2>&1; echo "exit $?" )
echo "== facade/: cargo +stable test -q --workspace"; ( cd facade && cargo +stable test -q --workspace 2>&1 | grep -E "^(test result|running)"; echo "exit ${PIPESTATUS[0]}" )
echo "== facade/: implement orders::StockReserver for inventory::Inventory inside app (--features direct-impl)"
( cd facade && cargo +stable build -q -p app --features direct-impl 2>&1 | drop | head -30; echo "exit ${PIPESTATUS[0]}" )
echo "== facade/: call inventory's pub(crate) audit_log() from app (--features private-call)"
( cd facade && cargo +stable build -q -p app --features private-call 2>&1 | drop | head -20; echo "exit ${PIPESTATUS[0]}" )
echo "== facade/: cargo tree -e normal for each domain crate, and who pulls in serde"
( cd facade && cargo +stable tree -q -e normal -p orders && cargo +stable tree -q -e normal -p inventory && cargo +stable tree -q -e normal -i serde )
echo "== facade-mono/: the same code as modules of one crate (direct impl, pub(crate) call, module cycle)"
( cd facade-mono && cargo +stable run -q 2>&1; echo "exit $?" )
