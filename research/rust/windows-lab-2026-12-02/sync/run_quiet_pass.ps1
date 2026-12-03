# T-79 quiet pass: the three timing passes of synchronization-patterns-deep-dive.md §4.2 on this Windows machine,
# in rustlab-bp:1 (linux/amd64, Docker Desktop's WSL 2 VM), then aggregate.py and paired_wins.py.
# Each pass starts only when the VM's one-minute load average is below -MaxLoad AND the Windows-side CPU use,
# averaged over 10 s, is below -MaxHostCpu (the VM's load average does not see Windows processes).
# --cpuset-cpus=0-7 gives the container 8 CPUs, as on the 8-CPU macOS lab, so y10 and rayon use 8 threads
# and the parsers' "thread::scope 8 chunks" pattern matches; the other programs use 8 threads by design.
# -Smoke runs the same steps on ..\sync-smoke (tiny counts) with no gate, to check that everything runs.
param([double]$MaxLoad = 3.0, [double]$MaxHostCpu = 15, [switch]$Smoke)
$dir = if ($Smoke) { Join-Path (Split-Path $PSScriptRoot) 'sync-smoke' } else { $PSScriptRoot }
$py = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
function Get-VmLoad { (docker run --rm --network none debian:trixie-slim cat /proc/loadavg).Trim() }
function Get-HostCpu {
  $s = 1..5 | ForEach-Object { (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime; Start-Sleep 2 }
  [math]::Round(($s | Measure-Object -Average).Average, 1)
}
function Wait-Quiet {
  while ($true) {
    $load = Get-VmLoad; $cpu = Get-HostCpu; $one = [double]($load.Split(' ')[0])
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz') VM load averages: $(($load.Split(' ')[0..2]) -join ' '); Windows CPU (10 s average): $cpu%"
    if ($Smoke -or ($one -lt $MaxLoad -and $cpu -lt $MaxHostCpu)) { return $line }
    Write-Host "waiting for a quiet machine: $line"; Start-Sleep 30
  }
}
function Invoke-Pass([string]$script, [string]$out) {
  $head = Wait-Quiet
  $t = Get-Date
  $body = docker run --rm --network none -e CARGO_NET_OFFLINE=true --cpuset-cpus=0-7 -v rustlab-cargo:/usr/local/cargo/registry -v "${dir}:/lab" -w /lab rustlab-bp:1 sh $script 2>&1
  $tail = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz') VM load averages: $((Get-VmLoad).Split(' ')[0..2] -join ' ') (pass took $([int]((Get-Date) - $t).TotalSeconds) s)"
  @($head) + $body + @($tail) | Set-Content -Encoding utf8NoBOM (Join-Path $dir $out)
}
$start = Get-Date
Invoke-Pass 'run_sync_time.sh' 'out_sync_time.txt'
Invoke-Pass 'run_sync_repeat.sh' 'out_sync_repeat.txt'
Push-Location $dir
try {
  & $py -I aggregate.py | Set-Content -Encoding utf8NoBOM out_aggregate.txt
  & $py -I paired_wins.py | Set-Content -Encoding utf8NoBOM out_paired_wins.txt
} finally { Pop-Location }
"quiet pass finished in $([int]((Get-Date) - $start).TotalSeconds) s; outputs in $dir (out_sync_time.txt, out_sync_repeat.txt, out_aggregate.txt, out_paired_wins.txt)"
