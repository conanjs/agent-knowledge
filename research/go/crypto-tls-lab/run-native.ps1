# Runs every check of the crypto/TLS lab natively on Windows and prints the results.
# Usage (PowerShell 7, from any folder):
#   pwsh -File run-native.ps1 [-Go <path to go.exe>] > out\run-windows-native.txt
param([string]$Go = "$env:LOCALAPPDATA\Programs\go-lab\1.27.4\go\bin\go.exe")
$ErrorActionPreference = 'Stop'
$env:GOTOOLCHAIN = 'local'
Remove-Item Env:GODEBUG, Env:SSL_CERT_FILE, Env:SSL_CERT_DIR -ErrorAction SilentlyContinue

$src = $PSScriptRoot
$work = Join-Path ([IO.Path]::GetTempPath()) ("cryptolab-" + [guid]::NewGuid())
New-Item -ItemType Directory $work | Out-Null
$bin = Join-Path $work 'cryptolab.exe'
$pki = Join-Path $work 'pki'

"== $(Get-Date -AsUTC -Format 'yyyy-MM-ddTHH:mm:ssZ') start; $([Environment]::OSVersion.VersionString); PowerShell $($PSVersionTable.PSVersion)"
& $Go version
Push-Location $src
& $Go build -trimpath -o $bin .
Pop-Location

# Keep local user paths out of the saved output.
function Hide-Paths([string]$Line) {
    $Line.Replace($env:LOCALAPPDATA, '%LOCALAPPDATA%').Replace($env:LOCALAPPDATA.Replace('\', '/'), '%LOCALAPPDATA%').
        Replace($env:USERPROFILE, '%USERPROFILE%').Replace($env:USERPROFILE.Replace('\', '/'), '%USERPROFILE%')
}

function Invoke-Lab([string]$Title, [hashtable]$Env, [string[]]$LabArgs) {
    "`n===== $Title"
    foreach ($k in $Env.Keys) { Set-Item "Env:$k" $Env[$k] }
    & $bin @LabArgs 2>&1 | ForEach-Object { Hide-Paths "$_" }
    "exit=$LASTEXITCODE"
    foreach ($k in $Env.Keys) { Remove-Item "Env:$k" }
}

Invoke-Lab 'rand' @{} @('rand')
Invoke-Lab 'rand, GODEBUG=cryptocustomrand=1' @{ GODEBUG = 'cryptocustomrand=1' } @('rand')
Invoke-Lab 'aead' @{} @('aead')
Invoke-Lab 'hmac' @{} @('hmac')
Invoke-Lab 'sign' @{} @('sign')
Invoke-Lab 'sign, GODEBUG=cryptocustomrand=1' @{ GODEBUG = 'cryptocustomrand=1' } @('sign')
Invoke-Lab 'kex' @{} @('kex')
Invoke-Lab 'pbkdf2' @{} @('pbkdf2')
Invoke-Lab 'tls' @{} @('tls')
Invoke-Lab 'tls, GODEBUG=tlsmlkem=0' @{ GODEBUG = 'tlsmlkem=0' } @('tls')
Invoke-Lab 'tls, GODEBUG=tlssecpmlkem=0' @{ GODEBUG = 'tlssecpmlkem=0' } @('tls')
Invoke-Lab 'tls, GODEBUG=tls10server=1 (a setting Go 1.27 removed)' @{ GODEBUG = 'tls10server=1' } @('tls')

"`n===== go test -v -run TestSetGlobalRandom"
Push-Location $src
& $Go test -count=1 -v -run TestSetGlobalRandom . 2>&1 | ForEach-Object { Hide-Paths "$_" }
Pop-Location

Invoke-Lab 'gen' @{} @('gen', $pki)
Invoke-Lab 'roots' @{} @('roots', $pki)
Invoke-Lab 'roots, SSL_CERT_FILE=<pki>\ca.pem' @{ SSL_CERT_FILE = (Join-Path $pki 'ca.pem') } @('roots', $pki)
Invoke-Lab 'roots, SSL_CERT_FILE=<pki>\ca.pem, GODEBUG=x509sslcertoverrideplatform=0' @{ SSL_CERT_FILE = (Join-Path $pki 'ca.pem'); GODEBUG = 'x509sslcertoverrideplatform=0' } @('roots', $pki)

"`n===== go tool nm: ProcessPrng symbols in the binary"
& $Go tool nm $bin | Select-String -SimpleMatch 'ProcessPrng' | ForEach-Object { "$_".Trim() }

Remove-Item -Recurse -Force $work
"`n== $(Get-Date -AsUTC -Format 'yyyy-MM-ddTHH:mm:ssZ') end"
