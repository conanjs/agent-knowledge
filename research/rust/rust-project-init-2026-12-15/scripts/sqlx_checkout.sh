#!/usr/bin/env bash
# E9: sqlx 0.9.1 with SQLite (bundled): a transaction across two modules,
# the generic-Executor pitfall, #[sqlx::test] with fixtures, migration
# folders, and build.rs picking up a new migration.
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/../sqlx-tx"
drop() { grep -v -E "^ *(Compiling|Finished|Running|Blocking|Locking|Updating|Downloaded|Downloading|Checking)"; }
echo "== versions"; cargo +stable tree -q -e normal --depth 1
echo "== checkout scenarios: cargo run -q -- checkout"; cargo +stable run -q -- checkout 2>&1; echo "exit $?"
echo "== migration scenarios: cargo run -q -- migrations"; cargo +stable run -q -- migrations 2>&1; echo "exit $?"
echo "== a generic Executor used twice (--features executor-twice)"
cargo +stable build -q --features executor-twice 2>&1 | drop | head -30; echo "exit ${PIPESTATUS[0]}"
echo "== #[sqlx::test]: cargo test -q --test it"
cargo +stable test -q --test it 2>&1 | grep -E "^(test |test result|running|error|thread)"; echo "exit ${PIPESTATUS[0]}"
echo "---- what #[sqlx::test] left under target/sqlx (passing tests clean up)"
find target/sqlx 2>/dev/null | sort; echo "(end of listing)"
echo "== build.rs and sqlx::migrate!(): add migrations/0003_notes.sql"
mv build.rs build.rs.off
cargo +stable build -q 2>&1 | drop
printf -- '-- added by the lab\nCREATE TABLE notes (body TEXT);\n' > migrations/0003_notes.sql
echo "---- without build.rs: cargo build -v, then count embedded migrations"
cargo +stable build -v 2>&1 | grep -E "(Fresh|Compiling|Dirty) checkout"
cargo +stable run -q -- count
mv build.rs.off build.rs
echo "---- with build.rs (cargo::rerun-if-changed=migrations): cargo build -v, then count"
cargo +stable build -v 2>&1 | grep -E "(Fresh|Compiling|Dirty) checkout" | head -3
cargo +stable run -q -- count
rm migrations/0003_notes.sql
cargo +stable build -q 2>&1 | drop
cargo +stable run -q -- count
