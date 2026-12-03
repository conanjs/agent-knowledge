# T-79 wave B, natively on Windows: the passes of run_sync_time.sh (pass 1) and run_sync_repeat.sh (passes 2 and 3)
# of synchronization-patterns-deep-dive.md §4.2, run as Windows MSVC binaries, then aggregate.py and paired_wins.py.
# Differences from the Docker run (sync/run_quiet_pass.ps1):
# - binaries built with cargo +1.100.0 for x86_64-pc-windows-msvc, from the same Cargo.lock (--locked);
# - lib.rs has Windows versions of its /proc helpers (GetProcessTimes for y11's CPU time; no load average);
# - no CPU limit: the programs that fix their thread count use 8 threads as before, but rayon and y10's
#   thread::scope use available_parallelism, 12 here (it ignores affinity masks on Windows, so a mask would not give 8);
# - the parsers accept any chunk count ("thread::scope \d+ chunks") and open the outputs as UTF-8 (y18 prints µs);
# - the gate is the Windows CPU use only (averaged over 10 s), since there is no VM.
# -Smoke runs the same steps on ..\sync-smoke (tiny counts) with no gate, to check that everything runs.
param([double]$MaxHostCpu = 15, [switch]$Smoke)
$ErrorActionPreference = 'Stop'
$dir = if ($Smoke) { Join-Path (Split-Path $PSScriptRoot) 'sync-smoke' } else { $PSScriptRoot }
$py = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)   # read the programs' UTF-8 output (µs) as UTF-8
function Get-HostCpu {
  $s = 1..5 | ForEach-Object { (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime; Start-Sleep 2 }
  [math]::Round(($s | Measure-Object -Average).Average, 1)
}
function Wait-Quiet {
  while ($true) {
    $cpu = Get-HostCpu
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz') Windows CPU (10 s average): $cpu%"
    if ($Smoke -or $cpu -lt $MaxHostCpu) { return $line }
    Write-Host "waiting for a quiet machine: $line"; Start-Sleep 30
  }
}
function Invoke-Bin([string]$b) { & (Join-Path $dir "target\release\$b.exe") 2>&1 | ForEach-Object { "$_" } }
$time = 'y06_counters', 'y07_lock_kinds', 'y08_sharded_map', 'y02_worker_pool', 'y10_rayon', 'y05_config_reload', 'y18_actor'
function Invoke-Pass([scriptblock]$body, [string]$out) {
  $head = Wait-Quiet; $t = Get-Date
  $lines = & $body
  $tail = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz') Windows CPU (10 s average): $(Get-HostCpu)% (pass took $([int]((Get-Date) - $t).TotalSeconds) s)"
  @($head) + $lines + @($tail) | Set-Content -Encoding utf8NoBOM (Join-Path $dir $out)
}
$start = Get-Date
Push-Location $dir
try {
  $build = cargo +1.100.0 build --release --locked -q 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE -ne 0) { $build; throw "cargo build failed" }
  "$(rustc +1.100.0 -V); $((Get-CimInstance Win32_Processor).Name.Trim()); $([Environment]::ProcessorCount) logical CPUs"
  Invoke-Pass { '=== y11_spin_vs_block'; Invoke-Bin y11_spin_vs_block; foreach ($b in $time) { "=== $b"; Invoke-Bin $b } } 'out_sync_time.txt'
  Invoke-Pass { foreach ($pass in 2, 3) { foreach ($b in $time + 'y11_spin_vs_block') { "=== pass $pass $b"; Invoke-Bin $b } } } 'out_sync_repeat.txt'
  & $py -I -X utf8 aggregate.py | Set-Content -Encoding utf8NoBOM out_aggregate.txt
  & $py -I -X utf8 paired_wins.py | Set-Content -Encoding utf8NoBOM out_paired_wins.txt
} finally { Pop-Location }
"wave B finished in $([int]((Get-Date) - $start).TotalSeconds) s; outputs in $dir (out_sync_time.txt, out_sync_repeat.txt, out_aggregate.txt, out_paired_wins.txt)"
