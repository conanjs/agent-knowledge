# T-24 lab runner (PowerShell 7). Waits for a quiet machine, then runs one command and logs it.
#   pwsh -NoProfile -File run.ps1 -Name pgo-run1 -Command 'dotnet run -c Release --no-build -- pgo --artifacts ...'
# Quiet: \Processor(_Total)\% Processor Time averaged over 2 seconds below 20%; up to 3 tries, 45 s apart.
# If no try is quiet, the command is not run and the script exits with 3.
param(
  [Parameter(Mandatory)] [string]$Name,
  [Parameter(Mandatory)] [string]$Command,
  [hashtable]$ExtraEnv = @{}
)
$ErrorActionPreference = 'Stop'
$lab = $PSScriptRoot
$log = Join-Path $lab 'runlog.txt'
$console = Join-Path $lab "logs\$Name.console.txt"

# Per-process settings only: restore from the lab package folder, no telemetry, no workload update check.
$env:NUGET_PACKAGES = 'D:\Company\labs-windows\dotnet-timing\nuget-packages-win'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = '1'
$env:DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE = '1'
Remove-Item Env:DOTNET_TieredPGO -ErrorAction SilentlyContinue
foreach ($k in $ExtraEnv.Keys) { Set-Item "Env:$k" $ExtraEnv[$k] }

function Write-Log([string]$line) { Add-Content -Path $log -Value ("{0:yyyy-MM-dd HH:mm:ss} {1}" -f (Get-Date), $line) }
function Get-Cpu { (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 2 -MaxSamples 1).CounterSamples[0].CookedValue }

$quiet = $false
for ($try = 1; $try -le 3; $try++) {
  $cpu = Get-Cpu
  if ($cpu -lt 20) { $quiet = $true; Write-Log ("{0}: quiet check try {1}: CPU {2:N1}% (2-s average), starting" -f $Name, $try, $cpu); break }
  Write-Log ("{0}: quiet check try {1}: CPU {2:N1}% (2-s average), not quiet" -f $Name, $try, $cpu)
  if ($try -lt 3) { Start-Sleep -Seconds 45 }
}
if (-not $quiet) { Write-Log "${Name}: not run, machine not quiet after 3 tries"; exit 3 }

$envNote = ($ExtraEnv.Keys | ForEach-Object { "$_=$($ExtraEnv[$_])" }) -join ' '
Write-Log "${Name}: start: $Command $(if ($envNote) { "[env $envNote]" })"
$sw = [Diagnostics.Stopwatch]::StartNew()
Push-Location $lab
try {
  Invoke-Expression "$Command 2>&1" | Tee-Object -FilePath $console | Out-Null
  $code = $LASTEXITCODE
} finally { Pop-Location }
$sw.Stop()
Write-Log ("{0}: end: exit code {1}, {2:N0} s, console output in logs\{0}.console.txt" -f $Name, $code, $sw.Elapsed.TotalSeconds)
exit $code
