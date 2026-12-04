# T-200 L8 N2, 2026-12-04: antiforgery after the Data Protection key ring is replaced. Settles
# knowledge/dotnet/app-model/web-security-deep-dive.md §6 ("antiforgery tokens likely too (not tested)") and
# web-security-middleware.md How it works 5 ("antiforgery tokens use the same key ring (not tested here)").
# Run from PowerShell 7 in this folder:   pwsh -NoProfile -File run-t200.ps1
# Same rules as ..\run-windows.ps1: nuget.config clears every package source (nothing is restored or downloaded),
# build output and key folders go outside the repo to $Artifacts (must not exist yet), Kestrel listens on 127.0.0.1
# with a free port. No user secrets, no certificate. Cookie and token values are printed as lengths only.
# --disable-build-servers: no MSBuild node, compiler or Razor server stays running after the build.
param([string]$Artifacts = 'D:\Company\labs-windows\round-1204\t200-l8\sec')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:NuGetAudit = 'false'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = '1'
if (Test-Path $Artifacts) { throw "$Artifacts exists already" }
New-Item -ItemType Directory -Force out | Out-Null
foreach ($f in 'out\dotnet-info-windows.txt', 'out\dotnet-info-diff.txt', 'out\out-build.txt', 'out\n2-afdp.txt') { if (Test-Path $f) { throw "$f exists already" } }

# Smoke: the toolchain must match the original lab's dotnet --info, and the build must pass.
cmd /c "dotnet --info > out\dotnet-info-windows.txt 2>&1"
$diff = Compare-Object (Get-Content ..\dotnet-info-windows.txt) (Get-Content out\dotnet-info-windows.txt)
$(if ($diff) { "dotnet --info DIFFERS from ..\dotnet-info-windows.txt:"; $diff | Format-Table -AutoSize | Out-String -Width 200 }
  else { "dotnet --info is identical to ..\dotnet-info-windows.txt ($((Get-Content ..\dotnet-info-windows.txt).Count) lines)" }) |
  Set-Content out\dotnet-info-diff.txt
if ($diff) { throw 'toolchain differs from the original lab; stopping (see out\dotnet-info-diff.txt)' }
cmd /c "dotnet build SecLab\SecLab.csproj -c Release --disable-build-servers --artifacts-path `"$Artifacts`" > out\out-build.txt 2>&1"
$buildExit = $LASTEXITCODE
"exit $buildExit" | Add-Content out\out-build.txt
if ($buildExit -ne 0) { throw "build failed (exit $buildExit); see out\out-build.txt" }
$exe = Join-Path $Artifacts 'bin\SecLab\release\SecLab.exe'

# N2: run 1 gets an antiforgery cookie + token; run 2 is a new process (a restart) that posts them.
$dp = Join-Path $Artifacts 'dp'
$rootA = Join-Path $dp 'rootA'
New-Item -ItemType Directory -Force $rootA | Out-Null
$o = 'out\n2-afdp.txt'
$cases = @(
    @{ Name = 'A1 same key folder on restart (volume): control'; K1 = 'k-af-vol'; K2 = 'k-af-vol' },
    @{ Name = 'A2 key folder replaced by a new, empty one on restart (container without a volume)'; K1 = 'k-af-run1'; K2 = 'k-af-run2' }
)
foreach ($c in $cases) {
    $state = Join-Path $dp "$($c.K1).state"
    "=== $($c.Name) ===" | Add-Content $o
    foreach ($run in @(@{ P = '1'; K = $c.K1 }, @{ P = '2'; K = $c.K2 })) {
        cmd /c "`"$exe`" afdp $($run.P) `"$(Join-Path $dp $run.K)`" `"$rootA`" `"$state`" >> $o 2>&1"
        "exit $LASTEXITCODE" | Add-Content $o
    }
    "" | Add-Content $o
}
"SecLab processes still running after the runs: $(@(Get-Process SecLab -ErrorAction SilentlyContinue).Count)" | Add-Content $o
