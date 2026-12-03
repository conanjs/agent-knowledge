# run-phase2-native.ps1: the quiet-machine timing pass of run-phase2.ps1, run natively on Windows 11 x64
# (Smart App Control off) instead of in the linux/amd64 container. Same probes (count, pingpong, expr), same
# BenchmarkDotNet classes, same repeats and the same quiet criterion, so the native rows sit next to the container rows.
# Build first: pwsh -NoProfile -File build-native.ps1  (outputs out-native\, bdn-native\, nuget-packages-win\).
#
# Quiet criterion (Windows has no load average): before every run the driver samples
#   \Processor(_Total)\% Processor Time  and  \System\Processor Queue Length
# once a second for -SampleSeconds seconds; quiet = mean CPU below -MaxCpu % and mean queue below -MaxQueue. If not
# quiet it waits 30 s and samples again, up to -MaxWaitMinutes; then it runs anyway and flags NOT-QUIET in quiet.csv.
# typeperf logs both counters every 2 s for the whole session (counters.csv).
#
# Usage (on a machine nobody else is using):
#   pwsh -NoProfile -File D:\Company\labs-windows\dotnet-timing\run-phase2-native.ps1
#   options: -Repeats 2 -MaxCpu 10 -MaxQueue 2 -SampleSeconds 10 -MaxWaitMinutes 15 -SkipBdn -OnlyBdn -Smoke -WxorX
param(
  [int]$Repeats = 2,
  [double]$MaxCpu = 10,
  [double]$MaxQueue = 2,
  [int]$SampleSeconds = 10,
  [int]$MaxWaitMinutes = 15,
  [switch]$SkipBdn,
  [switch]$OnlyBdn,
  [switch]$Smoke,   # checks the driver: one quiet check, pnse.dll, and a BenchmarkDotNet --dry run of Concat; no timing
  [switch]$WxorX    # follow-up: expr.dll with and without DOTNET_EnableWriteXorExecute=0, twice each, then stops
)
$ErrorActionPreference = 'Stop'
$lab = $PSScriptRoot
$dotnet = Join-Path $env:LOCALAPPDATA 'Microsoft\dotnet\dotnet.exe'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$res = Join-Path $lab "results\phase2-native-$stamp"
New-Item -ItemType Directory -Force $res | Out-Null
$quietCsv = Join-Path $res 'quiet.csv'
'time,run,attempt,cpu_mean,cpu_max,queue_mean,queue_max,quiet' | Set-Content -Encoding utf8 $quietCsv

# ---- preflight
foreach ($p in 'count', 'pingpong', 'expr', 'pnse') { if (-not (Test-Path "$lab\out-native\$p\$p.dll")) { throw "missing $lab\out-native\$p\$p.dll: run build-native.ps1 first" } }
if (-not (Test-Path "$lab\bdn-native\bin\Release\net10.0\Bench.dll")) { throw 'missing bdn-native build: run build-native.ps1 first' }
$sac = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy' -ErrorAction SilentlyContinue).VerifiedAndReputablePolicyState
if ($sac -ne 0) { throw "Smart App Control is not off (VerifiedAndReputablePolicyState=$sac): locally built code cannot start" }

# ---- environment record
$os = Get-CimInstance Win32_OperatingSystem
$env1 = @(
  "started: $(Get-Date -Format o)",
  "host: $($os.Caption) build $($os.BuildNumber), $((Get-CimInstance Win32_Processor).Name), $([math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1)) GB",
  "power plan: $((powercfg /getactivescheme) -join ' ')",
  "battery status (2 = on AC): $((Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue).BatteryStatus)",
  "Smart App Control VerifiedAndReputablePolicyState: $sac (0 = off)",
  "dotnet: $(& $dotnet --version) at $dotnet; runtimes: $((& $dotnet --list-runtimes | Where-Object { $_ -like 'Microsoft.NETCore.App*' }) -join '; ')",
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

# Runs one command natively with the given DOTNET_* variables set for that process only.
function Invoke-Run([string]$name, [string[]]$envVars, [string[]]$arguments, [string]$workDir = $lab) {
  $log = Join-Path $res "$name.txt"
  Write-Host "== $name"
  $check = Test-Quiet $name
  @("# $name | started $(Get-Date -Format o) | env: $($envVars -join ' ') | pre-run check: $check") | Set-Content -Encoding utf8 $log
  $saved = @{}
  foreach ($e in $envVars) { $k, $v = $e -split '=', 2; $saved[$k] = [Environment]::GetEnvironmentVariable($k); [Environment]::SetEnvironmentVariable($k, $v) }
  $sw = [Diagnostics.Stopwatch]::StartNew()
  Push-Location $workDir
  try {
    $ErrorActionPreference = 'Continue'
    & $dotnet @arguments *>> $log
    Add-Content -Encoding utf8 $log "exit $LASTEXITCODE"
    $ErrorActionPreference = 'Stop'
  }
  finally {
    Pop-Location
    # PowerShell turns $null into '' for a string argument, so remove unset variables explicitly
    foreach ($k in $saved.Keys) { if ($null -eq $saved[$k]) { Remove-Item "env:$k" -ErrorAction SilentlyContinue } else { [Environment]::SetEnvironmentVariable($k, $saved[$k]) } }
  }
  Add-Content -Encoding utf8 $log "# finished $(Get-Date -Format o), $([int]$sw.Elapsed.TotalSeconds) s"
  Write-Host "   done in $([int]$sw.Elapsed.TotalSeconds) s -> $log"
}

$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'; $env:DOTNET_NOLOGO = 'true'
$env:NUGET_PACKAGES = Join-Path $lab 'nuget-packages-win'
$typeperf = Start-Process -FilePath "$env:WINDIR\System32\typeperf.exe" -PassThru -WindowStyle Hidden -ArgumentList @(
  '"\Processor(_Total)\% Processor Time"', '"\System\Processor Queue Length"', '-si', '2', '-f', 'CSV', '-y', '-o', "`"$res\counters.csv`"")
$total = [Diagnostics.Stopwatch]::StartNew()
$o = "$lab\out-native"
try {
  if ($Smoke) {
    $MaxWaitMinutes = 0
    Invoke-Run 'smoke-pnse' @('DOTNET_EnableAVX2=0') @("$o\pnse\pnse.dll")
    Invoke-Run 'smoke-bdn-dry-Concat' @() @('bin\Release\net10.0\Bench.dll', '--dry', '--filter', '*Concat*', '--artifacts', "$res\smoke-bdn-dry-Concat") "$lab\bdn-native"
    $Repeats = 0; $OnlyBdn = $true
  }
  if ($WxorX) {
    for ($r = 1; $r -le 2; $r++) {
      Invoke-Run "expr-wxorx-default-$r" @() @("$o\expr\expr.dll")
      Invoke-Run "expr-wxorx-off-$r" @('DOTNET_EnableWriteXorExecute=0') @("$o\expr\expr.dll")
    }
    $Repeats = 0; $OnlyBdn = $true; $SkipBdn = $true
  }
  for ($r = 1; $r -le $Repeats; $r++) {
    if (-not $OnlyBdn) {
      Invoke-Run "count-default-$r" @() @("$o\count\count.dll")
      Invoke-Run "count-readytorun0-$r" @('DOTNET_ReadyToRun=0') @("$o\count\count.dll")
      Invoke-Run "count-hwintrinsic0-$r" @('DOTNET_EnableHWIntrinsic=0') @("$o\count\count.dll")
      Invoke-Run "count-avx2-0-$r" @('DOTNET_EnableAVX2=0') @("$o\count\count.dll")
      Invoke-Run "pingpong-$r" @() @("$o\pingpong\pingpong.dll")
      Invoke-Run "expr-$r" @() @("$o\expr\expr.dll")
    }
    if (-not $SkipBdn) {
      foreach ($class in 'Strings', 'Concat', 'Lookups', 'Sequences') {
        Invoke-Run "bdn-$class-$r" @() @('bin\Release\net10.0\Bench.dll', '--filter', "*$class*", '--artifacts', "$res\bdn-$class-$r") "$lab\bdn-native"
      }
    }
  }
  if (-not $OnlyBdn) { Invoke-Run 'count-shortwarmup' @() @("$o\count\count.dll", '--short') }
}
finally {
  if ($typeperf -and -not $typeperf.HasExited) { Stop-Process -Id $typeperf.Id -Force }
  Add-Content -Encoding utf8 (Join-Path $res 'environment.txt') "finished: $(Get-Date -Format o), total $([int]$total.Elapsed.TotalMinutes) min"
}
Write-Host "All runs finished in $([int]$total.Elapsed.TotalMinutes) min ($([int]$total.Elapsed.TotalSeconds) s). Results: $res"
Import-Csv $quietCsv | Format-Table -AutoSize
