# T-200 L8 N1, 2026-12-04: records which app host packs the host's .NET SDK carries, to settle
# knowledge/dotnet/app-model/health-checks-deep-dive.md §3.8 step 2 ("The Windows SDK carries only the win-x64 app
# host pack", seen in the packs folder but not saved by the T-108 lab).
# Run from PowerShell 7 in this folder:   pwsh -NoProfile -File run-t200.ps1
# Read-only: lists folders, builds nothing, downloads nothing. Outputs go to out\ (an existing file stops the script).
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'   # as the original run-windows.ps1
$env:DOTNET_NOLOGO = '1'
New-Item -ItemType Directory -Force out | Out-Null
foreach ($f in 'out\dotnet-info-windows.txt', 'out\dotnet-info-diff.txt', 'out\n1-packs.txt') { if (Test-Path $f) { throw "$f exists already" } }

# Smoke: the toolchain must match the original lab's dotnet --info.
cmd /c "dotnet --info > out\dotnet-info-windows.txt 2>&1"
$diff = Compare-Object (Get-Content ..\dotnet-info-windows.txt) (Get-Content out\dotnet-info-windows.txt)
$(if ($diff) { "dotnet --info DIFFERS from ..\dotnet-info-windows.txt:"; $diff | Format-Table -AutoSize | Out-String -Width 200 }
  else { "dotnet --info is identical to ..\dotnet-info-windows.txt ($((Get-Content ..\dotnet-info-windows.txt).Count) lines)" }) |
  Set-Content out\dotnet-info-diff.txt
if ($diff) { throw 'toolchain differs from the original lab; stopping (see out\dotnet-info-diff.txt)' }

# N1: the packs folder of the dotnet that runs here.
$o = 'out\n1-packs.txt'
$dotnetExe = (Get-Command dotnet).Source
$root = Split-Path $dotnetExe
$packs = Join-Path $root 'packs'
"dotnet on PATH: $dotnetExe" | Set-Content $o
"dotnet root: $root" | Add-Content $o
"SDKs: $((& dotnet --list-sdks) -join '; ')" | Add-Content $o
"%LOCALAPPDATA%\Microsoft\dotnet\packs = $(Join-Path $env:LOCALAPPDATA 'Microsoft\dotnet\packs'); same as the dotnet root's packs folder: $((Resolve-Path $packs).Path -eq (Resolve-Path (Join-Path $env:LOCALAPPDATA 'Microsoft\dotnet\packs')).Path)" | Add-Content $o
"" | Add-Content $o
"=== $packs : every pack folder and its version folders ===" | Add-Content $o
Get-ChildItem $packs -Directory | Sort-Object Name | ForEach-Object {
    "  $($_.Name)  versions: $((Get-ChildItem $_.FullName -Directory | ForEach-Object Name) -join ', ')"
} | Add-Content $o
"" | Add-Content $o
"=== app host packs (Microsoft.NETCore.App.Host.*) in $packs ===" | Add-Content $o
$hostPacks = @(Get-ChildItem $packs -Directory -Filter 'Microsoft.NETCore.App.Host.*')
"  count: $($hostPacks.Count)" | Add-Content $o
$hostPacks | ForEach-Object { "  $($_.Name)" } | Add-Content $o
foreach ($hp in $hostPacks) {
    Get-ChildItem $hp.FullName -Recurse -File -Filter 'apphost*' | ForEach-Object {
        "  file: $($_.FullName.Substring($root.Length + 1))  ($($_.Length) bytes)"
    } | Add-Content $o
}
"" | Add-Content $o
"=== any folder named Microsoft.NETCore.App.Host.* anywhere under $root ===" | Add-Content $o
Get-ChildItem $root -Recurse -Directory -Filter 'Microsoft.NETCore.App.Host.*' -ErrorAction SilentlyContinue |
    ForEach-Object { "  $($_.FullName.Substring($root.Length + 1))" } | Add-Content $o
"" | Add-Content $o
"=== NuGet global packages folder (where restore would look before a source) ===" | Add-Content $o
$gp = (& dotnet nuget locals global-packages --list) -join ' '
"  $gp" | Add-Content $o
$gpPath = ($gp -replace '^.*global-packages:\s*', '').Trim()
"  exists: $(Test-Path $gpPath)" | Add-Content $o
if (Test-Path $gpPath) {
    "  microsoft.netcore.app.host.* there: $((Get-ChildItem $gpPath -Directory -Filter 'microsoft.netcore.app.host.*' | ForEach-Object Name) -join ', ')" | Add-Content $o
}
"done" | Add-Content $o
