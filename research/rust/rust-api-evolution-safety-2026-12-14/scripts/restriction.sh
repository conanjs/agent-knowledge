#!/usr/bin/env bash
# The restriction profile of restriction/Cargo.toml on three modules: naive.rs (first version),
# checked.rs (rewritten for the profile) and gaps.rs (passes the profile, still panics).
set -u
cd "$(dirname "$0")/.."
(cd restriction && cargo +stable clean -q)
scripts/capture.sh restriction_1_clippy.txt bash -c 'cd restriction && cargo +1.100.0 clippy --all-targets'
scripts/capture.sh restriction_2_counts.txt bash -c 'cd restriction && echo "count	file	lint (distinct spans, lib and test targets together)" && cargo +1.100.0 clippy -q --all-targets --message-format=json 2>/dev/null | node ../scripts/count_lints.mjs'
scripts/capture.sh restriction_3_without_clippy_toml.txt bash -c 'cd restriction && cargo +1.100.0 clean -q && conf=$(mktemp -d) && echo "CLIPPY_CONF_DIR points at an empty temporary folder outside the lab, so the allow-*-in-tests keys of clippy.toml are not read" && CLIPPY_CONF_DIR="$conf" cargo +1.100.0 clippy -q --all-targets --message-format=json 2>/dev/null | node ../scripts/count_lints.mjs; cargo +1.100.0 clean -q'
scripts/capture.sh restriction_4_ci_deny.txt bash -c 'set -o pipefail; cd restriction && cargo +1.100.0 clippy -q --all-targets --config "build.warnings=\"deny\"" 2>&1 | tail -3'
scripts/capture.sh restriction_5_tests_debug.txt bash -c 'cd restriction && cargo +stable test -q 2>&1 && cargo +stable test 2>&1 | grep -E "^test "'
scripts/capture.sh restriction_6_tests_release.txt bash -c 'set -o pipefail; cd restriction && cargo +stable test --release 2>&1 | grep -E "^test |panicked|note: test did not panic|test result"'
scripts/capture.sh restriction_7_renamed_lint.txt bash -c 'cd restriction && touch src/lib.rs && cargo +1.100.0 clippy -q --lib -- -A clippy::all -A clippy::restriction -W clippy::integer_arithmetic 2>&1 | grep -E -A4 "renamed" | head -6'
