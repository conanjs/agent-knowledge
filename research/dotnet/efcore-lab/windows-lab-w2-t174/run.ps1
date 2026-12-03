# T-174 quiet-wave run: EF Core 10.0.15 on SQLite, AsTracking against AsNoTracking and AsNoTrackingWithIdentityResolution
# (20 blogs x 100 posts), with the T-107 lab copy (its src/ and offline NuGet folder). One build-and-warm-up run with
# 5 iterations is discarded, then -Runs measured runs of 50 iterations, each started after the Windows CPU use (2 s
# average) is below -MaxCpu. Run alone on a quiet machine:
#   pwsh -NoProfile -File D:\Company\labs-windows\round-1203\w2-t174\run.ps1
param([int]$Runs = 3, [int]$Iterations = 50, [double]$MaxCpu = 20, [int]$WaitSeconds = 120)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$lab = 'D:\Company\labs-windows\round-1203\b2-t107'
$out = Join-Path $here 'out'
New-Item -ItemType Directory -Force $out | Out-Null
$log = Join-Path $out 'runlog.txt'
$env:NUGET_PACKAGES = Join-Path $lab 'nuget'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'; $env:DOTNET_NOLOGO = '1'

function Write-Log($m) { $m | Tee-Object -FilePath $log -Append }
function Get-Cpu {
    (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 2).CounterSamples.CookedValue |
        Measure-Object -Average | ForEach-Object Average
}
function Wait-Quiet {
    $deadline = (Get-Date).AddSeconds($WaitSeconds)
    do { $c = Get-Cpu; if ($c -lt $MaxCpu) { return ('{0:N1}%' -f $c) } } while ((Get-Date) -lt $deadline)
    return ('{0:N1}% BUSY' -f $c)
}

Write-Log ("== t174 quiet pass {0:yyyy-MM-dd HH:mm:ss} | dotnet {1} | {2} runs x {3} iterations" -f (Get-Date), (dotnet --version), $Runs, $Iterations)
Push-Location $lab
try {
    dotnet run src/efprobe.cs -c Release -- bench "$lab\work" 5 *> (Join-Path $out 'warmup.txt')
    if ($LASTEXITCODE -ne 0) { Get-Content (Join-Path $out 'warmup.txt') | Select-Object -Last 20; throw "warm-up exit $LASTEXITCODE" }
    for ($i = 1; $i -le $Runs; $i++) {
        $cpu = Wait-Quiet
        $f = Join-Path $out "bench-run$i.txt"
        dotnet run src/efprobe.cs -c Release -- bench "$lab\work" $Iterations *> $f
        if ($LASTEXITCODE -ne 0) { throw "run $i exit $LASTEXITCODE" }
        Write-Log "run$i start CPU $cpu"
        Get-Content $f | Select-String 'iterations=' | ForEach-Object { Write-Log "  $($_.Line.Trim())" }
    }
}
finally {
    Pop-Location
    Write-Log ("== done {0:HH:mm:ss}" -f (Get-Date))
}
