# T-195, 2026-12-04: runs sigwin.cs natively on Windows 11 x64 (PosixSignalRegistration and console control events).
# Run from PowerShell 7 in this folder:  pwsh -NoProfile -File run-sigwin.ps1
# Build output and the children's log files go to $Artifacts, outside the repo; the parent copies every child log line
# into out-sig-windows.txt. The parent allocates its own console, so a console window may appear for a few seconds.
param([string]$Artifacts = 'D:\Company\labs-windows\round-1204\t195\artifacts')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:NuGetAudit = 'false'
if (Test-Path $Artifacts) { Remove-Item -Recurse -Force $Artifacts }
$os = Get-CimInstance Win32_OperatingSystem
cmd /c "dotnet run sigwin.cs --artifacts-path `"$Artifacts`" -- parent out-sig-windows.txt `"$Artifacts\logs`" > run-sigwin.stdout 2> run-sigwin.err"
$rc = $LASTEXITCODE
@(
    "date: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')"
    "os: $($os.Caption) $($os.Version) (build $($os.BuildNumber)) $($os.OSArchitecture)"
    "shell: PowerShell $($PSVersionTable.PSVersion)"
    "dotnet: SDK $(dotnet --version)"
    "dotnet run exit code $rc; stdout run-sigwin.stdout ($((Get-Item run-sigwin.stdout).Length) bytes); stderr run-sigwin.err ($((Get-Item run-sigwin.err).Length) bytes)"
) | Set-Content run-sigwin.log
Get-Content run-sigwin.log, out-sig-windows.txt
