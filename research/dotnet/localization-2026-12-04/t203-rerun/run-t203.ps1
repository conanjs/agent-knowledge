# T-203, 2026-12-04: re-run for four "(analysis, ours)" claims of the T-94 localization lab (..\).
# Run from PowerShell 7 in this folder, one stage at a time:
#   pwsh -NoProfile -File run-t203.ps1 -Stage smoke   # toolchain check, .resx copies, build, region mode
#   pwsh -NoProfile -File run-t203.ps1 -Stage main    # flow, invariant (3 settings), web (3 configs + 2 invariant runs)
# nuget.config clears all package sources (nothing is downloaded). Build output goes to $Artifacts, outside the repo.
# Output is captured with cmd /c redirection (raw UTF-8 bytes); CRLF is converted to LF before commit.
param(
    [Parameter(Mandatory)][ValidateSet('smoke', 'main')][string]$Stage,
    [string]$Artifacts = 'D:\Company\labs-windows\round-1204\t203n\loc'
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Set-LabEnv { $env:NuGetAudit = 'false'; $env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'; $env:DOTNET_NOLOGO = '1' }
function New-Out([string]$name) { $p = Join-Path 'out' $name; if (Test-Path $p) { throw "$p exists already" }; $p }
$exe = Join-Path $Artifacts 'bin\LocLab\release\LocLab.exe'
function Invoke-Lab([string]$outName, [string]$arguments) {
    $o = New-Out $outName
    cmd /c "`"$exe`" $arguments > $o 2>&1"
    "exit $LASTEXITCODE" | Add-Content $o
}
function Clear-GlobEnv {
    Remove-Item Env:DOTNET_SYSTEM_GLOBALIZATION_INVARIANT -ErrorAction SilentlyContinue
    Remove-Item Env:DOTNET_SYSTEM_GLOBALIZATION_PREDEFINED_CULTURES_ONLY -ErrorAction SilentlyContinue
}

switch ($Stage) {
'smoke' {
    if (Test-Path $Artifacts) { throw "$Artifacts exists already" }
    $info = New-Out '00-dotnet-info-windows.txt'
    cmd /c "dotnet --info > $info 2>&1"
    $d = New-Out '00-dotnet-info-diff.txt'
    $diff = Compare-Object (Get-Content ..\dotnet-info-windows.txt) (Get-Content $info)
    if ($diff) { $diff | Out-String | Set-Content $d; throw "dotnet --info differs from the T-94 lab; see $d" }
    "dotnet --info: identical to ..\dotnet-info-windows.txt ($((Get-Content $info).Count) lines)" | Set-Content $d
    Set-LabEnv   # after dotnet --info, so its environment section matches the T-94 capture
    # The project and .resx files are copies of the T-94 lab's; only Program.cs differs.
    $h = New-Out '00-resx-hashes.txt'
    $rows = foreach ($f in @('LocLab.csproj', 'Shared.cs') + (Get-ChildItem LocLab\Resources -Name | ForEach-Object { "Resources\$_" })) {
        $h94 = (Get-FileHash "..\LocLab\$f" -Algorithm SHA256).Hash; $h203 = (Get-FileHash "LocLab\$f" -Algorithm SHA256).Hash
        "$f  T-94 $h94  T-203 $h203  same=$($h94 -eq $h203)"
    }
    $rows | Set-Content $h
    $b = New-Out '01-build.txt'
    cmd /c "dotnet build LocLab\LocLab.csproj -c Release --artifacts-path `"$Artifacts`" > $b 2>&1"
    "exit $LASTEXITCODE" | Add-Content $b
    if ($LASTEXITCODE -ne 0) { throw "build failed; see $b" }
    Clear-GlobEnv
    Invoke-Lab '02-region.txt' 'region'
}
'main' {
    Set-LabEnv
    Clear-GlobEnv
    Invoke-Lab '03-flow.txt' 'flow'
    # Invariant globalization: on, on with PredefinedCulturesOnly=false, off (control).
    $env:DOTNET_SYSTEM_GLOBALIZATION_INVARIANT = '1'
    Invoke-Lab '04-invariant-on.txt' 'invariant'
    Invoke-Lab '06-web-B-invariant-on.txt' 'web B'
    $env:DOTNET_SYSTEM_GLOBALIZATION_PREDEFINED_CULTURES_ONLY = 'false'
    Invoke-Lab '04-invariant-on-predefined-false.txt' 'invariant'
    Invoke-Lab '06-web-B-invariant-on-predefined-false.txt' 'web B'
    Clear-GlobEnv
    Invoke-Lab '04-invariant-off.txt' 'invariant'
    # Request localization: A = the T-94 set (en-US, fr), B = plus fr-FR and fr-CA, C = specific cultures for
    # formatting and neutral fr for text.
    Invoke-Lab '05-web-A.txt' 'web A'
    Invoke-Lab '05-web-B.txt' 'web B'
    Invoke-Lab '05-web-C.txt' 'web C'
}
}
