#!/usr/bin/env bash
# Two rounds of clean builds of deploy-lab per release profile, then release and
# deploy again with +crt-static, and the DLLs each binary imports
# (dumpbin from VS Build Tools 18, MSVC 14.52.37025). About 20 minutes.
set -u
cd "$(dirname "$0")/.."
export CARGO_TERM_COLOR=never CRATES="tokio tokio-rustls rustls rcgen aws-lc-rs aws-lc-sys"
cargo +stable fetch -q
scripts/capture.sh deploy_profiles.txt bash -c "scripts/deploy_matrix.sh target/prof round1; scripts/deploy_matrix.sh target/prof round2"
scripts/crt_static.sh
