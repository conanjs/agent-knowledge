# Runs both lab programs natively on Windows with the .NET 10 SDK and writes
# out/authlab-windows-native.txt and out/types-windows-native.txt, each with a header line and its UTC start and end.
# Usage, from this folder: pwsh -File run-native.ps1 [-Dotnet <dotnet.exe>] [-Packages <empty folder for NuGet packages>]
param(
    [string]$Dotnet = "$env:LOCALAPPDATA\Microsoft\dotnet\dotnet.exe",
    [string]$Packages = ''
)
$ErrorActionPreference = 'Stop'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = 'true'
if ($Packages) { $env:NUGET_PACKAGES = $Packages }
New-Item -ItemType Directory -Force -Path out | Out-Null
$sdk = & $Dotnet --version
foreach ($name in 'authlab', 'types') {
    $start = [DateTime]::UtcNow.ToString('yyyy-MM-dd HH:mm:ss')
    $lines = & $Dotnet run "$name.cs" 2>&1 | ForEach-Object { "$_" }
    $code = $LASTEXITCODE
    $end = [DateTime]::UtcNow.ToString('yyyy-MM-dd HH:mm:ss')
    $header = "# $name.cs | Windows 11 x64 native (Smart App Control off) | .NET SDK $sdk | PowerShell $($PSVersionTable.PSVersion) | $start-$end UTC | exit $code"
    Set-Content -Path "out/$name-windows-native.txt" -Value (@($header) + $lines) -Encoding utf8NoBOM
    Write-Output "$name.cs exit $code"
}
