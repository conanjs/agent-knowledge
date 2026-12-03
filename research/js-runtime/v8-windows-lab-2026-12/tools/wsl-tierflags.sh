#!/usr/bin/env bash
# wsl-tierflags.sh: T-55 step 1 on native Linux x64 (WSL 2): the default of each tier flag in each Linux build.
for n in ~/node-lab/node-v24.22.1-linux-x64/bin/node ~/node-lab/node-v24.22.3-linux-x64/bin/node ~/node-pc/node-v24.22.3-linux-x64-pointer-compression/bin/node; do
  echo "== ${n/#$HOME/~}: $("$n" -p 'process.version + " V8 " + process.versions.v8 + " pc=" + process.config.variables.v8_enable_pointer_compression')"
  "$n" --v8-options | grep -A1 -E '^  --(turbofan|maglev|sparkplug|turboshaft) \(' | grep -o 'default: .*'
done
grep -m1 'model name' /proc/cpuinfo
echo "cpu flags: $(grep -o -w -E 'avx2|avx512f|sse4_2' /proc/cpuinfo | sort -u | tr '\n' ' ')"
echo "kernel: $(uname -r), $(nproc) CPUs, $(awk '/MemTotal/ {printf "%.1f GiB", $2/1048576}' /proc/meminfo)"
. /etc/os-release; echo "os: $PRETTY_NAME"
