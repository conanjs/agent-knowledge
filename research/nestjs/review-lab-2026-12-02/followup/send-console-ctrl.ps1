# Windows only. Starts the shutdown-signals probe in its own (hidden) console, sends it a console control
# event the way a terminal does for Ctrl+C (event 0) or Ctrl+Break (event 1), and prints the child's log and
# exit code.
# Usage: pwsh -File send-console-ctrl.ps1 -Node <node.exe> -Event 0|1 [-Signals SIGINT,SIGBREAK] [-UseProcessExit]
param([Parameter(Mandatory)][string]$Node, [Parameter(Mandatory)][int]$Event, [string]$Signals = '', [switch]$UseProcessExit)
$ErrorActionPreference = 'Stop'
$log = Join-Path ([IO.Path]::GetTempPath()) ("nest-ctrl-{0}.log" -f [guid]::NewGuid())
$probeArgs = @('dist/probe-shutdown-signals.js', 'child', $log) + $(if ($Signals) { @($Signals) } else { @() })
$env:USE_PROCESS_EXIT = if ($UseProcessExit) { '1' } else { '' }
$p = Start-Process -FilePath $Node -ArgumentList $probeArgs -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru
for ($i = 0; $i -lt 100 -and -not ((Test-Path $log) -and (Get-Content $log -Raw) -match 'ready'); $i++) { Start-Sleep -Milliseconds 100 }

# The sender runs in a second hidden console, detaches from it, attaches to the child's console, ignores the
# event itself, and generates it for every process on that console (process group 0).
$sender = @'
param([int]$TargetPid, [int]$Event)
Add-Type -Namespace Lab -Name Con -MemberDefinition @"
[DllImport("kernel32.dll", SetLastError=true)] public static extern bool FreeConsole();
[DllImport("kernel32.dll", SetLastError=true)] public static extern bool AttachConsole(uint pid);
[DllImport("kernel32.dll", SetLastError=true)] public static extern bool SetConsoleCtrlHandler(System.IntPtr h, bool add);
[DllImport("kernel32.dll", SetLastError=true)] public static extern bool GenerateConsoleCtrlEvent(uint ev, uint group);
"@
[void][Lab.Con]::FreeConsole()
if (-not [Lab.Con]::AttachConsole($TargetPid)) { exit 2 }
[void][Lab.Con]::SetConsoleCtrlHandler([System.IntPtr]::Zero, $true)
if (-not [Lab.Con]::GenerateConsoleCtrlEvent($Event, 0)) { exit 3 }
Start-Sleep -Milliseconds 500
exit 0
'@
$senderFile = Join-Path ([IO.Path]::GetTempPath()) ("nest-ctrl-sender-{0}.ps1" -f [guid]::NewGuid())
Set-Content -Path $senderFile -Value $sender -Encoding utf8
$s = Start-Process -FilePath (Get-Process -Id $PID).Path -ArgumentList @('-NoProfile', '-File', $senderFile, '-TargetPid', $p.Id, '-Event', $Event) -WindowStyle Hidden -PassThru -Wait
$exited = $p.WaitForExit(10000)
if (-not $exited) { Stop-Process -Id $p.Id -Force; $code = 'still running after 10 s (killed by the script)' } else { $code = '{0} (0x{0:X8})' -f $p.ExitCode }
"event=$Event signals=$(if ($Signals) { $Signals } else { 'default list' }) useProcessExit=$([bool]$UseProcessExit) sender-exit=$($s.ExitCode)"
"  child exit code: $code"
"  child log: " + ((Get-Content $log) -join ' | ')
Remove-Item $log, $senderFile -ErrorAction SilentlyContinue
