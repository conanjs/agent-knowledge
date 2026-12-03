#!/bin/sh
# run-mac.sh: the T-91 timing pass on macOS arm64 (Apple M2), the macOS counterpart of run-phase2-native.ps1.
# Each run goes through quiet.sh (machine-wide lab lock, one-minute load average below LOAD_LIMIT, uptime before and after).
# Usage: sh run-mac.sh [probes|bdn|tensors|all]   (tensors = simd and count, which need System.Numerics.Tensors 10.0.12)
LAB=$(cd "$(dirname "$0")" && pwd)
export PATH=/opt/homebrew/opt/dotnet@10/bin:$PATH DOTNET_ROOT=/opt/homebrew/opt/dotnet@10/libexec DOTNET_CLI_TELEMETRY_OPTOUT=1
export LOAD_LIMIT=${LOAD_LIMIT:-2.0} LOAD_WAIT=${LOAD_WAIT:-1800}
Q="sh $LAB/quiet.sh"; O="$LAB/out"; R="$LAB/results-mac/${STAMP:-$(date +%Y%m%d-%H%M%S)}"; mkdir -p "$R"
{ date; uname -srvm; sw_vers; sysctl -n machdep.cpu.brand_string hw.ncpu hw.memsize; dotnet --version; dotnet --list-runtimes | grep NETCore.App; pmset -g batt | head -2; } > "$R/environment.txt" 2>&1
what=${1:-all}
for r in 1 2; do
  if [ "$what" = probes ] || [ "$what" = all ]; then
    $Q "$R/pingpong-$r" dotnet "$O/pingpong/pingpong.dll"
    $Q "$R/expr-$r" dotnet "$O/expr/expr.dll"
  fi
  if [ "$what" = tensors ] || [ "$what" = all ]; then
    $Q "$R/count-default-$r" dotnet "$O/count/count.dll"
    $Q "$R/count-readytorun0-$r" env DOTNET_ReadyToRun=0 dotnet "$O/count/count.dll"
    $Q "$R/count-hwintrinsic0-$r" env DOTNET_EnableHWIntrinsic=0 dotnet "$O/count/count.dll"
    $Q "$R/simd-$r" dotnet "$O/simd/simd.dll"
  fi
  if [ "$what" = bdn ] || [ "$what" = all ]; then
    for c in Strings Concat Lookups Sequences; do
      (cd "$LAB/bdn-native" && $Q "$R/bdn-$c-$r" dotnet bin/Release/net10.0/Bench.dll --filter "*$c*" --artifacts "$R/bdn-$c-$r")
    done
  fi
done
echo "done: $R"
