# Runtime behaviours of the lab server on Windows, natively: tower-layer limits, blocking vs
# spawn_blocking, pool exhaustion, cancellation mid-query, graceful shutdown, checked vs runtime
# queries. Prints every request with its exact output, then each server's numbered event log.
# Usage: pwsh -File run-windows.ps1 -Bin <folder with async-http-lab.exe and send-ctrl-c.exe>
# Needs: curl.exe, docker (for psql in the PostgreSQL container), the schema from setup.sql.
# Work files (server logs, request bodies) go to %TEMP%\async-http-lab-work.
param(
  [Parameter(Mandatory)][string]$Bin,
  [string]$DatabaseUrl = 'postgres://lab:labpw@127.0.0.1:55421/lab',
  [string]$PgContainer = 'r1203-b2-t121-pg'
)
$ErrorActionPreference = 'Continue'
$work = Join-Path ([IO.Path]::GetTempPath()) 'async-http-lab-work'
Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
New-Item -ItemType Directory $work | Out-Null
$server = Join-Path $Bin 'async-http-lab.exe'
$sendCtrlC = Join-Path $Bin 'send-ctrl-c.exe'
$base = 'http://127.0.0.1:3000'
$knobs = 'WORKERS', 'POOL_MAX', 'ACQUIRE_TIMEOUT_MS', 'REQUEST_TIMEOUT_MS', 'BODY_LIMIT', 'STATEMENT_TIMEOUT_MS', 'ONLY_CTRL_C'

# The server runs in its own hidden console (cmd /c through ShellExecute), so the Ctrl+C that
# send-ctrl-c delivers to that console reaches the server and never this PowerShell.
function Start-Server([string]$Name, [hashtable]$Settings = @{}) {
  $log = Join-Path $work "$Name.log"
  $env:DATABASE_URL = $DatabaseUrl
  foreach ($k in $knobs) { [Environment]::SetEnvironmentVariable($k, $null) }
  foreach ($k in $Settings.Keys) { [Environment]::SetEnvironmentVariable($k, [string]$Settings[$k]) }
  $shown = ($Settings.GetEnumerator() | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join ' '
  Write-Host "`$ $(("$shown async-http-lab.exe").Trim())   (server '$Name', own console)"
  $p = Start-Process cmd.exe -ArgumentList '/d', '/c', "`"`"$server`" > `"$log`" 2>&1`"" -WindowStyle Hidden -PassThru
  $null = $p.Handle
  foreach ($k in $knobs) { [Environment]::SetEnvironmentVariable($k, $null) }
  for ($i = 0; $i -lt 150; $i++) {
    if ((Test-Path $log) -and (Select-String -Path $log -Pattern 'listening on' -Quiet)) { break }
    Start-Sleep -Milliseconds 100
  }
  [pscustomobject]@{ Process = $p; Log = $log; Name = $Name }
}

function Stop-Server($s) {
  '$ send-ctrl-c <server console pid>'
  & $sendCtrlC $s.Process.Id
  "send-ctrl-c exit=$LASTEXITCODE"
  if (-not $s.Process.WaitForExit(20000)) {
    'server did not exit within 20 s; killing it'
    Stop-Process -Id $s.Process.Id -Force
  }
}

function Show-ServerLog($s) {
  "-- server log ($($s.Name))"
  Get-Content $s.Log
}

# Shows arguments the way they would be typed: quoted when they contain a space.
function Format-Args([string[]]$A) { ($A | ForEach-Object { if ($_ -match ' ') { "'$_'" } else { $_ } }) -join ' ' }

function Invoke-Curl([string[]]$CurlArgs) {
  "`$ curl $(Format-Args $CurlArgs)"
  $out = & curl.exe -sS -w '[HTTP %{http_code}]\n' @CurlArgs 2>&1 | ForEach-Object { "$_" }
  $code = $LASTEXITCODE
  $out
  "curl exit=$code"
}

function Start-Curl([string]$Name, [string[]]$CurlArgs) {
  $o = Join-Path $work "$Name.out"; $e = Join-Path $work "$Name.err"
  $argv = @('-sS', '-w', '"[HTTP %{http_code}]\n"') + $CurlArgs
  $p = Start-Process curl.exe -ArgumentList $argv -RedirectStandardOutput $o -RedirectStandardError $e -PassThru -NoNewWindow
  $null = $p.Handle
  Write-Host "`$ curl $(Format-Args $CurlArgs) &   (background: $Name)"
  [pscustomobject]@{ P = $p; Out = $o; Err = $e; Name = $Name }
}

function Wait-Curl($c) {
  $c.P.WaitForExit()
  "-- background request $($c.Name):"
  Get-Content $c.Out
  Get-Content $c.Err
  "curl exit=$($c.P.ExitCode)"
}

function Show-PgActivity {
  "`$ psql -c `"SELECT pid, state, wait_event, query FROM pg_stat_activity WHERE application_name = 'async-http-lab'`""
  docker exec $PgContainer psql -U lab -d lab -c "SELECT pid, state, wait_event, query FROM pg_stat_activity WHERE application_name = 'async-http-lab' ORDER BY pid"
}

$started = [DateTime]::UtcNow
"# $([Environment]::OSVersion.VersionString) $([Runtime.InteropServices.RuntimeInformation]::OSArchitecture), native, Smart App Control off; pwsh $($PSVersionTable.PSVersion)"
"# $((& curl.exe -V | Select-Object -First 1))"
"start $($started.ToString('yyyy-MM-ddTHH:mm:ssZ'))"

''
'== 1. Request timeout and body limit (tower_http TimeoutLayer, RequestBodyLimitLayer)'
$s = Start-Server 'limits' @{ REQUEST_TIMEOUT_MS = 1000; BODY_LIMIT = 1024 }
[IO.File]::WriteAllBytes((Join-Path $work 'body-500.bin'), [byte[]]::new(500))
[IO.File]::WriteAllBytes((Join-Path $work 'body-2000.bin'), [byte[]]::new(2000))
Invoke-Curl @("$base/slow/200")
Invoke-Curl @('-i', "$base/slow/3000")
Push-Location $work
Invoke-Curl @('-X', 'POST', '--data-binary', '@body-500.bin', "$base/upload")
Invoke-Curl @('-i', '-X', 'POST', '--data-binary', '@body-2000.bin', "$base/upload")
Invoke-Curl @('-i', '-X', 'POST', '-H', 'Transfer-Encoding: chunked', '--data-binary', '@body-2000.bin', "$base/upload")
Pop-Location
Stop-Server $s
Show-ServerLog $s

''
'== 2. A blocking handler against spawn_blocking, on a runtime with one worker thread'
$s = Start-Server 'blocking' @{ WORKERS = 1 }
$c = Start-Curl 'block' @("$base/block/2000")
Start-Sleep -Milliseconds 500
Invoke-Curl @("$base/health")
Wait-Curl $c
$c = Start-Curl 'spawn-blocking' @("$base/spawn-blocking/2000")
Start-Sleep -Milliseconds 500
Invoke-Curl @("$base/health")
Wait-Curl $c
Stop-Server $s
Show-ServerLog $s

''
'== 3. Pool exhausted: max_connections=2, acquire_timeout=1 s, three requests that each hold a connection for 3 s'
$s = Start-Server 'pool' @{ POOL_MAX = 2; ACQUIRE_TIMEOUT_MS = 1000; REQUEST_TIMEOUT_MS = 10000 }
$c1 = Start-Curl 'db-a' @("$base/db/sleep/3")
$c2 = Start-Curl 'db-b' @("$base/db/sleep/3")
$c3 = Start-Curl 'db-c' @("$base/db/sleep/3")
Wait-Curl $c1; Wait-Curl $c2; Wait-Curl $c3
Invoke-Curl @("$base/db/stats")
Stop-Server $s
Show-ServerLog $s

''
'== 4a. Request cancelled by the timeout layer mid-query: max_connections=1, request timeout 2 s, pg_sleep(8)'
$s = Start-Server 'cancel-timeout' @{ POOL_MAX = 1; ACQUIRE_TIMEOUT_MS = 1000; REQUEST_TIMEOUT_MS = 2000 }
Invoke-Curl @("$base/db/sleep/8")
Show-PgActivity
Invoke-Curl @("$base/db/stats")
Invoke-Curl @("$base/db/sleep/0")
'(waiting 6 s for pg_sleep(8) to end on the server)'
Start-Sleep -Seconds 6
Show-PgActivity
Invoke-Curl @("$base/db/stats")
Invoke-Curl @("$base/db/sleep/0")
Stop-Server $s
Show-ServerLog $s

''
'== 4b. Client disconnects mid-query (curl --max-time 1), pg_sleep(6)'
$s = Start-Server 'cancel-disconnect' @{ POOL_MAX = 1; ACQUIRE_TIMEOUT_MS = 1000; REQUEST_TIMEOUT_MS = 10000 }
Invoke-Curl @('--max-time', '1', "$base/db/sleep/6")
Start-Sleep -Milliseconds 300
Show-PgActivity
Invoke-Curl @("$base/db/stats")
'(waiting 6 s for pg_sleep(6) to end on the server)'
Start-Sleep -Seconds 6
Show-PgActivity
Invoke-Curl @("$base/db/stats")
Stop-Server $s
Show-ServerLog $s

''
'== 4c. The fix: statement_timeout 1.5 s sent as a connection startup parameter, request timeout 5 s, pg_sleep(8)'
$s = Start-Server 'statement-timeout' @{ POOL_MAX = 1; ACQUIRE_TIMEOUT_MS = 1000; REQUEST_TIMEOUT_MS = 5000; STATEMENT_TIMEOUT_MS = 1500 }
Invoke-Curl @("$base/db/sleep/8")
Show-PgActivity
Invoke-Curl @("$base/db/stats")
Invoke-Curl @("$base/db/sleep/0")
Stop-Server $s
Show-ServerLog $s

''
'== 5. Graceful shutdown: Ctrl+C while GET /slow/3000 is in flight'
$s = Start-Server 'graceful'
$c = Start-Curl 'in-flight' @("$base/slow/3000")
Start-Sleep -Milliseconds 700
Stop-Server $s
Show-ServerLog $s
Wait-Curl $c
Invoke-Curl @("$base/health")

''
'== 5b. Graceful shutdown: the new request after the signal'
$s = Start-Server 'graceful-new'
$c = Start-Curl 'in-flight-2' @("$base/slow/3000")
Start-Sleep -Milliseconds 700
'$ send-ctrl-c <server console pid>'
& $sendCtrlC $s.Process.Id
"send-ctrl-c exit=$LASTEXITCODE"
Start-Sleep -Milliseconds 500
Invoke-Curl @("$base/health")
Wait-Curl $c
$null = $s.Process.WaitForExit(20000)
Show-ServerLog $s

''
'== 5c. Graceful shutdown with a request longer than the request timeout (2 s): GET /slow/6000'
$s = Start-Server 'graceful-timeout' @{ REQUEST_TIMEOUT_MS = 2000 }
$c = Start-Curl 'in-flight-3' @("$base/slow/6000")
Start-Sleep -Milliseconds 700
Stop-Server $s
Show-ServerLog $s
Wait-Curl $c

''
'== 6. Compile-time checked query against runtime queries'
$s = Start-Server 'queries'
Invoke-Curl @("$base/users/1")
Invoke-Curl @("$base/users/2")
Invoke-Curl @("$base/users/99")
Invoke-Curl @("$base/runtime/users/2")
Invoke-Curl @("$base/runtime/bad-column")
Invoke-Curl @("$base/runtime/bad-type/1")
Invoke-Curl @("$base/runtime/bad-type/2")
Stop-Server $s
Show-ServerLog $s

''
"end $([DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ'))"
