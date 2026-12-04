# T-200 L8-dl (case N4), 2026-12-04: the built-in OpenAPI document on .NET 10.0.12, with the packages the T-110 lab
# (..\) could not get. Settles knowledge/dotnet/app-model/openapi.md Verify rows 1-2 and openapi-deep-dive.md §3.2
# (the Void 200 of an IResult handler) and §5 (OpenApiGenerateDocumentsOnBuild).
# Run from PowerShell 7 in this folder, one stage at a time, in this order:
#   pwsh -NoProfile -File run-t200.ps1 -Stage smoke       # toolchain check; offline restore must fail with NU1100
#   pwsh -NoProfile -File run-t200.ps1 -Stage restore     # the only online step: nuget.org, the approved packages
#   pwsh -NoProfile -File run-t200.ps1 -Stage runtime     # GET /openapi/v1.json in Development and in Production
#   pwsh -NoProfile -File run-t200.ps1 -Stage buildtime   # dotnet build with Microsoft.Extensions.ApiDescription.Server
# Packages go to $Lab\nuget (NUGET_PACKAGES) and $Lab\nuget-http (NUGET_HTTP_CACHE_PATH), outside the repo. Every
# project is copied to $Lab\work\<stage> and built there, so no bin or obj folder enters the repo. Each work folder
# gets a nuget.config: nuget-online.config for the restore stage, nuget.config (no source) for every other stage.
# Kestrel listens on 127.0.0.1 only; every process started here is stopped and checked.
# --disable-build-servers: no MSBuild node, compiler or Razor server stays running after a build.
param(
    [Parameter(Mandatory)][ValidateSet('smoke', 'restore', 'runtime', 'buildtime')][string]$Stage,
    [string]$Lab = 'D:\Company\labs-windows\round-1204\t200-oapi'
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force out | Out-Null
$curl = "$env:SystemRoot\System32\curl.exe"

function New-Out([string]$name) { $p = Join-Path 'out' $name; if (Test-Path $p) { throw "$p exists already" }; $p }
function Get-FolderState([string]$path) {
    if (-not (Test-Path $path)) { return "$path : does not exist" }
    $files = @(Get-ChildItem $path -Recurse -File)
    "$path : $($files.Count) files, $(($files | Measure-Object Length -Sum).Sum) bytes"
}
function Set-LabEnv {
    $env:NUGET_PACKAGES = Join-Path $Lab 'nuget'
    $env:NUGET_HTTP_CACHE_PATH = Join-Path $Lab 'nuget-http'
    $env:NuGetAudit = 'false'                               # no vulnerability-data download
    $env:DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE = '1'    # no background workload-manifest check
    $env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
    $env:DOTNET_NOLOGO = '1'
}
function New-Work([string]$name, [string]$csproj, [string]$config) {
    $dir = Join-Path $Lab "work\$name"
    if (Test-Path $dir) { throw "$dir exists already" }
    New-Item -ItemType Directory -Force $dir | Out-Null
    Copy-Item OapiLab\Program.cs $dir
    Copy-Item $csproj (Join-Path $dir 'OapiLab.csproj')
    Copy-Item $config (Join-Path $dir 'nuget.config')
    $dir
}
function Get-FreePort {
    $l = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0); $l.Start()
    $p = $l.LocalEndpoint.Port; $l.Stop(); $p
}
function Invoke-Get([string]$url, [string]$bodyFile) {
    # Returns the HTTP status code; the body goes to $bodyFile (or is discarded).
    $target = if ($bodyFile) { $bodyFile } else { 'NUL' }
    $code = & $curl -s -o $target -w '%{http_code}' $url
    [int]$code
}
function Start-App([string]$dll, [string]$environment, [string]$logName) {
    $port = Get-FreePort
    $env:ASPNETCORE_ENVIRONMENT = $environment
    $p = Start-Process dotnet -ArgumentList "`"$dll`"", '--urls', "http://127.0.0.1:$port" -PassThru -NoNewWindow `
        -RedirectStandardOutput (New-Out "$logName.stdout.txt") -RedirectStandardError (New-Out "$logName.stderr.txt")
    Remove-Item Env:ASPNETCORE_ENVIRONMENT
    $base = "http://127.0.0.1:$port"
    for ($i = 0; $i -lt 60; $i++) {           # wait until Kestrel answers /typed (an ordinary endpoint)
        Start-Sleep -Milliseconds 500
        try { if ((Invoke-Get "$base/typed" $null) -eq 200) { break } } catch { }
        if ($p.HasExited) { throw "app exited early (exit $($p.ExitCode)); see out\$logName.stderr.txt" }
    }
    [pscustomobject]@{ Process = $p; Base = $base }
}
function Stop-App($app) {
    Stop-Process -Id $app.Process.Id -Force
    $app.Process.WaitForExit(10000) | Out-Null
    "process $($app.Process.Id) stopped: HasExited=$($app.Process.HasExited)"
}
function Get-OapiLabProcesses {
    @(Get-CimInstance Win32_Process -Filter "Name='dotnet.exe'" | Where-Object CommandLine -match 'OapiLab').Count
}

switch ($Stage) {
'smoke' {
    # The toolchain must match the T-110 lab's dotnet --info (captured before this script sets any variable).
    $info = New-Out 'dotnet-info-windows.txt'; $diffFile = New-Out 'dotnet-info-diff.txt'
    cmd /c "dotnet --info > $info 2>&1"
    $diff = Compare-Object (Get-Content ..\dotnet-info-windows.txt) (Get-Content $info)
    $(if ($diff) { "dotnet --info DIFFERS from ..\dotnet-info-windows.txt:"; $diff | Format-Table -AutoSize | Out-String -Width 200 }
      else { "dotnet --info is identical to ..\dotnet-info-windows.txt ($((Get-Content ..\dotnet-info-windows.txt).Count) lines)" }) |
      Set-Content $diffFile
    if ($diff) { throw "toolchain differs from the T-110 lab; stopping (see $diffFile)" }
    Set-LabEnv
    # Before any download: the package folders are empty, and an offline restore must fail (no source, no cache).
    $o = New-Out '00-smoke-offline-restore.txt'
    "before: $(Get-FolderState $env:NUGET_PACKAGES)" | Set-Content $o
    "before: $(Get-FolderState $env:NUGET_HTTP_CACHE_PATH)" | Add-Content $o
    $dir = New-Work 'smoke' OapiLab\OapiLab.csproj nuget.config
    "> dotnet restore (in $dir, nuget.config with no package source)" | Add-Content $o
    cmd /c "dotnet restore `"$dir\OapiLab.csproj`" >> $o 2>&1"
    "exit $LASTEXITCODE" | Add-Content $o
    "after: $(Get-FolderState $env:NUGET_PACKAGES)" | Add-Content $o
}
'restore' {
    Set-LabEnv
    $o = New-Out '01-restore-online.txt'
    "before: $(Get-FolderState $env:NUGET_PACKAGES)" | Set-Content $o
    "before: $(Get-FolderState $env:NUGET_HTTP_CACHE_PATH)" | Add-Content $o
    # Variant B references both approved packages; restoring it once fills the folder for every later stage.
    $dir = New-Work 'restore' build-variants\B-property-true.csproj nuget-online.config
    "> dotnet restore -v:n (in $dir, nuget-online.config: nuget.org only)" | Add-Content $o
    cmd /c "dotnet restore `"$dir\OapiLab.csproj`" -v:n >> $o 2>&1"
    "exit $LASTEXITCODE" | Add-Content $o
    $f = New-Out '01-nuget-folder.txt'
    "after: $(Get-FolderState $env:NUGET_PACKAGES)" | Set-Content $f
    "after: $(Get-FolderState $env:NUGET_HTTP_CACHE_PATH)" | Add-Content $f
    "packages restored (id, version, .nupkg bytes, extracted files, extracted bytes):" | Add-Content $f
    foreach ($id in Get-ChildItem $env:NUGET_PACKAGES -Directory) {
        foreach ($ver in Get-ChildItem $id.FullName -Directory) {
            $nupkg = Get-ChildItem $ver.FullName -Filter *.nupkg | Select-Object -First 1
            $all = @(Get-ChildItem $ver.FullName -Recurse -File)
            "  $($id.Name) $($ver.Name)  nupkg=$($nupkg.Length)  files=$($all.Count)  bytes=$(($all | Measure-Object Length -Sum).Sum)" | Add-Content $f
        }
    }
    "project.assets.json libraries:" | Add-Content $f
    (Get-Content "$dir\obj\project.assets.json" -Raw | ConvertFrom-Json).libraries.PSObject.Properties.Name |
        ForEach-Object { "  $_" } | Add-Content $f
}
'runtime' {
    Set-LabEnv
    $dir = New-Work 'runtime' OapiLab\OapiLab.csproj nuget.config
    $b = New-Out '02-build-runtime.txt'
    "> dotnet build -c Release --disable-build-servers (in $dir, offline nuget.config)" | Set-Content $b
    cmd /c "dotnet build `"$dir\OapiLab.csproj`" -c Release --disable-build-servers >> $b 2>&1"
    "exit $LASTEXITCODE" | Add-Content $b
    if ($LASTEXITCODE -ne 0) { throw "build failed; see $b" }
    $dll = Join-Path $dir 'bin\Release\net10.0\OapiLab.dll'
    $s = New-Out '03-runtime.txt'
    "OapiLab processes before: $(Get-OapiLabProcesses)" | Set-Content $s

    # Development: the template maps the document endpoint inside IsDevelopment().
    $app = Start-App $dll 'Development' '03-app-development'
    $json = New-Out '03-dev-openapi-v1.json'
    "== ASPNETCORE_ENVIRONMENT=Development, $($app.Base)" | Add-Content $s
    "GET /typed -> $(Invoke-Get "$($app.Base)/typed" $null)" | Add-Content $s
    "GET /openapi/v1.json -> $(Invoke-Get "$($app.Base)/openapi/v1.json" $json) (body: $json)" | Add-Content $s
    Stop-App $app | Add-Content $s
    $doc = Get-Content $json -Raw | ConvertFrom-Json -AsHashtable
    "openapi field: $($doc['openapi'])" | Add-Content $s
    "info: $($doc['info'] | ConvertTo-Json -Compress)" | Add-Content $s
    "paths in the document: $(($doc['paths'].Keys | ForEach-Object { "$_ [$((@($doc['paths'][$_].Keys) | Where-Object { $_ -ne 'parameters' }) -join ',')]" }) -join '; ')" | Add-Content $s
    foreach ($p in '/iresult', '/typed', '/union/{id}', '/iresult-produces') {
        "-- responses of GET $p" | Add-Content $s
        ($doc['paths'][$p]['get']['responses'] | ConvertTo-Json -Depth 20) | Add-Content $s
    }

    # Production: the same build, the same request.
    $app = Start-App $dll 'Production' '04-app-production'
    $body = New-Out '04-prod-openapi-v1.body.txt'
    "== ASPNETCORE_ENVIRONMENT=Production, $($app.Base)" | Add-Content $s
    "GET /typed -> $(Invoke-Get "$($app.Base)/typed" $null)" | Add-Content $s
    "GET /openapi/v1.json -> $(Invoke-Get "$($app.Base)/openapi/v1.json" $body) (body: $body, $((Get-Item $body).Length) bytes)" | Add-Content $s
    Stop-App $app | Add-Content $s
    "OapiLab processes after: $(Get-OapiLabProcesses)" | Add-Content $s
}
'buildtime' {
    Set-LabEnv
    $s = New-Out '05-buildtime.txt'
    $pkg = Join-Path $env:NUGET_PACKAGES 'microsoft.extensions.apidescription.server\10.0.12'
    "== Microsoft.Extensions.ApiDescription.Server 10.0.12: lines naming OpenApiGenerateDocuments in its build files" | Set-Content $s
    Get-ChildItem $pkg -Recurse -Include *.props, *.targets | ForEach-Object {
        $rel = $_.FullName.Substring($pkg.Length + 1)
        Select-String -Path $_.FullName -Pattern 'OpenApiGenerateDocuments|OpenApiDocumentsDirectory' |
            ForEach-Object { "  ${rel}:$($_.LineNumber): $($_.Line.Trim())" }
    } | Add-Content $s
    foreach ($v in 'A-no-property', 'B-property-true', 'C-property-false') {
        $dir = New-Work "build-$v" "build-variants\$v.csproj" nuget.config
        $b = New-Out "05-build-$v.txt"
        "> dotnet build -c Release --disable-build-servers --tl:off -v:n (in $dir, offline nuget.config)" | Set-Content $b
        cmd /c "dotnet build `"$dir\OapiLab.csproj`" -c Release --disable-build-servers --tl:off -v:n >> $b 2>&1"
        $exit = $LASTEXITCODE
        "exit $exit" | Add-Content $b
        "== ${v}: build exit $exit (log: $b)" | Add-Content $s
        "   log lines naming GetDocument or OpenApi: $(@(Select-String -Path $b -Pattern 'GetDocument|OpenApi' -SimpleMatch:$false).Count)" | Add-Content $s
        $docs = @(Get-ChildItem $dir -Recurse -File -Filter *.json | Where-Object {
            $_.Name -notmatch '\.(deps|runtimeconfig|dgspec|staticwebassets[^.]*)\.json$|^project\.assets\.json$|^appsettings|^launchSettings' -and
            (Select-String -Path $_.FullName -Pattern '"openapi"' -Quiet) })
        "   files with an `"openapi`" field: $($docs.Count)" | Add-Content $s
        foreach ($d in $docs) {
            $rel = $d.FullName.Substring($dir.Length + 1)
            $copy = New-Out "05-$v-$($d.Name)"
            Copy-Item $d.FullName $copy
            "   $rel ($($d.Length) bytes, copied to $copy): openapi=$((Get-Content $d.FullName -Raw | ConvertFrom-Json -AsHashtable)['openapi'])" | Add-Content $s
        }
    }
    "OapiLab processes after: $(Get-OapiLabProcesses)" | Add-Content $s
}
}
"stage $Stage done"
