# Compile-time checked queries (sqlx query! / query_as!) against a live database and offline
# (.sqlx query data), natively on Windows. Writes .sqlx into this crate (cargo sqlx prepare).
# Usage: pwsh -File compile-checks.ps1 -SqlxCliBin <folder with cargo-sqlx.exe>
# Needs: rustup toolchain 1.100.0 (MSVC), sqlx-cli 0.9.1, the database from setup.sql.
# The build goes to %TEMP%\async-http-lab-target; paths in the output are shortened to <lab>.
param(
  [Parameter(Mandatory)][string]$SqlxCliBin,
  [string]$Toolchain = '1.100.0',
  [string]$DatabaseUrl = 'postgres://lab:labpw@127.0.0.1:55421/lab',
  [string]$ClosedUrl = 'postgres://lab:labpw@127.0.0.1:55499/lab'
)
$ErrorActionPreference = 'Continue'
$lab = $PSScriptRoot
$env:Path = "$env:USERPROFILE\.cargo\bin;$SqlxCliBin;$env:Path"
$env:RUSTUP_TOOLCHAIN = $Toolchain          # also used by the cargo that cargo-sqlx starts
$env:CARGO_TARGET_DIR = Join-Path ([IO.Path]::GetTempPath()) 'async-http-lab-target'
$env:CARGO_TERM_COLOR = 'never'

# Runs a command in the crate folder with the given DATABASE_URL / SQLX_OFFLINE, prints its
# output with local paths shortened, then exit=<code>.
function Invoke-Step([string]$Label, [string]$Url, [string]$Offline, [scriptblock]$Body) {
  $env:DATABASE_URL = $Url
  $env:SQLX_OFFLINE = $Offline
  $shown = @()
  $shown += if ($Url) { "DATABASE_URL=$Url" } else { 'DATABASE_URL unset' }
  $shown += if ($Offline) { "SQLX_OFFLINE=$Offline" } else { 'SQLX_OFFLINE unset' }
  ''
  "== $Label"
  "# $($shown -join ', ')"
  "`$ $($Body.ToString().Trim())"
  Push-Location $lab
  try {
    $text = & $Body 2>&1 | ForEach-Object { "$_" }
    $code = $LASTEXITCODE
  } finally { Pop-Location }
  foreach ($line in $text) { $line.Replace($lab, '<lab>').Replace($env:CARGO_TARGET_DIR, '<target>') }
  "exit=$code"
}

"# $([Environment]::OSVersion.VersionString) $([Runtime.InteropServices.RuntimeInformation]::OSArchitecture), native, Smart App Control off; pwsh $($PSVersionTable.PSVersion)"
"start $([DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ'))"
'== versions'
rustc -V
cargo -V
cargo sqlx --version
Remove-Item -Recurse -Force (Join-Path $lab '.sqlx') -ErrorAction SilentlyContinue

Invoke-Step '1. Online: query! with a misspelled column' $DatabaseUrl '' {
  cargo build -q --features bad-column
}
Invoke-Step '2. Online: query_as! into a struct whose email is String (the column is nullable)' $DatabaseUrl '' {
  cargo build -q --features bad-type
}
Invoke-Step '3. Online: the crate as committed' $DatabaseUrl '' {
  cargo build -q
}
Invoke-Step '4. Write the offline query data' $DatabaseUrl '' {
  cargo sqlx prepare
}
'$ Get-ChildItem .sqlx'
Get-ChildItem (Join-Path $lab '.sqlx') | ForEach-Object { "$($_.Name)  $($_.Length) bytes" }
Invoke-Step '5. Offline: DATABASE_URL unset, SQLX_OFFLINE=true, crate rebuilt from scratch' '' 'true' {
  cargo clean -q -p async-http-lab; cargo build -q
}
Invoke-Step '6. Offline: a new query! that is not in .sqlx' '' 'true' {
  cargo build -q --features new-query
}
Invoke-Step '7. No DATABASE_URL and no SQLX_OFFLINE, .sqlx present' '' '' {
  cargo clean -q -p async-http-lab; cargo build -q
}
Invoke-Step '8. DATABASE_URL set to a port where nothing listens, SQLX_OFFLINE unset' $ClosedUrl '' {
  cargo clean -q -p async-http-lab; cargo build -q
}
Invoke-Step '9. The same DATABASE_URL with SQLX_OFFLINE=true' $ClosedUrl 'true' {
  cargo clean -q -p async-http-lab; cargo build -q
}
Invoke-Step '10. CI check: .sqlx up to date' $DatabaseUrl '' {
  cargo sqlx prepare --check
}
Invoke-Step '11. CI check with the new query compiled in' $DatabaseUrl '' {
  cargo sqlx prepare --check -- --features new-query
}
''
"end $([DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ'))"
