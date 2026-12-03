# T-77 natively on Windows: I7 (concurrent reader), the recipe's Windows-specific steps (i13), and i12_crash_replace's
# init step (the recipe as written, with File::open(dir).sync_all()). No crash test: this host is not killed.
$io = $PSScriptRoot; $out = Join-Path $io 'out_native_io.txt'; $bin = Join-Path $io 'bin'; $data = Join-Path $io 'data'
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
New-Item -ItemType Directory -Force $bin, $data | Out-Null
function Run([string]$exe, [string[]]$a) {
  "--- $exe $($a -join ' ')"
  $o = & (Join-Path $bin "$exe.exe") @a 2>&1 | ForEach-Object { "$_" }
  "exit=$LASTEXITCODE"; $o | Where-Object { $_ -ne '' }
}
$vol = Get-Volume -DriveLetter ($io.Substring(0, 1))
$log = @("######## Windows 11 x64 native (Smart App Control off), $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')",
  "$(rustc +1.100.0 -V); volume $($vol.DriveLetter): $($vol.FileSystemType), $($vol.DriveType)")
Copy-Item (Join-Path (Split-Path (Split-Path $io)) 'io\i12_crash_replace.rs') $io -Force
foreach ($f in 'i6_atomic_write', 'i12_crash_replace', 'i13_windows_replace') {
  $b = rustc +1.100.0 --edition 2024 -O -o (Join-Path $bin "$f.exe") (Join-Path $io "$f.rs") 2>&1 | Select-String '^error' -Context 0, 5
  if ($b) { $log += "build $f failed:"; $log += $b }
}
$log += '=== I7: 2,000 replacements of a 64 KiB file while another thread reads it (three runs per form)'
foreach ($i in 1..3) { foreach ($m in 'fs_write', 'rename') { $log += Run i6_atomic_write $m, (Join-Path $data 'atomic') } }
$log += '=== i13: the folder sync, and replacing a file that is still open'
$log += Run i13_windows_replace dir_sync, (Join-Path $data 'dirsync')
$log += Run i13_windows_replace open_target, (Join-Path $data 'opentarget')
$log += '=== i12_crash_replace init (the RB-I7 recipe as written, then the parent folder synced the same way)'
$log += Run i12_crash_replace init, (Join-Path $data 'crash')
$log += Run i12_crash_replace check, (Join-Path $data 'crash')
$log += "######## end $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')"
$log | Set-Content -Encoding utf8NoBOM $out
$log
