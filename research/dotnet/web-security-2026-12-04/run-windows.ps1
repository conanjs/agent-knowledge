# T-109, 2026-12-04: builds SecLab outside the repo and runs CORS, antiforgery, HTTPS/HSTS, Data Protection and
# user-secrets checks. Run from PowerShell 7 in this folder:   pwsh -NoProfile -File run-windows.ps1
# nuget.config clears all package sources (nothing is downloaded). Nothing is trusted and no system setting changes:
# the HTTPS checks use an in-memory self-signed certificate that only the lab's own client accepts. The only user
# secrets touched are the lab's own UserSecretsId (seclab-t109-2026-12-04); that folder is deleted at the end.
# $Artifacts must not exist yet (the script never deletes anything there).
param([string]$Artifacts = 'D:\Company\labs-windows\round-1204\docs-b1\sec')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:NuGetAudit = 'false'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = '1'
if (Test-Path $Artifacts) { throw "$Artifacts exists already" }
cmd /c "dotnet --info > dotnet-info-windows.txt 2>&1"

cmd /c "dotnet build SecLab\SecLab.csproj -c Release --artifacts-path `"$Artifacts`" > out-build.txt 2>&1"
"exit $LASTEXITCODE" | Add-Content out-build.txt
$exe = Join-Path $Artifacts 'bin\SecLab\release\SecLab.exe'
function Invoke-Lab([string]$out, [string]$labArgs) {
    cmd /c "`"$exe`" $labArgs >> $out 2>&1"
    "exit $LASTEXITCODE" | Add-Content $out
}

# 1. Defaults, CORS, antiforgery, HTTPS and HSTS.
Invoke-Lab out-options.txt 'options'
Invoke-Lab out-cors.txt 'cors'
Invoke-Lab out-antiforgery.txt 'antiforgery Production'
Invoke-Lab out-antiforgery.txt 'antiforgery Development'
Invoke-Lab out-antiforgery.txt 'antiforgery Production nomw'
Invoke-Lab out-https.txt 'https'

# 2. Data Protection across two processes (a "restart"): run 1 signs in and protects a payload, run 2 reads them.
$dp = Join-Path $Artifacts 'dp'
$rootA = Join-Path $dp 'rootA'; $rootB = Join-Path $dp 'rootB'
New-Item -ItemType Directory -Force $rootA, $rootB | Out-Null
$cases = @(
    @{ Name = 'D1 new empty key folder on restart (container without a volume)'; K1 = 'k-run1'; K2 = 'k-run2'; R2 = $rootA; App = '-'; Dpapi = '0' },
    @{ Name = 'D2 same key folder on restart (volume)';                         K1 = 'k-vol';  K2 = 'k-vol';  R2 = $rootA; App = '-'; Dpapi = '0' },
    @{ Name = 'D3 same key folder, different content root';                     K1 = 'k-iso';  K2 = 'k-iso';  R2 = $rootB; App = '-'; Dpapi = '0' },
    @{ Name = 'D4 same key folder, different content root, SetApplicationName'; K1 = 'k-name'; K2 = 'k-name'; R2 = $rootB; App = 'seclab'; Dpapi = '0' },
    @{ Name = 'D5 same key folder with ProtectKeysWithDpapi';                   K1 = 'k-dpapi'; K2 = 'k-dpapi'; R2 = $rootA; App = '-'; Dpapi = '1' }
)
foreach ($c in $cases) {
    $state = Join-Path $dp "$($c.K1).state"
    "=== $($c.Name) ===" | Add-Content out-dp.txt
    Invoke-Lab out-dp.txt "dp 1 `"$(Join-Path $dp $c.K1)`" `"$rootA`" $($c.App) $($c.Dpapi) `"$state`""
    Invoke-Lab out-dp.txt "dp 2 `"$(Join-Path $dp $c.K2)`" `"$($c.R2)`" $($c.App) $($c.Dpapi) `"$state`""
    "" | Add-Content out-dp.txt
}

# 3. User secrets: the lab's own store only.
$secretsDir = Join-Path $env:APPDATA 'Microsoft\UserSecrets\seclab-t109-2026-12-04'
$parentExisted = Test-Path (Join-Path $env:APPDATA 'Microsoft\UserSecrets')
$o = 'out-user-secrets.txt'
"secrets folder before: $secretsDir exists=$(Test-Path $secretsDir); UserSecrets parent existed=$parentExisted" | Set-Content $o
"> dotnet user-secrets list --project SecLab" | Add-Content $o
cmd /c "dotnet user-secrets list --project SecLab >> $o 2>&1"
"> dotnet user-secrets set Lab:Key `"from user secrets`" --project SecLab" | Add-Content $o
cmd /c "dotnet user-secrets set Lab:Key `"from user secrets`" --project SecLab >> $o 2>&1"
"> dotnet user-secrets list --project SecLab" | Add-Content $o
cmd /c "dotnet user-secrets list --project SecLab >> $o 2>&1"
"secrets.json at $secretsDir :" | Add-Content $o
Get-Content (Join-Path $secretsDir 'secrets.json') | Add-Content $o
"" | Add-Content $o
"--- config precedence (SecLab.exe config) ---" | Add-Content $o
$env:LAB_ENV = 'Production'; Invoke-Lab $o 'config'
$env:LAB_ENV = 'Development'; Invoke-Lab $o 'config'
$env:Lab__Key = 'from environment variable'; Invoke-Lab $o 'config'
Invoke-Lab $o 'config --Lab:Key=from-command-line'
Remove-Item Env:Lab__Key, Env:LAB_ENV
"> dotnet user-secrets clear --project SecLab" | Add-Content $o
cmd /c "dotnet user-secrets clear --project SecLab >> $o 2>&1"
Remove-Item -Recurse -Force $secretsDir
if (-not $parentExisted) { Remove-Item (Join-Path $env:APPDATA 'Microsoft\UserSecrets') -Recurse:$false }
"secrets folder after cleanup: exists=$(Test-Path $secretsDir); UserSecrets parent exists=$(Test-Path (Join-Path $env:APPDATA 'Microsoft\UserSecrets'))" | Add-Content $o
