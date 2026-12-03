# elevated.ps1: the T-96 admin steps, run once with Start-Process -Verb RunAs -Wait (one UAC prompt).
# 1. what elevation changes (token groups, integrity level); 2. a logman ETW session for Microsoft-Windows-DotNETRuntime
# (GC keyword 0x1, level 4) and the NT Kernel Logger, each stopped again; 3. PerfView collect for 10 s.
# Every session started here is stopped here; the final logman query -ets shows what is left.
param([string]$Lab = 'D:\Company\labs-windows\dotnet-native\etw')
$ErrorActionPreference = 'Continue'
$out = Join-Path $Lab 'out'
New-Item -ItemType Directory -Force $out | Out-Null
Start-Transcript -Path (Join-Path $out 'elevated-transcript.txt') -Force | Out-Null
function Step([string]$name) { "`n##### $name  ($(Get-Date -Format o))" }
$dll = Join-Path $Lab 'bin\target.dll'
$dotnet = Join-Path $env:LOCALAPPDATA 'Microsoft\dotnet\dotnet.exe'

Step 'identity and elevation'
"IsInRole(Administrator) = $(([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator))"
whoami /groups /fo csv | ConvertFrom-Csv | Where-Object { $_.'Group Name' -match 'Administrators|Mandatory Label|Performance Log' } | Format-Table 'Group Name', Attributes -AutoSize | Out-String -Width 200
Step 'logman query -ets (before)'
logman query -ets

Step 'start the target (net10.0, 40 s)'
$target = Start-Process -FilePath $dotnet -ArgumentList "`"$dll`" 40" -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $out 'target.txt')
Start-Sleep 2
"target pid $($target.Id)"

Step 'logman: user-mode session for Microsoft-Windows-DotNETRuntime (GC keyword 0x1, level 4)'
Remove-Item (Join-Path $out 'clr*.etl') -ErrorAction SilentlyContinue
logman start lab-clr -p Microsoft-Windows-DotNETRuntime 0x1 0x4 -o (Join-Path $out 'clr.etl') -ets; "exit $LASTEXITCODE"
logman query lab-clr -ets
Start-Sleep 5
logman stop lab-clr -ets; "exit $LASTEXITCODE"

Step 'logman: NT Kernel Logger (process, thread)'
logman start "NT Kernel Logger" -p "Windows Kernel Trace" "(process,thread)" -o (Join-Path $out 'kernel.etl') -ets; "exit $LASTEXITCODE"
Start-Sleep 3
logman stop "NT Kernel Logger" -ets; "exit $LASTEXITCODE"

Step 'PerfView collect, 10 s, elevated shell (no relaunch expected)'
$pv = Join-Path (Split-Path $Lab) 'dl\perfview\PerfView.exe'
$pvLog = Join-Path $out 'perfview-collect.log'
$pvp = Start-Process -FilePath $pv -ArgumentList '/AcceptEULA', '/NoGui', '/MaxCollectSec:10', "/DataFile:$(Join-Path $out 'perfview.etl')", "/LogFile:$pvLog", 'collect' -PassThru -Wait
"PerfView exit code $($pvp.ExitCode)"
Get-ChildItem $out -Filter 'perfview*' | Select-Object Name, Length | Format-Table -AutoSize | Out-String

Step 'wait for the target'
$target.WaitForExit(60000) | Out-Null
Get-Content (Join-Path $out 'target.txt')

Step 'logman query -ets (after: every lab session must be gone)'
logman query -ets
Get-ChildItem $out -Filter '*.etl*' | Select-Object Name, Length | Format-Table -AutoSize | Out-String
Stop-Transcript | Out-Null
