# Native Windows version of run.sh: the same checks, in the same order, with a native Go toolchain
# and natively built staticcheck and apidiff (see README.md, "Native Windows run").
# Usage: pwsh -File run-native.ps1 -Go <path to go.exe> -ToolBin <folder with staticcheck.exe and apidiff.exe>
# The lab folder is not written to: work happens in a copy under %TEMP%, and the copy's path is printed as <work>.
param(
  [Parameter(Mandatory)][string]$Go,
  [Parameter(Mandatory)][string]$ToolBin
)
$ErrorActionPreference = 'Continue'
$lab = $PSScriptRoot
$work = Join-Path ([IO.Path]::GetTempPath()) 'api-compat-lab-work'
$exportDir = Join-Path ([IO.Path]::GetTempPath()) 'api-compat-lab-export'
Remove-Item -Recurse -Force $work, $exportDir -ErrorAction SilentlyContinue
Copy-Item -Recurse $lab $work
New-Item -ItemType Directory -Force $exportDir | Out-Null
Remove-Item -Recurse -Force (Join-Path $work 'out') -ErrorAction SilentlyContinue

$env:Path = "$(Split-Path $Go);$ToolBin;$env:Path"
$env:GOFLAGS = '-mod=mod'; $env:GOPROXY = 'off'; $env:GOTOOLCHAIN = 'local'; $env:GOWORK = 'off'

# Runs a command in a folder, prints its output with the work path shortened, then exit=<code>.
function Invoke-Step([string]$Dir, [scriptblock]$Body) {
  Push-Location $Dir
  try {
    $text = & $Body 2>&1 | ForEach-Object { "$_" }
    $code = $LASTEXITCODE
  } finally { Pop-Location }
  foreach ($line in $text) { $line.Replace($work, '<work>').Replace($exportDir, '<export>') }
  "exit=$code"
}

'== versions'
& $Go version
staticcheck -version
& $Go version -m (Get-Command apidiff).Source | Select-Object -Skip 1 -First 2

''
'== SA1019, one module: package lib and package lib/internalcaller'
Invoke-Step "$work\deprecation\lib" { staticcheck ./... }

''
'== SA1019, second module through a replace directive: importer'
Invoke-Step "$work\deprecation\importer" { staticcheck ./... }

''
'== SA1019, both modules in one go.work: importer'
$env:GOFLAGS = ''; $env:GOWORK = "$work\deprecation\go.work"
Push-Location "$work\deprecation"; & $Go work init ./lib ./importer; Pop-Location
Invoke-Step "$work\deprecation\importer" { staticcheck ./... }
$env:GOFLAGS = '-mod=mod'; $env:GOWORK = 'off'

''
'== go vet, second module through a replace directive: importer (vet has no deprecation check)'
Invoke-Step "$work\deprecation\importer" { & $Go vet ./... }

$cases = 'ifacemethod', 'addparam', 'variadic', 'removefunc', 'structfield', 'nocompare', 'addmethod', 'deprecated'
''
'== apidiff: old export data written from apidiff/old, compared with apidiff/new'
foreach ($c in $cases) {
  Push-Location "$work\apidiff\old"
  apidiff -w "$exportDir\$c.export" "example.com/api/$c"
  if ($LASTEXITCODE -ne 0) { "write failed: $c" }
  Pop-Location
}
foreach ($c in $cases) {
  "-- $c (all changes)"
  Invoke-Step "$work\apidiff\new" { apidiff "$exportDir\$c.export" "example.com/api/$c" }
  "-- $c (-incompatible)"
  Invoke-Step "$work\apidiff\new" { apidiff -incompatible "$exportDir\$c.export" "example.com/api/$c" }
}

''
'== compile check: a client module built against apidiff/old, then apidiff/new'
foreach ($side in 'old', 'new') {
  Push-Location "$work\apidiff\client"; & $Go mod edit -replace "example.com/api=../$side"; Pop-Location
  foreach ($c in $cases) {
    "-- $side $c"
    Invoke-Step "$work\apidiff\client" { & $Go build "./$c" }
  }
}

''
'== SA1019 in the client module against apidiff/new (the deprecated case)'
Invoke-Step "$work\apidiff\client" { staticcheck ./deprecated ./addmethod }
