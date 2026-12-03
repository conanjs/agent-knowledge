# Runs the PostgreSQL concurrency lab (research/postgresql/concurrency-lab) natively on Windows x64 against the
# native servers of pg-servers.ps1 (EDB zip binaries), in the order of the 2026-12-02 x86-64 container run,
# and stamps the wall-clock window. Windows has no load average: CPU % and processor queue length are recorded.
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$OutputEncoding = [Text.Encoding]::UTF8
$b = 'D:\Company\labs-windows\native-java'
$node = "$env:LOCALAPPDATA\Programs\node-lab\24.22.1\node.exe"
$lab = "$b\t99\lab"
$out = "$lab\out-win64"
$stamp = "$out\run-window.txt"
function Now { (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ') }
function Load {
  $cpu = (Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average
  $q = (Get-CimInstance Win32_PerfFormattedData_PerfOS_System).ProcessorQueueLength
  "cpu=$cpu% queue=$q"
}
$psql = @{ 16 = "$b\pg\16.13\pgsql\bin\psql.exe"; 17 = "$b\pg\17.12\pgsql\bin\psql.exe"; 18 = "$b\pg\18.3\pgsql\bin\psql.exe"; 19 = "$b\pg\19.0\pgsql\bin\psql.exe" }
Set-Location $lab
"setup-start $(Now) $(Load) node $(& $node --version)" | Out-File $stamp -Encoding utf8
foreach ($v in 16..19) {
  foreach ($port in "554$v", "555$v") {
    $ver = & $psql[$v] -XAt -h 127.0.0.1 -p $port -U postgres -c 'SELECT version()'
    $mpt = & $psql[$v] -XAt -h 127.0.0.1 -p $port -U postgres -c 'SHOW max_prepared_transactions'
    "ready $port $(Now) $ver max_prepared_transactions=$mpt" | Out-File $stamp -Append -Encoding utf8
  }
}
"lab-start $(Now) $(Load)" | Out-File $stamp -Append -Encoding utf8
foreach ($s in 'tx', 'locks', 'patterns', 'advisory', 'verify2', 'extra', 'artifact', 'cidx', 'driver') {
  foreach ($v in 16..19) {
    $log = "$b\logs\pglab$v.log"
    $before = (Get-Item $log).Length
    $t0 = Now
    & $node "$lab\$s.mjs" $v *> "$out\$s-$v.txt"
    "$s $v $t0 $(Now) exit=$LASTEXITCODE $(Load)" | Out-File $stamp -Append -Encoding utf8
    if ($s -eq 'locks') {
      Start-Sleep -Milliseconds 500
      $fs = [IO.File]::Open($log, 'Open', 'Read', 'ReadWrite')
      $fs.Seek($before, 'Begin') | Out-Null
      $buf = New-Object byte[] ($fs.Length - $before); $fs.Read($buf, 0, $buf.Length) | Out-Null; $fs.Close()
      [IO.File]::WriteAllBytes("$out\serverlog-locks-$v.txt", $buf)
    }
  }
}
foreach ($v in 16..19) {
  $env:PG2PC_PORT = "555$v"
  $t0 = Now
  & $node "$lab\patterns.mjs" $v *> "$out\2pc-$v.txt"
  "2pc $v $t0 $(Now) exit=$LASTEXITCODE $(Load)" | Out-File $stamp -Append -Encoding utf8
}
Remove-Item Env:PG2PC_PORT
"lab-end $(Now) $(Load)" | Out-File $stamp -Append -Encoding utf8
