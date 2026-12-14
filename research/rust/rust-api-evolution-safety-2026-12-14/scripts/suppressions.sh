#!/usr/bin/env bash
# Suppressions with and without reasons, placeholders and dbg!, under Clippy 0.1.100 (toolchain 1.100.0);
# rustc 1.100.1 alone; rustfmt 1.11.0 and the removed report_todo / report_fixme options.
set -u
cd "$(dirname "$0")/.."
(cd suppressions && cargo +stable clean -q)
scripts/capture.sh suppressions_1_clippy.txt bash -c 'cd suppressions && cargo +1.100.0 clippy --all-targets'
scripts/capture.sh suppressions_2_counts.txt bash -c 'cd suppressions && echo "count	file	lint (distinct spans, lib and test targets together)" && cargo +1.100.0 clippy -q --all-targets --message-format=json 2>/dev/null | node ../scripts/count_lints.mjs'
scripts/capture.sh suppressions_3_without_clippy_toml.txt bash -c 'cd suppressions && cargo +1.100.0 clean -q && conf=$(mktemp -d) && echo "CLIPPY_CONF_DIR points at an empty temporary folder outside the lab, so allow-dbg-in-tests is not read" && CLIPPY_CONF_DIR="$conf" cargo +1.100.0 clippy -q --all-targets --message-format=json 2>/dev/null | node ../scripts/count_lints.mjs; cargo +1.100.0 clean -q'
scripts/capture.sh suppressions_4_reason_shown.txt bash -c 'cd suppressions && cargo +1.100.0 clippy -q --features show-reason 2>&1 | grep -B1 -A12 "unused variable"'
scripts/capture.sh suppressions_5_rustc_only.txt bash -c 'cd suppressions && cargo +stable build 2>&1'
mkdir -p suppressions/target/rustfmt-check
printf 'report_todo = "Always"\nreport_fixme = "Always"\n' > suppressions/target/rustfmt-check/rustfmt.toml
scripts/capture.sh suppressions_6_rustfmt_todo.txt bash -c 'cd suppressions && rustfmt +1.100.0 --version && echo "== rustfmt.toml:" && cat target/rustfmt-check/rustfmt.toml && rustfmt +1.100.0 --config-path target/rustfmt-check/rustfmt.toml --check src/lib.rs; echo "rustfmt exit: $?"; echo "== --config on the command line:"; rustfmt +1.100.0 --config report_todo=Always --check src/lib.rs'
