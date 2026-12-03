# T-98 natively on Windows: the commands of research/java/service-practices/run.sh (core and jdbc),
# with the native Temurin JDK and, for jdbc, the native PostgreSQL 18.7 on 127.0.0.1:5432.
# usage: t98-native.ps1 core|jdbc <output file>
param([Parameter(Mandatory)][ValidateSet('core','jdbc')][string]$Mode, [Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = 'Continue'
$b = 'D:\Company\labs-windows\native-java'
$src = 'D:\Company\ak-wt\nat-java\research\java\service-practices'
$jdk = "$b\jdk\jdk-21.0.13.1+2\bin"
$work = "$b\t98\work-$Mode"
Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
function Now { (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ') }
& {
  "start $(Now)"
  if ($Mode -eq 'core') {
    & "$jdk\java.exe" --version
    & "$jdk\javac.exe" --release 21 -d $work "$src\PracticesLab.java" "$src\LanguageLab.java" "$src\PagingLab.java" "$src\AsyncLab.java"
    foreach ($c in 'LanguageLab', 'PagingLab', 'AsyncLab') {
      & "$jdk\java.exe" -cp $work $c
      if ($LASTEXITCODE -ne 0) { "FAILED $c exit=$LASTEXITCODE"; break }
    }
    & "$jdk\java.exe" -cp $work PracticesLab "$work\work.jfr"
    & "$jdk\jfr.exe" summary "$work\work.jfr" | Select-String 'lab.LookupWork' | ForEach-Object Line
  } else {
    $jar = 'D:\Company\labs-windows\jvm-go\t98\download\postgresql-42.7.8.jar'
    $sha = (Get-FileHash $jar -Algorithm SHA256).Hash.ToLower()
    if ($sha -ne '2a32a9dcbc42d67a50ad3a0de5efd102c8d2be46720045f2cbd6689f160ab7c7') { "driver.jar: SHA-256 MISMATCH $sha"; exit 1 }
    'driver.jar: OK'
    $psql = "$b\pg\18.7\pgsql\bin\psql.exe"
    & $psql -X -h 127.0.0.1 -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS practices' -c 'DROP ROLE IF EXISTS lab_app' -c 'CREATE DATABASE practices'
    & $psql -X -h 127.0.0.1 -p 5432 -U postgres -d practices -v ON_ERROR_STOP=1 -c 'CREATE ROLE lab_app LOGIN; GRANT CREATE ON SCHEMA public TO lab_app'
    & "$jdk\javac.exe" --release 21 -d $work "$src\JdbcBoundaryLab.java"
    & "$jdk\java.exe" -cp "$work;$jar" JdbcBoundaryLab
  }
  "exit=$LASTEXITCODE end $(Now)"
} *>&1 | Tee-Object -FilePath $Out
