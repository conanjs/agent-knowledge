# T-157: native Windows PostgreSQL servers for probe.mjs, one cluster per version.
# -PgRoot holds EDB's Windows x64 binary zips unpacked as <version>\pgsql\bin; -Work gets data\ and logs\.
# Trust authentication, 127.0.0.1 only, run as the user (no service). Ports: 16.13 56416, 17.12 56417, 18.3 56418,
# 18.7 56487, 19.0 56419.
# usage: servers.ps1 init|start|stop|status -PgRoot <dir> -Work <dir>
param(
  [Parameter(Mandatory)][ValidateSet('init','start','stop','status')][string]$Action,
  [Parameter(Mandatory)][string]$PgRoot,
  [Parameter(Mandatory)][string]$Work
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force "$Work\logs" | Out-Null
$servers = @(
  @{ v='16.13'; p=56416 }, @{ v='17.12'; p=56417 }, @{ v='18.3'; p=56418 }, @{ v='18.7'; p=56487 }, @{ v='19.0'; p=56419 }
)
foreach ($s in $servers) {
  $bin = "$PgRoot\$($s.v)\pgsql\bin"
  $data = "$Work\data\pg$($s.v)"
  $log = "$Work\logs\pg$($s.v).log"
  switch ($Action) {
    'init' {
      if (Test-Path $data) { "$($s.v) exists"; continue }
      $env:TZ = 'UTC' # timezone and log_timezone UTC, as in the Docker image
      & "$bin\initdb.exe" -D $data -U postgres -A trust -E UTF8 --locale=en-US 2>&1 | Out-File "$Work\logs\pg$($s.v)-initdb.log" -Encoding utf8
      Remove-Item Env:TZ
      "$($s.v) initdb exit=$LASTEXITCODE"
    }
    'start' {
      $opts = "-c listen_addresses=127.0.0.1 -p $($s.p)"
      # Start through ShellExecute (Start-Process without redirection) so that the server inherits no handle of this
      # shell: pg_ctl starts postgres with inherited handles, and an inherited pipe would never close.
      $ctl = "$Work\logs\pg$($s.v)-pg_ctl.log"
      $p = Start-Process cmd.exe -WindowStyle Hidden -PassThru -ArgumentList "/d /c `"`"$bin\pg_ctl.exe`" -D `"$data`" -l `"$log`" -o `"$opts`" -w -t 60 start > `"$ctl`" 2>&1 < NUL`""
      $p.WaitForExit()
      "$($s.v) start exit=$($p.ExitCode) port=$($s.p) $((Get-Content $ctl -Tail 1))"
    }
    'stop' {
      & "$bin\pg_ctl.exe" -D $data -m fast -w stop 2>&1 | Select-Object -Last 1
      "$($s.v) stop exit=$LASTEXITCODE"
    }
    'status' {
      & "$bin\pg_ctl.exe" -D $data status 2>&1 | Select-Object -First 1
    }
  }
}
