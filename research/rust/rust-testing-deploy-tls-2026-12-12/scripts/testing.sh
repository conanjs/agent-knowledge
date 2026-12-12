#!/usr/bin/env bash
# Runs every testing-toolchain step and captures each one under out/.
# Needs cargo-nextest and cargo-insta in .tools/bin (see README).
set -u
cd "$(dirname "$0")/.."
export PATH="$PWD/.tools/bin:$PATH" CARGO_TERM_COLOR=never
unset CI INSTA_UPDATE INSTA_FORCE_PASS
export CRATES="mockall insta serde"
T="$(pwd -W)/target/labtmp"; rm -rf "$T" testing-lab/tests/snapshots; mkdir -p "$T"
C=scripts/capture.sh
TIMEFORMAT='wall time: %Rs'

cargo +stable test -p testing-lab --no-run -q 2>/dev/null; cargo +stable nextest run -p testing-lab --no-run 2>/dev/null >/dev/null

# mockall
$C test_mockall_pass.txt cargo +stable test -p testing-lab --lib
$C test_mockall_failures.txt cargo +stable test -p testing-lab --lib -- --ignored --test-threads=1

# cargo test vs nextest: processes and timing
# Three runs each, after the build above, so build time is not counted.
$C test_runner_cargo_test.txt bash -c "for i in 1 2 3; do echo \"== run \$i\"; rm -f $T/pids-cargo.txt; time LAB_PID_LOG=$T/pids-cargo.txt cargo +stable test -p testing-lab --test runner; echo 'distinct PIDs:' \$(cut -d= -f2 $T/pids-cargo.txt | sort -u | wc -l) 'of' \$(wc -l < $T/pids-cargo.txt) 'tests'; done"
$C test_runner_nextest.txt bash -c "for i in 1 2 3; do echo \"== run \$i\"; rm -f $T/pids-nextest.txt; time LAB_PID_LOG=$T/pids-nextest.txt cargo +stable nextest run -p testing-lab --test runner; echo 'distinct PIDs:' \$(cut -d= -f2 $T/pids-nextest.txt | sort -u | wc -l) 'of' \$(wc -l < $T/pids-nextest.txt) 'tests'; done"
$C test_global_state.txt bash -c "echo '== cargo test'; LAB_GLOBAL=1 cargo +stable test -p testing-lab --test runner global; echo \"exit=\$?\"; echo '== cargo nextest run'; LAB_GLOBAL=1 cargo +stable nextest run -p testing-lab --test runner global; echo \"exit=\$?\""
$C test_retries.txt bash -c "echo '== cargo test'; LAB_FLAKY_FILE=$T/flaky-cargo cargo +stable test -p testing-lab --test runner flaky; echo \"exit=\$?\"; echo '== cargo nextest run --retries 2'; LAB_FLAKY_FILE=$T/flaky-nextest cargo +stable nextest run -p testing-lab --test runner --retries 2 flaky; echo \"exit=\$?\""
$C test_fail_fast.txt bash -c "echo '== nextest default (fail-fast), -j 1'; cargo +stable nextest run -p testing-lab --test runner --run-ignored all -j 1; echo \"exit=\$?\"; echo '== nextest --no-fail-fast, -j 1'; cargo +stable nextest run -p testing-lab --test runner --run-ignored all -j 1 --no-fail-fast; echo \"exit=\$?\"; echo '== cargo test, two failing binaries (--lib, --test runner)'; cargo +stable test -p testing-lab --lib --test runner -- --include-ignored; echo \"exit=\$?\"; echo '== cargo test --no-fail-fast, same binaries'; cargo +stable test -p testing-lab --lib --test runner --no-fail-fast -- --include-ignored; echo \"exit=\$?\""
$C test_partition.txt bash -c "for p in slice:1/2 slice:2/2 hash:1/2 hash:2/2 count:1/2; do echo \"== --partition \$p\"; cargo +stable nextest run -p testing-lab --test runner --partition \$p 2>&1 | grep -E 'PASS|Starting|Summary|warning|deprecat'; done"

# insta snapshot cycle
$C insta_1_first_run.txt bash -c "cargo +stable test -p testing-lab --test snapshots; echo \"exit=\$?\"; echo '== files'; ls testing-lab/tests/snapshots"
$C insta_2_accept.txt bash -c "echo '== accept with -p (not supported)'; cargo +stable insta accept -p testing-lab; echo \"exit=\$?\"; echo '== pending, then accept with --manifest-path'; cargo +stable insta pending-snapshots --manifest-path testing-lab/Cargo.toml; cargo +stable insta accept --manifest-path testing-lab/Cargo.toml; echo \"exit=\$?\"; echo '== files'; ls testing-lab/tests/snapshots; echo '== invoice_json_redacted.snap'; cat testing-lab/tests/snapshots/snapshots__invoice_json_redacted.snap"
$C insta_3_rerun.txt bash -c "cargo +stable test -p testing-lab --test snapshots; echo \"exit=\$?\""
$C insta_4_changed_output.txt bash -c "LAB_RECEIPT_V2=1 cargo +stable test -p testing-lab --test snapshots; echo \"exit=\$?\"; echo '== files'; ls testing-lab/tests/snapshots; cargo +stable insta reject --manifest-path testing-lab/Cargo.toml; echo '== files after reject'; ls testing-lab/tests/snapshots"
$C insta_5_ci.txt bash -c "CI=true LAB_RECEIPT_V2=1 cargo +stable test -p testing-lab --test snapshots; echo \"exit=\$?\"; echo '== files'; ls testing-lab/tests/snapshots"
$C insta_6_cargo_insta_test.txt bash -c "LAB_RECEIPT_V2=1 cargo +stable insta test -p testing-lab --test snapshots; echo \"exit=\$?\"; echo '== files'; ls testing-lab/tests/snapshots; cargo +stable insta reject --manifest-path testing-lab/Cargo.toml; echo '== files after reject'; ls testing-lab/tests/snapshots"

# doctests: nextest skips them
$C test_doctests.txt bash -c "echo '== cargo nextest list'; cargo +stable nextest list -p testing-lab; echo '== cargo test --doc'; cargo +stable test -p testing-lab --doc"
