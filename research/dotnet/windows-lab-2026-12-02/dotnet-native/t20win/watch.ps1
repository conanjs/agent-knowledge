# watch.ps1: dotnet watch test (MTP mode) natively on Windows, with two scripted edits of CalcTests.cs
# (the PowerShell twin of the Linux container's watch.sh). Output: ..\out\t148-watch-win.txt
$ErrorActionPreference = 'Stop'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'; $env:DOTNET_NOLOGO = 'true'
$env:NUGET_PACKAGES = 'D:\Company\labs-windows\dotnet-native\np'
$src = $PSScriptRoot
$work = Join-Path $src 'watchwork'
Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
New-Item -ItemType Directory $work | Out-Null
Copy-Item "$src\global.json" $work
Copy-Item -Recurse "$src\MsAot" $work
Remove-Item -Recurse -Force "$work\MsAot\bin", "$work\MsAot\obj" -ErrorAction SilentlyContinue
$log = Join-Path $work 'watch.out'; $err = Join-Path $work 'watch.err'
$marks = [System.Collections.Generic.List[string]]::new()
$marks.Add("DOTNET_USE_POLLING_FILE_WATCHER='$env:DOTNET_USE_POLLING_FILE_WATCHER'")
$p = Start-Process -FilePath dotnet -ArgumentList 'watch', 'test', '--project', 'MsAot', '--non-interactive' -WorkingDirectory $work `
  -RedirectStandardOutput $log -RedirectStandardError $err -PassThru -NoNewWindow
function Wait-Run([int]$count) {
  for ($i = 0; $i -lt 300; $i++) {
    $text = [System.IO.File]::Open($log, 'Open', 'Read', 'ReadWrite') | ForEach-Object { $r = [System.IO.StreamReader]::new($_); $r.ReadToEnd(); $r.Dispose() }
    if (([regex]::Matches($text, 'Test run summary')).Count -ge $count) { return }
    Start-Sleep 1
  }
  $marks.Add("(timed out waiting for run $count)")
}
$file = "$work\MsAot\CalcTests.cs"
try {
  Wait-Run 1; Start-Sleep 3
  $marks.Add(">>> edit 1 at $(Get-Date -Format o): DataRow(2, 2, 5) -> DataRow(2, 2, 4)")
  (Get-Content $file -Raw).Replace('DataRow(2, 2, 5)', 'DataRow(2, 2, 4)') | Set-Content -NoNewline $file
  Wait-Run 2; Start-Sleep 3
  $marks.Add(">>> edit 2 at $(Get-Date -Format o): Assert.AreEqual(5, 2 + 3) -> Assert.AreEqual(6, 2 + 3)")
  (Get-Content $file -Raw).Replace('Assert.AreEqual(5, 2 + 3)', 'Assert.AreEqual(6, 2 + 3)') | Set-Content -NoNewline $file
  Wait-Run 3; Start-Sleep 3
}
finally {
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*watch*test*--project MsAot*' -or $_.Name -eq 'MsAot.exe' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep 1
}
$out = Join-Path (Split-Path $src) 'out\t148-watch-win.txt'
@($marks) + @(Get-Content $log | Where-Object { $_ -notmatch '^\s*$|NU1903' }) + @('--- stderr ---') + @(Get-Content $err) |
  ForEach-Object { $_ -replace [regex]::Escape($work), '<work>' -replace [regex]::Escape($env:NUGET_PACKAGES), '<nuget>' } | Set-Content $out
Get-Content $out
