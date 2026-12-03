# Native Windows PostgreSQL servers for the Java JDBC lab (T-98) and the concurrency lab.
# usage: pg-servers.ps1 init|start|stop|status
# Each server: EDB Windows x64 zip binaries, own data dir, trust auth, listens on 127.0.0.1 only, run as the user.
param([Parameter(Mandatory)][ValidateSet('init','start','stop','status')][string]$Action)
$ErrorActionPreference = 'Stop'
$b = 'D:\Company\labs-windows\native-java'
# name, version, port, extra server options
$servers = @(
  @{ n='pglab16'; v='16.13'; p=55416; o='' },
  @{ n='pglab17'; v='17.12'; p=55417; o='' },
  @{ n='pglab18'; v='18.3';  p=55418; o='' },
  @{ n='pglab19'; v='19.0';  p=55419; o='' },
  @{ n='pg2pc16'; v='16.13'; p=55516; o='-c max_prepared_transactions=5' },
  @{ n='pg2pc17'; v='17.12'; p=55517; o='-c max_prepared_transactions=5' },
  @{ n='pg2pc18'; v='18.3';  p=55518; o='-c max_prepared_transactions=5' },
  @{ n='pg2pc19'; v='19.0';  p=55519; o='-c max_prepared_transactions=5' },
  @{ n='jdbc187'; v='18.7';  p=5432;  o='' }
)
foreach ($s in $servers) {
  $bin = "$b\pg\$($s.v)\pgsql\bin"
  $data = "$b\data\$($s.n)"
  $log = "$b\logs\$($s.n).log"
  switch ($Action) {
    'init' {
      if (Test-Path $data) { "$($s.n) exists"; continue }
      # TZ=UTC makes initdb write timezone 'UTC'-equivalent settings as the Docker image (no TZ) does.
      $env:TZ = 'UTC'
      & "$bin\initdb.exe" -D $data -U postgres -A trust -E UTF8 --locale=en-US 2>&1 | Out-File "$b\logs\$($s.n)-initdb.log" -Encoding utf8
      Remove-Item Env:TZ
      "$($s.n) initdb exit=$LASTEXITCODE"
    }
    'start' {
      $opts = "-c listen_addresses=127.0.0.1 -p $($s.p) $($s.o)".Trim()
      # Start through ShellExecute (Start-Process without redirection), so the server inherits no handle of this
      # shell: pg_ctl starts postgres with inherited handles, and an inherited pipe would never close.
      $ctl = "$b\logs\$($s.n)-pg_ctl.log"
      $p = Start-Process cmd.exe -WindowStyle Hidden -PassThru -ArgumentList "/d /c `"`"$bin\pg_ctl.exe`" -D `"$data`" -l `"$log`" -o `"$opts`" -w -t 60 start > `"$ctl`" 2>&1 < NUL`""
      $p.WaitForExit()
      "$($s.n) start exit=$($p.ExitCode) port=$($s.p) $((Get-Content $ctl -Tail 1))"
    }
    'stop' {
      & "$bin\pg_ctl.exe" -D $data -m fast -w stop 2>&1 | Select-Object -Last 1
      "$($s.n) stop exit=$LASTEXITCODE"
    }
    'status' {
      & "$bin\pg_ctl.exe" -D $data status 2>&1 | Select-Object -First 1
    }
  }
}
