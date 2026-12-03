#!/bin/sh
# Phase 1, non-timing outputs only, inside mcr.microsoft.com/dotnet/sdk:10.0.401 (linux/amd64), run with --network none:
# the capability flags and correctness results of simd.dll and pnse.dll under each DOTNET_* setting, and the JIT's
# disassembly of the Vector128/Vector256/Vector<T> sum loops. Output: /lab/phase1/.
mkdir -p /lab/phase1
. /etc/os-release
echo "container: $PRETTY_NAME $(uname -m), kernel $(uname -r), loadavg $(cat /proc/loadavg)" > /lab/phase1/container.txt
for setting in default DOTNET_EnableAVX2=0 DOTNET_EnableHWIntrinsic=0; do
  for p in simd pnse; do
    echo "== $p, $setting"
    if [ "$setting" = default ]; then dotnet "/lab/out/$p/$p.dll"; else env "$setting" dotnet "/lab/out/$p/$p.dll"; fi
  done
done > /lab/phase1/flags-container.txt 2>&1
for setting in default DOTNET_EnableAVX2=0; do
  name=$(echo "$setting" | tr '=' '-')
  if [ "$setting" = default ]; then
    DOTNET_JitDisasm='K:V128 K:V256 K:VT' DOTNET_JitStdOutFile="/lab/phase1/jitdisasm-$name.txt" dotnet /lab/out/simd/simd.dll > /dev/null
  else
    env "$setting" DOTNET_JitDisasm='K:V128 K:V256 K:VT' DOTNET_JitStdOutFile="/lab/phase1/jitdisasm-$name.txt" dotnet /lab/out/simd/simd.dll > /dev/null
  fi
done
echo done
