# S1 and S2 under vm.overcommit_memory 1, 0 and 2 (x86-64, Docker Desktop on Windows 11).
# The mode is kernel-wide and the WSL distributions share the kernel with Docker's containers, so it is set from WSL.
$sec = $PSScriptRoot; $out = "$sec\out_overcommit_x64.txt"
docker run -d --name t76a -v "${sec}:/lab" -w /lab rustlab-bp:1 sleep infinity | Out-Null
docker run -d --name t76b --memory=256m --memory-swap=256m -v "${sec}:/lab" -w /lab rustlab-bp:1 sleep infinity | Out-Null
docker exec t76a sh build_s1.sh; docker exec t76b sh build_sec3.sh   # built under the original mode (1)
function Run-Mode($m) {
  "######## vm.overcommit_memory=$m ($(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'))"
  "VM load average: $((wsl -d Ubuntu-24.04 -- cat /proc/loadavg).Trim())"
  docker exec t76a sh run_s1.sh
  "######## S2 in the container with --memory=256m --memory-swap=256m"
  docker exec t76b sh run_sec3_exec.sh
}
$log = @()
$log += Run-Mode 1
foreach ($m in 0, 2) {
  try {
    wsl -d Ubuntu-24.04 -u root -- sysctl -w vm.overcommit_memory=$m | Out-Null
    $log += Run-Mode $m
  } finally {
    wsl -d Ubuntu-24.04 -u root -- sysctl -w vm.overcommit_memory=1 | Out-Null
  }
}
$log += "######## restored: vm.overcommit_memory=$((wsl -d Ubuntu-24.04 -u root -- cat /proc/sys/vm/overcommit_memory).Trim()) (Ubuntu-24.04), $((docker exec t76a cat /proc/sys/vm/overcommit_memory).Trim()) (container)"
$log | Set-Content -Encoding utf8NoBOM $out
docker rm -f t76a t76b | Out-Null
