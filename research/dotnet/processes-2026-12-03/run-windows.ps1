# T-185, 2026-12-03: runs proc.cs natively on Windows 11 x64 twice and records the SDK and OS it ran on.
# Run from PowerShell 7 in this folder:  pwsh -NoProfile -File run-windows.ps1
# The file-based app's build output (bin, obj) goes to $Artifacts, outside the repo; the script deletes it first,
# so run 1 builds from scratch. cmd.exe does the redirection, so the files hold the program's bytes unchanged.
param([string]$Artifacts = 'D:\Company\labs-windows\round-1203\w7-t185\artifacts')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:NuGetAudit = 'false'   # as in the Linux run: nuget.config clears the package sources, so nothing can be downloaded
if (Test-Path $Artifacts) { Remove-Item -Recurse -Force $Artifacts }

$os = Get-CimInstance Win32_OperatingSystem
$log = @(
    "date: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')"
    "os: $($os.Caption) $($os.Version) (build $($os.BuildNumber)) $($os.OSArchitecture); PROCESSOR_ARCHITECTURE $env:PROCESSOR_ARCHITECTURE"
    "shell: PowerShell $($PSVersionTable.PSVersion)"
    "dotnet: SDK $(dotnet --version); runtimes: $((dotnet --list-runtimes) -join '; ')"
    "NuGetAudit=$env:NuGetAudit; artifacts: $Artifacts"
)
cmd /c "dotnet --info > dotnet-info-windows.txt 2>&1"

foreach ($run in 1, 2) {
    $out = if ($run -eq 1) { 'out-proc-windows.txt' } else { 'out-proc-windows-run2.txt' }
    cmd /c "dotnet run proc.cs --artifacts-path `"$Artifacts`" > $out 2> run-windows-$run.err"
    $log += "run ${run}: dotnet run exit code $LASTEXITCODE; stdout $out ($((Get-Item $out).Length) bytes); stderr run-windows-$run.err ($((Get-Item "run-windows-$run.err").Length) bytes)"
}
$log += "app host: $((Get-ChildItem $Artifacts -Recurse -Filter proc.exe | Select-Object -ExpandProperty FullName) -join '; ')"
$same = (Get-FileHash out-proc-windows.txt).Hash -eq (Get-FileHash out-proc-windows-run2.txt).Hash
$log += "run 1 and run 2 outputs identical: $same"
$log | Set-Content run-windows.log
$log
