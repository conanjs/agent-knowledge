# Windows-native JDBC fixture for the JDK 21 -> 25 lab: a disposable PostgreSQL (EDB Windows x64 zip) on
# 127.0.0.1:5432 with trust auth, then research/java/service-practices/JdbcBoundaryLab compiled with
# --release 21 and run on each JDK given. The data folder is created under -Work and deleted at the end.
# Usage: pwsh fixtures-jdbc-native.ps1 -PgBin <pgsql\bin> -Driver <postgresql-42.7.8.jar> -Work <new dir> -Jdk <jdk home>[,<jdk home>...]
param(
  [Parameter(Mandatory)][string]$PgBin,
  [Parameter(Mandatory)][string]$Driver,
  [Parameter(Mandatory)][string]$Work,
  [Parameter(Mandatory)][string[]]$Jdk
)
$ErrorActionPreference = 'Stop'
if (Test-Path $Work) { throw "work dir $Work must not exist" }
if (Get-NetTCPConnection -LocalPort 5432 -State Listen -ErrorAction SilentlyContinue) { throw 'port 5432 is in use' }
$hash = (Get-FileHash -Algorithm SHA256 $Driver).Hash.ToLower()
if ($hash -ne '2a32a9dcbc42d67a50ad3a0de5efd102c8d2be46720045f2cbd6689f160ab7c7') { throw "driver SHA-256 $hash" }
New-Item -ItemType Directory $Work | Out-Null
$data = Join-Path $Work 'data'
$log = Join-Path $Work 'pg.log'
$src = Join-Path $PSScriptRoot '..\service-practices\JdbcBoundaryLab.java'
$env:TZ = 'UTC'
& "$PgBin\initdb.exe" -D $data -U postgres -A trust -E UTF8 --locale=en-US *> (Join-Path $Work 'initdb.txt')
Remove-Item Env:TZ
# pg_ctl starts postgres with inherited handles: start it without a pipe, or the caller waits for the server.
$p = Start-Process "$PgBin\pg_ctl.exe" -NoNewWindow -PassThru -ArgumentList @('-D', "`"$data`"", '-l', "`"$log`"", '-o', '"-c listen_addresses=127.0.0.1 -p 5432"', '-w', '-t', '60', 'start')
$p.WaitForExit()
try {
  & "$PgBin\psql.exe" -X -h 127.0.0.1 -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -c 'CREATE ROLE lab_app LOGIN'
  foreach ($j in $Jdk) {
    # A fresh database per JDK: the lab creates its tables and is not meant to run twice on one database.
    & "$PgBin\psql.exe" -X -h 127.0.0.1 -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS practices' -c 'CREATE DATABASE practices'
    & "$PgBin\psql.exe" -X -h 127.0.0.1 -p 5432 -U postgres -d practices -v ON_ERROR_STOP=1 -c 'GRANT CREATE ON SCHEMA public TO lab_app'
    $classes = Join-Path $Work ('classes-' + (Split-Path $j -Leaf))
    "== $(& "$j\bin\java.exe" -version 2>&1 | Select-Object -First 1)"
    & "$j\bin\javac.exe" --release 21 -d $classes $src
    & "$j\bin\java.exe" -cp "$classes;$Driver" JdbcBoundaryLab
    "exit=$LASTEXITCODE"
  }
} finally {
  & "$PgBin\pg_ctl.exe" -D $data -m fast -w stop | Out-Null
  Remove-Item -Recurse -Force $data
}
