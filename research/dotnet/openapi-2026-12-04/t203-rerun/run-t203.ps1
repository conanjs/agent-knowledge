# T-203, 2026-12-04: when ApiExplorer is filled, seen from a startup filter, a hosted service and Program.cs, at run time
# and during build-time generation. Settles knowledge/dotnet/app-model/openapi-deep-dive.md §3.4 "Timing".
# Run from PowerShell 7 in this folder, one stage at a time:
#   pwsh -NoProfile -File run-t203.ps1 -Stage smoke       # toolchain check; offline restore and build
#   pwsh -NoProfile -File run-t203.ps1 -Stage runtime     # Development run: probe lines, then GET /openapi/v1.json
#   pwsh -NoProfile -File run-t203.ps1 -Stage buildtime   # dotnet build with Microsoft.Extensions.ApiDescription.Server
# Nothing is downloaded: nuget.config has no package source, and NUGET_PACKAGES points at the package folder the T-200
# re-run filled (..\t200-dl\README.md). Projects are copied to $Lab\work\<stage> and built there (no bin/obj in the repo).
param(
    [Parameter(Mandatory)][ValidateSet('smoke', 'runtime', 'buildtime')][string]$Stage,
    [string]$Lab = 'D:\Company\labs-windows\round-1204\t203n\oapi',
    [string]$Packages = 'D:\Company\labs-windows\round-1204\t200-oapi\nuget'
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$curl = "$env:SystemRoot\System32\curl.exe"
function New-Out([string]$name) { $p = Join-Path 'out' $name; if (Test-Path $p) { throw "$p exists already" }; $p }
function Get-FolderState([string]$path) {
    $files = @(Get-ChildItem $path -Recurse -File)
    "$path : $($files.Count) files, $(($files | Measure-Object Length -Sum).Sum) bytes"
}
function Set-LabEnv {
    $env:NUGET_PACKAGES = $Packages
    $env:NUGET_HTTP_CACHE_PATH = Join-Path $Lab 'nuget-http'   # stays empty: no source
    $env:NuGetAudit = 'false'
    $env:DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE = '1'
    $env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
    $env:DOTNET_NOLOGO = '1'
}
function New-Work([string]$name, [string]$csproj) {
    $dir = Join-Path $Lab "work\$name"
    if (Test-Path $dir) { throw "$dir exists already" }
    New-Item -ItemType Directory -Force $dir | Out-Null
    Copy-Item OapiLab\Program.cs $dir
    Copy-Item $csproj (Join-Path $dir 'OapiLab.csproj')
    Copy-Item nuget.config (Join-Path $dir 'nuget.config')
    $dir
}
function Get-FreePort {
    $l = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0); $l.Start()
    $p = $l.LocalEndpoint.Port; $l.Stop(); $p
}
function Get-OapiLabProcesses {
    @(Get-CimInstance Win32_Process -Filter "Name='dotnet.exe'" | Where-Object CommandLine -match 'OapiLab').Count
}

switch ($Stage) {
'smoke' {
    $info = New-Out '01-dotnet-info-windows.txt'; $diffFile = New-Out '01-dotnet-info-diff.txt'
    cmd /c "dotnet --info > $info 2>&1"
    $diff = Compare-Object (Get-Content ..\dotnet-info-windows.txt) (Get-Content $info)
    if ($diff) { $diff | Out-String -Width 200 | Set-Content $diffFile; throw "toolchain differs from the T-110 lab (see $diffFile)" }
    "dotnet --info is identical to ..\dotnet-info-windows.txt ($((Get-Content ..\dotnet-info-windows.txt).Count) lines)" | Set-Content $diffFile
    Set-LabEnv
    $b = New-Out '02-build-runtime.txt'
    "before: $(Get-FolderState $Packages)" | Set-Content $b
    $dir = New-Work 'runtime' OapiLab\OapiLab.csproj
    "> dotnet build -c Release --disable-build-servers (in $dir, nuget.config with no package source)" | Add-Content $b
    cmd /c "dotnet build `"$dir\OapiLab.csproj`" -c Release --disable-build-servers >> $b 2>&1"
    "exit $LASTEXITCODE" | Add-Content $b
    "after: $(Get-FolderState $Packages)" | Add-Content $b
    if ($LASTEXITCODE -ne 0) { throw "build failed; see $b" }
}
'runtime' {
    Set-LabEnv
    $dll = Join-Path $Lab 'work\runtime\bin\Release\net10.0\OapiLab.dll'
    $s = New-Out '03-runtime.txt'
    "OapiLab processes before: $(Get-OapiLabProcesses)" | Set-Content $s
    $port = Get-FreePort
    $env:ASPNETCORE_ENVIRONMENT = 'Development'
    $p = Start-Process dotnet -ArgumentList "`"$dll`"", '--urls', "http://127.0.0.1:$port" -PassThru -NoNewWindow `
        -RedirectStandardOutput (New-Out '03-app.stdout.txt') -RedirectStandardError (New-Out '03-app.stderr.txt')
    Remove-Item Env:ASPNETCORE_ENVIRONMENT
    $base = "http://127.0.0.1:$port"
    for ($i = 0; $i -lt 60; $i++) {
        Start-Sleep -Milliseconds 500
        $code = & $curl -s -o NUL -w '%{http_code}' "$base/typed"
        if ($code -eq '200') { break }
        if ($p.HasExited) { throw "app exited early (exit $($p.ExitCode))" }
    }
    "== ASPNETCORE_ENVIRONMENT=Development, $base; GET /typed -> $code" | Add-Content $s
    $json = New-Out '03-dev-openapi-v1.json'
    "GET /openapi/v1.json -> $(& $curl -s -o $json -w '%{http_code}' "$base/openapi/v1.json")" | Add-Content $s
    Stop-Process -Id $p.Id -Force; $p.WaitForExit(10000) | Out-Null
    "process $($p.Id) stopped: HasExited=$($p.HasExited)" | Add-Content $s
    "OapiLab processes after: $(Get-OapiLabProcesses)" | Add-Content $s
    "> node compare-paths.mjs (this run's document against the T-200 run-time document)" | Add-Content $s
    cmd /c "node compare-paths.mjs $json ..\t200-dl\out\03-dev-openapi-v1.json >> $s 2>&1"
}
'buildtime' {
    Set-LabEnv
    $dir = New-Work 'buildtime' A-no-property.csproj
    $probe = Join-Path $dir 'probe.log'
    $env:T203N_PROBE_LOG = $probe       # the build passes it on to the GetDocument process, which runs Program.cs
    $b = New-Out '04-build-A-no-property.txt'
    "> dotnet build -c Release --disable-build-servers --tl:off -v:n (in $dir, offline nuget.config, T203N_PROBE_LOG=$probe)" | Set-Content $b
    cmd /c "dotnet build `"$dir\OapiLab.csproj`" -c Release --disable-build-servers --tl:off -v:n >> $b 2>&1"
    "exit $LASTEXITCODE" | Add-Content $b
    Remove-Item Env:T203N_PROBE_LOG
    $s = New-Out '04-buildtime.txt'
    "build exit (last line of 04-build-A-no-property.txt): $((Get-Content $b)[-1])" | Set-Content $s
    "== probe.log written during the build ($probe):" | Add-Content $s
    if (Test-Path $probe) { Get-Content $probe | Add-Content $s } else { "(no probe.log)" | Add-Content $s }
    $doc = Join-Path $dir 'obj\OapiLab.json'
    if (Test-Path $doc) {
        $copy = New-Out '04-A-no-property-OapiLab.json'; Copy-Item $doc $copy
        "> node compare-paths.mjs (build-time document against the T-200 build-time document)" | Add-Content $s
        cmd /c "node compare-paths.mjs $copy ..\t200-dl\out\05-A-no-property-OapiLab.json >> $s 2>&1"
    } else { "no obj\OapiLab.json" | Add-Content $s }
    "OapiLab processes after: $(Get-OapiLabProcesses)" | Add-Content $s
}
}
"stage $Stage done"
