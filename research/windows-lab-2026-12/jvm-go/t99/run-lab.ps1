# Re-runs the PostgreSQL concurrency lab (research/postgresql/concurrency-lab) on Windows x64,
# Docker Desktop linux/amd64, with pinned PostgreSQL tags, and stamps the wall-clock window.
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$OutputEncoding = [Text.Encoding]::UTF8
$node = "$env:LOCALAPPDATA\Programs\node-lab\24.22.1\node.exe"
$lab = 'D:\Company\labs-windows\jvm-go\t99\lab'
$out = "$lab\out"
$tags = @{ 16 = 'postgres:16.13'; 17 = 'postgres:17.12'; 18 = 'postgres:18.3'; 19 = 'postgres:19.0' }
$stamp = "$out\run-window.txt"
function Now { (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ') }
function Load { (wsl -d Ubuntu-24.04 -- cat /proc/loadavg) -join ' ' }
Set-Location $lab
"setup-start $(Now) loadavg $(Load)" | Out-File $stamp -Encoding utf8
foreach ($v in 16..19) {
  docker rm -f "pglab$v-x64" "pg2pc$v-x64" 2>$null | Out-Null
  docker run -d --name "pglab$v-x64" -e POSTGRES_HOST_AUTH_METHOD=trust -p "127.0.0.1:554${v}:5432" $tags[$v] | Out-Null
  docker run -d --name "pg2pc$v-x64" -e POSTGRES_HOST_AUTH_METHOD=trust -p "127.0.0.1:555${v}:5432" $tags[$v] -c max_prepared_transactions=5 | Out-Null
}
foreach ($v in 16..19) {
  foreach ($n in "pglab$v-x64", "pg2pc$v-x64") {
    for ($i = 0; $i -lt 300; $i++) {
      docker exec $n pg_isready -qh 127.0.0.1 2>$null
      if ($LASTEXITCODE -eq 0) { break }
      Start-Sleep -Milliseconds 200
    }
    $ver = docker exec $n psql -XAtU postgres -c 'SELECT version()'
    "ready $n $(Now) $ver" | Out-File $stamp -Append -Encoding utf8
  }
}
"lab-start $(Now) loadavg $(Load)" | Out-File $stamp -Append -Encoding utf8
foreach ($s in 'tx', 'locks', 'patterns', 'advisory', 'verify2', 'extra', 'artifact', 'cidx', 'driver') {
  foreach ($v in 16..19) {
    $t0 = Now
    & $node "$lab\$s.mjs" $v *> "$out\$s-$v.txt"
    "$s $v $t0 $(Now) exit=$LASTEXITCODE" | Out-File $stamp -Append -Encoding utf8
  }
}
foreach ($v in 16..19) {
  $env:PG2PC_PORT = "555$v"
  $t0 = Now
  & $node "$lab\patterns.mjs" $v *> "$out\2pc-$v.txt"
  "2pc $v $t0 $(Now) exit=$LASTEXITCODE" | Out-File $stamp -Append -Encoding utf8
}
Remove-Item Env:PG2PC_PORT
foreach ($v in 16..19) { docker logs "pglab$v-x64" *> "$out\serverlog-full-$v.txt" }
"lab-end $(Now) loadavg $(Load)" | Out-File $stamp -Append -Encoding utf8
foreach ($v in 16..19) { docker rm -f "pglab$v-x64" "pg2pc$v-x64" | Out-Null }
"cleanup-end $(Now)" | Out-File $stamp -Append -Encoding utf8
