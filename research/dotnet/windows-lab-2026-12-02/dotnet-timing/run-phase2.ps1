# run-phase2.ps1: the quiet-machine timing pass for agent-knowledge tracker items T-90 and T-91.
# Runs the timing probes (count.dll, pingpong.dll, expr.dll) and the BenchmarkDotNet suite, all built in phase 1, inside
# mcr.microsoft.com/dotnet/sdk:10.0.401 (linux/amd64, .NET runtime 10.0.12) with --network none.
# Why a container: Smart App Control blocks every locally built .NET assembly on this Windows host (both the apphost .exe
# and the .dll: "An Application Control policy has blocked this file"), so compiled C# cannot run natively here.
#
# Quiet criterion (Windows has no load average): before every run the driver samples
#   \Processor(_Total)\% Processor Time  and  \System\Processor Queue Length
# once a second for -SampleSeconds seconds. The machine counts as quiet when the mean processor time is below -MaxCpu
# percent and the mean queue length is below -MaxQueue. If it is not quiet, the driver waits 30 s and samples again, up to
# -MaxWaitMinutes; after that the run starts anyway and is flagged NOT-QUIET in quiet.csv and in its log.
# Every check is logged to quiet.csv; typeperf also logs both counters every 2 s for the whole session (counters.csv),
# and each container prints the Linux VM's /proc/loadavg before and after its probe.
#
# Usage (from any folder, on a machine nobody else is using):
#   pwsh -NoProfile -File D:\Company\labs-windows\dotnet-timing\run-phase2.ps1
#   options: -Repeats 2 -MaxCpu 10 -MaxQueue 2 -SampleSeconds 10 -MaxWaitMinutes 15 -SkipBdn -OnlyBdn
param(
  [int]$Repeats = 2,
  [double]$MaxCpu = 10,
  [double]$MaxQueue = 2,
  [int]$SampleSeconds = 10,
  [int]$MaxWaitMinutes = 15,
  [switch]$SkipBdn,
  [switch]$OnlyBdn,
  [switch]$Smoke,   # checks the driver itself: one quiet check and the non-timing pnse.dll, then stops
  [switch]$WxorX    # follow-up: expr.dll with and without DOTNET_EnableWriteXorExecute=0, twice each, then stops
)
$ErrorActionPreference = 'Stop'
$lab = $PSScriptRoot
$image = 'mcr.microsoft.com/dotnet/sdk:10.0.401'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$res = Join-Path $lab "results\phase2-$stamp"
New-Item -ItemType Directory -Force $res | Out-Null
$quietCsv = Join-Path $res 'quiet.csv'
'time,run,attempt,cpu_mean,cpu_max,queue_mean,queue_max,quiet' | Set-Content -Encoding utf8 $quietCsv

# ---- preflight
foreach ($p in 'count', 'pingpong', 'expr') { if (-not (Test-Path "$lab\out\$p\$p.dll")) { throw "missing $lab\out\$p\$p.dll: run build.sh first" } }
if (-not (Test-Path "$lab\bdn\bin\Release\net10.0\Bench.dll")) { throw 'missing bdn build: run build.sh first' }
docker image inspect $image --format '{{.Id}}' | Out-Null
if ($LASTEXITCODE -ne 0) { throw "image $image not present" }

# ---- environment record
$env1 = @(
  "started: $(Get-Date -Format o)",
  "host: $((Get-CimInstance Win32_OperatingSystem).Caption) build $((Get-CimInstance Win32_OperatingSystem).BuildNumber), $((Get-CimInstance Win32_Processor).Name), $([math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1)) GB",
  "power plan: $((powercfg /getactivescheme) -join ' ')",
  "battery status (2 = on AC): $((Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue).BatteryStatus)",
  "docker: $(docker version --format '{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}')",
  "docker VM: $(docker info --format 'NCPU={{.NCPU}} MemTotal={{.MemTotal}} Kernel={{.KernelVersion}}')",
  "image: $image $(docker image inspect $image --format '{{index .RepoDigests 0}}')",
  "quiet criterion: mean % Processor Time < $MaxCpu and mean Processor Queue Length < $MaxQueue over $SampleSeconds one-second samples"
)
$env1 | Set-Content -Encoding utf8 (Join-Path $res 'environment.txt')
$env1

function Test-Quiet([string]$run) {
  $deadline = (Get-Date).AddMinutes($MaxWaitMinutes); $attempt = 0
  while ($true) {
    $attempt++
    $s = Get-Counter -Counter '\Processor(_Total)\% Processor Time', '\System\Processor Queue Length' -SampleInterval 1 -MaxSamples $SampleSeconds
    $cpu = $s.CounterSamples | Where-Object Path -like '*\% processor time' | Measure-Object CookedValue -Average -Maximum
    $q = $s.CounterSamples | Where-Object Path -like '*\processor queue length' | Measure-Object CookedValue -Average -Maximum
    $quiet = ($cpu.Average -lt $MaxCpu) -and ($q.Average -lt $MaxQueue)
    $flag = if ($quiet) { 'quiet' } elseif ((Get-Date) -ge $deadline) { 'NOT-QUIET' } else { 'wait' }
    $line = '{0},{1},{2},{3:F1},{4:F1},{5:F2},{6:F0},{7}' -f (Get-Date -Format o), $run, $attempt, $cpu.Average, $cpu.Maximum, $q.Average, $q.Maximum, $flag
    Add-Content -Encoding utf8 $quietCsv $line
    Write-Host "  check $run #${attempt}: cpu mean $('{0:F1}' -f $cpu.Average)% max $('{0:F1}' -f $cpu.Maximum)%, queue mean $('{0:F2}' -f $q.Average) max $($q.Maximum) -> $flag"
    if ($flag -ne 'wait') { return $line }
    Start-Sleep -Seconds 30
  }
}

function Invoke-Run([string]$name, [string[]]$envVars, [string]$command, [switch]$Nuget) {
  $log = Join-Path $res "$name.txt"
  Write-Host "== $name"
  $check = Test-Quiet $name
  $dockerArgs = @('run', '--rm', '--network', 'none', '-e', 'DOTNET_CLI_TELEMETRY_OPTOUT=1', '-e', 'DOTNET_NOLOGO=true', '-v', "${lab}:/lab")
  if ($Nuget) { $dockerArgs += @('-v', "${lab}\nuget-packages:/root/.nuget/packages") }
  foreach ($e in $envVars) { $dockerArgs += @('-e', $e) }
  $inner = "echo ""vm loadavg before: `$(cat /proc/loadavg)""; $command; echo ""exit `$?""; echo ""vm loadavg after: `$(cat /proc/loadavg)"""
  $dockerArgs += @('-w', '/lab', $image, 'sh', '-c', $inner)
  $sw = [Diagnostics.Stopwatch]::StartNew()
  @("# $name | started $(Get-Date -Format o) | env: $($envVars -join ' ') | pre-run check: $check") | Set-Content -Encoding utf8 $log
  $ErrorActionPreference = 'Continue'   # docker writes progress to stderr; never stop on it
  & docker @dockerArgs *>> $log
  $ErrorActionPreference = 'Stop'
  Add-Content -Encoding utf8 $log "# finished $(Get-Date -Format o), $([int]$sw.Elapsed.TotalSeconds) s"
  Write-Host "   done in $([int]$sw.Elapsed.TotalSeconds) s -> $log"
}

$typeperf = Start-Process -FilePath "$env:WINDIR\System32\typeperf.exe" -PassThru -WindowStyle Hidden -ArgumentList @(
  '"\Processor(_Total)\% Processor Time"', '"\System\Processor Queue Length"', '-si', '2', '-f', 'CSV', '-y', '-o', "`"$res\counters.csv`"")
$total = [Diagnostics.Stopwatch]::StartNew()
try {
  if ($Smoke) { $MaxWaitMinutes = 0; Invoke-Run 'smoke-pnse' @('DOTNET_EnableAVX2=0') 'dotnet /lab/out/pnse/pnse.dll'; $Repeats = 0; $OnlyBdn = $true }
  if ($WxorX) {
    for ($r = 1; $r -le 2; $r++) {
      Invoke-Run "expr-wxorx-default-$r" @() 'dotnet /lab/out/expr/expr.dll'
      Invoke-Run "expr-wxorx-off-$r" @('DOTNET_EnableWriteXorExecute=0') 'dotnet /lab/out/expr/expr.dll'
    }
    $Repeats = 0; $OnlyBdn = $true; $SkipBdn = $true
  }
  for ($r = 1; $r -le $Repeats; $r++) {
    if (-not $OnlyBdn) {
      Invoke-Run "count-default-$r" @() 'dotnet /lab/out/count/count.dll'
      Invoke-Run "count-readytorun0-$r" @('DOTNET_ReadyToRun=0') 'dotnet /lab/out/count/count.dll'
      Invoke-Run "count-hwintrinsic0-$r" @('DOTNET_EnableHWIntrinsic=0') 'dotnet /lab/out/count/count.dll'
      Invoke-Run "count-avx2-0-$r" @('DOTNET_EnableAVX2=0') 'dotnet /lab/out/count/count.dll'
      Invoke-Run "pingpong-$r" @() 'dotnet /lab/out/pingpong/pingpong.dll'
      Invoke-Run "expr-$r" @() 'dotnet /lab/out/expr/expr.dll'
    }
    if (-not $SkipBdn) {
      foreach ($class in 'Strings', 'Concat', 'Lookups', 'Sequences') {
        Invoke-Run "bdn-$class-$r" @() "cd /lab/bdn && dotnet bin/Release/net10.0/Bench.dll --filter '*$class*' --artifacts /lab/results/phase2-$stamp/bdn-$class-$r" -Nuget
      }
    }
  }
  if (-not $OnlyBdn) { Invoke-Run 'count-shortwarmup' @() 'dotnet /lab/out/count/count.dll --short' }
}
finally {
  if ($typeperf -and -not $typeperf.HasExited) { Stop-Process -Id $typeperf.Id -Force }
  Add-Content -Encoding utf8 (Join-Path $res 'environment.txt') "finished: $(Get-Date -Format o), total $([int]$total.Elapsed.TotalMinutes) min"
}
Write-Host "All runs finished in $([int]$total.Elapsed.TotalMinutes) min. Results: $res"
Import-Csv $quietCsv | Format-Table -AutoSize
