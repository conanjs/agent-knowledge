# Wave B: native Windows timings of the Python best-practices lab, both CPython 3.15.2 builds (python.org NuGet packages).
# Run it alone on a quiet machine, from a normal (not elevated) PowerShell 7:
#   pwsh -NoProfile -File D:\Company\labs-windows\python\quiet_native.ps1            # the real pass (3 runs per build)
#   pwsh -NoProfile -File D:\Company\labs-windows\python\quiet_native.ps1 -Smoke -WaitSeconds 0   # tiny counts, runner test
# Each run is its own process, started with -I from the scripts' folder, with the runner's CPU affinity (logical CPUs 0-7,
# inherited by the child, so each run sees 8 logical CPUs like the M2 and the Linux quiet pass). Before each run the
# runner waits until the Windows CPU use (2 s average) is below -MaxCpu (15%), for at most -WaitSeconds (120 s); a run
# that starts above it is marked BUSY in the log.
# Outputs: out-quiet\<name>.out (out-smoke\ with -Smoke), the log loadlog.txt there, and the summaries sum_perf.txt,
# sum_builtins.txt and sum_timed.txt. The scripts come from quiet\ (smoke\), built by make_quiet.py.
param([switch]$Smoke, [int]$Runs = 3, [double]$MaxCpu = 15, [int]$WaitSeconds = 120)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $here ($Smoke ? 'smoke' : 'quiet')
$out = Join-Path $here ($Smoke ? 'out-smoke' : 'out-quiet')
New-Item -ItemType Directory -Force $out | Out-Null
$log = Join-Path $out 'loadlog.txt'
$py = @{
    default = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
    ft      = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2-freethreaded\python3.15t.exe'
}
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
function Invoke-Run([string]$label, [string]$build, [string]$script, [string]$name, [string[]]$extra = @()) {
    $before = Wait-Quiet
    $t0 = Get-Date
    Add-Content $log ('{0,-30} start {1} Windows CPU (2 s): {2}' -f $label, $t0.ToString('HH:mm:ss'), $before)
    Push-Location $src
    try {
        $p = Start-Process -FilePath $py[$build] -ArgumentList (@('-I', $script) + $extra) -NoNewWindow -Wait -PassThru `
            -RedirectStandardOutput "$out\$name.out" -RedirectStandardError "$out\$name.err"
    } finally { Pop-Location }
    $err = Get-Content "$out\$name.err" -Raw
    if ($err) { Add-Content "$out\$name.out" $err }
    Remove-Item "$out\$name.err"
    Add-Content "$out\$name.out" "exit=$($p.ExitCode)"
    Add-Content $log ('{0,-30} end   {1} Windows CPU (2 s): {2:N1}% | exit {3} | {4:N1} s' -f $label, (Get-Date).ToString('HH:mm:ss'), (Get-Cpu), $p.ExitCode, ((Get-Date) - $t0).TotalSeconds)
}

$start = Get-Date
Add-Content $log ('== {0} pass {1} | affinity 0x{2:X} | power plan: {3}' -f ($Smoke ? 'smoke' : 'quiet'), $start.ToString('yyyy-MM-dd HH:mm:ss'),
    [int][Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity, ((powercfg /getactivescheme) -replace '^.*\(|\)$', ''))
foreach ($b in 'default', 'ft') {
    Add-Content $log ("$b : " + (& $py[$b] -I -c "import os, sys; print(sys.version.splitlines()[0], '| GIL enabled:', sys._is_gil_enabled(), '| os.process_cpu_count():', os.process_cpu_count())"))
}
foreach ($stem in 'bench_perf', 'bench_builtins') {
    foreach ($r in 1..$Runs) { Invoke-Run "$stem run$r" default "$stem.py" "${stem}_run$r" }
    foreach ($r in 1..$Runs) { Invoke-Run "$stem ft_run$r" ft "$stem.py" "${stem}_ft_run$r" }
}
foreach ($stem in 'bench_passwords', 'probe_classes', 'probe_testing', 'bench_manager', 'rr1_one_thread') {
    foreach ($r in 1..$Runs) { Invoke-Run "$stem run$r" default "$stem.py" "${stem}_run$r" }
}
foreach ($stem in 'sync_threads', 'probe_rwlock_starve', 'rw_writer_pref', 'as6_nowake', 'sync_pipeline') {
    foreach ($r in 1..$Runs) { Invoke-Run "$stem run$r" default "$stem.py" "${stem}_run$r" }
    foreach ($r in 1..$Runs) { Invoke-Run "$stem ft_run$r" ft "$stem.py" "${stem}_ft_run$r" }
}
Add-Content $log ('== done {0} | {1:N0} s in all' -f (Get-Date).ToString('HH:mm:ss'), ((Get-Date) - $start).TotalSeconds)

# Summaries: the summarizers read their inputs from their own folder, so they run from a copy in the output folder.
if ($Runs -eq 3) {
    Copy-Item "$src\summarize_perf.py", "$src\summarize_timed.py" $out
    & $py.default -I "$out\summarize_perf.py" bench_perf > "$out\sum_perf.txt"
    & $py.default -I "$out\summarize_perf.py" bench_builtins > "$out\sum_builtins.txt"
    & $py.default -I "$out\summarize_timed.py" > "$out\sum_timed.txt"
}
Get-Content $log | Select-Object -Last 3
