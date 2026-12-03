# T-94, 2026-12-04: builds LocLab outside the repo and runs its three modes. Run from PowerShell 7 in this folder:
#   pwsh -NoProfile -File run-windows.ps1
# nuget.config clears all package sources (nothing is downloaded); build output goes to $Artifacts.
# Each artifacts folder must not exist yet (the script never deletes anything).
param([string]$Artifacts = 'D:\Company\labs-windows\round-1204\docs-a3\loc\a1',
      [string]$Artifacts2 = 'D:\Company\labs-windows\round-1204\docs-a3\loc\a2-satlang-fr')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:NuGetAudit = 'false'
cmd /c "dotnet --info > dotnet-info-windows.txt 2>&1"

cmd /c "dotnet build LocLab\LocLab.csproj -c Release --artifacts-path `"$Artifacts`" > out-build.txt 2>&1"
"exit $LASTEXITCODE" | Add-Content out-build.txt
$bin = Join-Path $Artifacts 'bin\LocLab\release'
$tree = @("build output under $bin (files named LocLab*):")
$tree += Get-ChildItem $bin -Recurse -File -Filter 'LocLab*' | ForEach-Object { "  " + [IO.Path]::GetRelativePath($bin, $_.FullName) + "  ($($_.Length) bytes)" }
$tree | Set-Content out-satellites.txt

$exe = Join-Path $bin 'LocLab.exe'
cmd /c "`"$exe`" console > out-console.txt 2>&1"
cmd /c "`"$exe`" web > out-web.txt 2>&1"
$env:DOTNET_SYSTEM_GLOBALIZATION_INVARIANT = '1'
cmd /c "`"$exe`" invariant > out-invariant.txt 2>&1"
Remove-Item Env:DOTNET_SYSTEM_GLOBALIZATION_INVARIANT
cmd /c "`"$exe`" invariant > out-invariant-off.txt 2>&1"

# Does SatelliteResourceLanguages also trim the project's own satellites?
cmd /c "dotnet build LocLab\LocLab.csproj -c Release -p:SatelliteResourceLanguages=fr --artifacts-path `"$Artifacts2`" > out-build-satlang.txt 2>&1"
"exit $LASTEXITCODE" | Add-Content out-build-satlang.txt
$bin2 = Join-Path $Artifacts2 'bin\LocLab\release'
$t2 = @("build output with -p:SatelliteResourceLanguages=fr under $bin2 (files named LocLab*):")
$t2 += Get-ChildItem $bin2 -Recurse -File -Filter 'LocLab*' | ForEach-Object { "  " + [IO.Path]::GetRelativePath($bin2, $_.FullName) + "  ($($_.Length) bytes)" }
$t2 | Add-Content out-satellites.txt
