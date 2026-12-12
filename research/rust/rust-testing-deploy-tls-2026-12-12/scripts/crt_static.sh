#!/usr/bin/env bash
# Second half of deploy.sh: release and deploy built with +crt-static, then the DLL imports
# of all four binaries. Needs target/prof from deploy_matrix.sh.
set -u
cd "$(dirname "$0")/.."
export CARGO_TERM_COLOR=never CRATES="${CRATES:-tokio tokio-rustls rustls rcgen aws-lc-rs aws-lc-sys}"
scripts/capture.sh deploy_crt_static.txt bash -c '
  DUMPBIN="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/VC/Tools/MSVC/14.52.37025/bin/Hostx64/x64/dumpbin.exe"
  export RUSTFLAGS="-C target-feature=+crt-static"
  echo "RUSTFLAGS=$RUSTFLAGS"
  for p in release deploy; do
    rm -rf target/crt/$p
    t0=$(date +%s.%N); cargo +stable build -q -p deploy-lab --profile $p --target-dir target/crt; t1=$(date +%s.%N)
    printf "%-10s +crt-static build %6.1f s  exe %9d bytes  run: %s\n" $p "$(awk "BEGIN{print $t1-$t0}")" "$(stat -c %s target/crt/$p/deploy-lab.exe)" "$(target/crt/$p/deploy-lab.exe)"
  done
  for f in target/prof/release target/crt/release target/prof/deploy target/crt/deploy; do
    echo "== dumpbin /dependents $f/deploy-lab.exe"
    "$DUMPBIN" -nologo -dependents "$(cygpath -w $f/deploy-lab.exe)" | grep -i "\.dll"
  done
'
