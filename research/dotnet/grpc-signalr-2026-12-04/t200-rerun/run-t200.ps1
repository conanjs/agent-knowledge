# T-200 L8 N3, 2026-12-04: SignalR groups after a reconnect, then a rejoin. Settles
# knowledge/dotnet/app-model/grpc-and-signalr-deep-dive.md §4.2 ("rejoin groups in the client's Reconnected handler,
# or in OnConnectedAsync from state the server can look up (analysis, ours)").
# Run from PowerShell 7 in this folder:   pwsh -NoProfile -File run-t200.ps1
# Offline: nuget.config here clears every package source; NUGET_PACKAGES and NUGET_HTTP_CACHE_PATH point at the T-93
# lab's folders, as ..\run-windows.ps1 does, so restore uses the 12 packages already there and downloads nothing.
# Build output goes to $Lab\t200-l8\gs (must not exist yet). Kestrel listens on 127.0.0.1 with free ports; no TLS.
# --disable-build-servers: no MSBuild node, compiler or Razor server stays running after the build.
param([string]$Lab = 'D:\Company\labs-windows\round-1204')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:NUGET_PACKAGES = Join-Path $Lab 'docs-d2\nuget'
$env:NUGET_HTTP_CACHE_PATH = Join-Path $Lab 'docs-d2\nuget-http'
$env:NuGetAudit = 'false'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = '1'
$Artifacts = Join-Path $Lab 't200-l8\gs'
if (Test-Path $Artifacts) { throw "$Artifacts exists already" }
New-Item -ItemType Directory -Force out | Out-Null
foreach ($f in 'out\dotnet-info-windows.txt', 'out\dotnet-info-diff.txt', 'out\nuget-folder.txt', 'out\out-build.txt', 'out\n3-rejoin.txt') { if (Test-Path $f) { throw "$f exists already" } }

function Get-FolderState([string]$path) {
    $files = @(Get-ChildItem $path -Recurse -File)
    "$path : $($files.Count) files, $(($files | Measure-Object Length -Sum).Sum) bytes, newest write $((($files | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1).LastWriteTimeUtc).ToString('o'))"
}

# Smoke: the toolchain must match the original lab's dotnet --info, and the offline restore and build must pass.
cmd /c "dotnet --info > out\dotnet-info-windows.txt 2>&1"
# The T-93 dotnet-info-windows.txt was captured without the two variables this script sets (smoke 1, in
# out\superseded\smoke-1-envvars\, stopped on exactly those two lines), so they are left out of the comparison.
$setHere = '^\s+(DOTNET_CLI_TELEMETRY_OPTOUT|DOTNET_NOLOGO)\s+\[1\]$'
$diff = Compare-Object (Get-Content ..\dotnet-info-windows.txt | Where-Object { $_ -notmatch $setHere }) (Get-Content out\dotnet-info-windows.txt | Where-Object { $_ -notmatch $setHere })
$(if ($diff) { "dotnet --info DIFFERS from ..\dotnet-info-windows.txt:"; $diff | Format-Table -AutoSize | Out-String -Width 200 }
  else { "dotnet --info is identical to ..\dotnet-info-windows.txt ($((Get-Content ..\dotnet-info-windows.txt).Count) lines), apart from the DOTNET_CLI_TELEMETRY_OPTOUT and DOTNET_NOLOGO lines this script sets" }) |
  Set-Content out\dotnet-info-diff.txt
if ($diff) { throw 'toolchain differs from the original lab; stopping (see out\dotnet-info-diff.txt)' }
"before restore:" | Set-Content out\nuget-folder.txt
Get-FolderState $env:NUGET_PACKAGES | Add-Content out\nuget-folder.txt
Get-FolderState $env:NUGET_HTTP_CACHE_PATH | Add-Content out\nuget-folder.txt
cmd /c "dotnet --version > out\out-build.txt 2>&1"
cmd /c "dotnet build GsLab\GsLab.csproj -c Release --disable-build-servers --artifacts-path `"$Artifacts`" >> out\out-build.txt 2>&1"
$buildExit = $LASTEXITCODE
"exit $buildExit" | Add-Content out\out-build.txt
"after restore and build:" | Add-Content out\nuget-folder.txt
Get-FolderState $env:NUGET_PACKAGES | Add-Content out\nuget-folder.txt
Get-FolderState $env:NUGET_HTTP_CACHE_PATH | Add-Content out\nuget-folder.txt
"package folders: $((Get-ChildItem $env:NUGET_PACKAGES -Directory | ForEach-Object { $_.Name + ' ' + ((Get-ChildItem $_.FullName -Directory | ForEach-Object Name) -join ',') }) -join '; ')" | Add-Content out\nuget-folder.txt
if ($buildExit -ne 0) { throw "build failed (exit $buildExit); see out\out-build.txt" }

# N3.
$exe = Join-Path $Artifacts 'bin\GsLab\release\GsLab.exe'
cmd /c "`"$exe`" rejoin > out\n3-rejoin.txt 2>&1"
"exit $LASTEXITCODE" | Add-Content out\n3-rejoin.txt
"GsLab processes still running after the run: $(@(Get-Process GsLab -ErrorAction SilentlyContinue).Count)" | Add-Content out\n3-rejoin.txt
