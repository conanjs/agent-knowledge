# T-93, 2026-12-04: restores the gRPC and SignalR client packages from nuget.org into a lab-local folder, builds GsLab
# outside the repo and runs the gRPC and SignalR cases. Run from PowerShell 7 in this folder:
#   pwsh -NoProfile -File run-windows.ps1
# Nothing global changes: NUGET_PACKAGES and NUGET_HTTP_CACHE_PATH point into $Lab, build output goes to $Lab\gs,
# no certificate is created or trusted (gRPC uses h2c, SignalR plain HTTP on 127.0.0.1).
param([string]$Lab = 'D:\Company\labs-windows\round-1204\docs-d2')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:NUGET_PACKAGES = Join-Path $Lab 'nuget'
$env:NUGET_HTTP_CACHE_PATH = Join-Path $Lab 'nuget-http'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = '1'
$Artifacts = Join-Path $Lab 'gs'
if (Test-Path $Artifacts) { throw "$Artifacts exists already" }   # a clean build every run
cmd /c "dotnet --version > out-build.txt 2>&1"
cmd /c "dotnet build GsLab\GsLab.csproj -c Release --artifacts-path `"$Artifacts`" >> out-build.txt 2>&1"
"exit $LASTEXITCODE" | Add-Content out-build.txt
$exe = Join-Path $Artifacts 'bin\GsLab\release\GsLab.exe'
foreach ($m in 'grpc', 'signalr') {
    $out = "out-$m.txt"
    if (Test-Path $out) { Remove-Item $out }
    cmd /c "`"$exe`" $m > $out 2>&1"
    "exit $LASTEXITCODE" | Add-Content $out
}
# Downloads: every package folder restored into $env:NUGET_PACKAGES, with its size.
Get-ChildItem $env:NUGET_PACKAGES -Directory | ForEach-Object {
    $id = $_.Name
    Get-ChildItem $_.FullName -Directory | ForEach-Object {
        $nupkg = Get-ChildItem $_.FullName -Filter *.nupkg | Select-Object -First 1
        '{0} {1} nupkg={2} bytes, extracted={3} bytes' -f $id, $_.Name, $nupkg.Length,
            (Get-ChildItem $_.FullName -Recurse -File | Measure-Object Length -Sum).Sum
    }
} | Out-String -Width 200 | Set-Content out-downloads.txt
