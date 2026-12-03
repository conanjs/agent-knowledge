# T-159 quiet-wave runner: absolute per-item costs of max()/loop, str.count/loop and s += p/join on the same laptop,
# for the python.org default build (pymalloc, and with PYTHONMALLOC=mimalloc and =malloc), the python.org free-threaded
# build, and the Linux python:3.15.2-slim image (GCC 14.2.0, PGO + LTO, computed gotos), default and PYTHONMALLOC=mimalloc.
# Run alone on a quiet machine, from a normal PowerShell 7:
#   pwsh -NoProfile -File D:\Company\labs-windows\round-1203\w1-python\run_t159_quiet.ps1            # 3 runs per variant
#   pwsh -NoProfile -File D:\Company\labs-windows\round-1203\w1-python\run_t159_quiet.ps1 -Smoke     # tiny counts, runner test
# Each run: its own process, CPU affinity 0xFF (8 logical CPUs, inherited from this runner) or --cpuset-cpus=0-7 for the
# container, started only after the Windows CPU use (2 s average) is below -MaxCpu. PYTHONMALLOC is honoured only without
# -E, so those runs use -P -s instead of -I. Outputs: out-t159\<variant>_run<n>.out and out-t159\loadlog.txt.
param([switch]$Smoke, [int]$Runs = 3, [double]$MaxCpu = 15, [int]$WaitSeconds = 120)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $here ($Smoke ? 'out-t159-smoke' : 'out-t159')
New-Item -ItemType Directory -Force $out | Out-Null
$log = Join-Path $out 'loadlog.txt'
$py = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
$pyt = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2-freethreaded\python3.15t.exe'
$image = 'python@sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5'
$extra = $Smoke ? @('--smoke') : @()
[Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity = [IntPtr]0xFF

function Get-Cpu {
    (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 2).CounterSamples.CookedValue |
        Measure-Object -Average | ForEach-Object Average
}
function Wait-Quiet {
    $deadline = (Get-Date).AddSeconds($WaitSeconds)
    do { $c = Get-Cpu; if ($c -lt $MaxCpu) { return ('{0:N1}%' -f $c) } } while ((Get-Date) -lt $deadline)
    return ('{0:N1}% BUSY' -f $c)
}
# Each variant: a script block that runs t159_quiet.py once and writes its output to the file given.
$variants = [ordered]@{
    'win_default'          = { param($f) & $py -I t159_quiet.py @extra *> $f }
    'win_default_mimalloc' = { param($f) $env:PYTHONMALLOC = 'mimalloc'; try { & $py -P -s t159_quiet.py @extra *> $f } finally { Remove-Item Env:PYTHONMALLOC } }
    'win_default_malloc'   = { param($f) $env:PYTHONMALLOC = 'malloc'; try { & $py -P -s t159_quiet.py @extra *> $f } finally { Remove-Item Env:PYTHONMALLOC } }
    'win_ft'               = { param($f) & $pyt -I t159_quiet.py @extra *> $f }
    'linux_default'        = { param($f) docker run --rm --name r1203-quiet-t159 --network none --cpuset-cpus=0-7 -v "${here}:/w:ro" -w /w $image python3 -I t159_quiet.py @extra *> $f }
    'linux_default_mimalloc' = { param($f) docker run --rm --name r1203-quiet-t159 --network none --cpuset-cpus=0-7 -e PYTHONMALLOC=mimalloc -v "${here}:/w:ro" -w /w $image python3 -P -s t159_quiet.py @extra *> $f }
}
Push-Location $here
try {
    Add-Content $log ('== t159 {0} pass {1} | affinity 0x{2:X}' -f ($Smoke ? 'smoke' : 'quiet'), (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'),
        [int][Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity)
    foreach ($r in 1..$Runs) {
        foreach ($name in $variants.Keys) {   # variants interleaved within each run, so slow drift hits all of them
            $before = Wait-Quiet; $t0 = Get-Date
            $file = Join-Path $out "${name}_run$r.out"
            & $variants[$name] $file
            Add-Content $log ('{0,-26} run{1} start {2} CPU {3} | end CPU {4:N1}% | {5:N1} s' -f $name, $r, $t0.ToString('HH:mm:ss'), $before, (Get-Cpu), ((Get-Date) - $t0).TotalSeconds)
        }
    }
    Add-Content $log ('== done {0}' -f (Get-Date -Format 'HH:mm:ss'))
} finally { Pop-Location }
Get-ChildItem $out -Filter *.out | ForEach-Object { Select-String -Path $_.FullName -Pattern '^RESULT' | ForEach-Object { "$($_.Filename): $($_.Line)" } }
