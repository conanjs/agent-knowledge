# Load matrix for a quiet machine (nothing else running): 200 concurrent GET /db/sleep/0.1
# against the server for each pool size and acquire_timeout, natively on Windows.
# Prints, per setting, the count of each status line and first body line, then wall time and
# latency percentiles (p50, p99, max) from the `load` binary.
# Usage: pwsh -File quiet-wave.ps1 -Bin <folder with async-http-lab.exe, send-ctrl-c.exe, load.exe>
# Counts and latencies depend on timing: run only when the machine is otherwise idle.
param(
  [Parameter(Mandatory)][string]$Bin,
  [string]$DatabaseUrl = 'postgres://lab:labpw@127.0.0.1:55421/lab',
  [int]$Concurrency = 200,
  [string]$Path = '/db/sleep/0.1'
)
$ErrorActionPreference = 'Continue'
$work = Join-Path ([IO.Path]::GetTempPath()) 'async-http-lab-quiet'
Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
New-Item -ItemType Directory $work | Out-Null
$server = Join-Path $Bin 'async-http-lab.exe'

"# $([Environment]::OSVersion.VersionString), native; pwsh $($PSVersionTable.PSVersion); $Concurrency concurrent GET $Path"
"start $([DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ'))"
foreach ($poolMax in 5, 20) {
  foreach ($acquireMs in 1000, 5000) {
    ''
    "== POOL_MAX=$poolMax ACQUIRE_TIMEOUT_MS=$acquireMs REQUEST_TIMEOUT_MS=30000"
    $log = Join-Path $work "server-$poolMax-$acquireMs.log"
    $env:DATABASE_URL = $DatabaseUrl; $env:POOL_MAX = $poolMax; $env:ACQUIRE_TIMEOUT_MS = $acquireMs; $env:REQUEST_TIMEOUT_MS = 30000
    $p = Start-Process cmd.exe -ArgumentList '/d', '/c', "`"`"$server`" > `"$log`" 2>&1`"" -WindowStyle Hidden -PassThru
    $null = $p.Handle
    for ($i = 0; $i -lt 150; $i++) { if ((Test-Path $log) -and (Select-String -Path $log -Pattern 'listening on' -Quiet)) { break }; Start-Sleep -Milliseconds 100 }
    & (Join-Path $Bin 'load.exe') 127.0.0.1:3000 $Path $Concurrency
    & (Join-Path $Bin 'send-ctrl-c.exe') $p.Id
    if (-not $p.WaitForExit(30000)) { Stop-Process -Id $p.Id -Force }
    Get-Content $log | Select-Object -First 1
  }
}
Remove-Item Env:POOL_MAX, Env:ACQUIRE_TIMEOUT_MS, Env:REQUEST_TIMEOUT_MS -ErrorAction SilentlyContinue
''
"end $([DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ'))"
