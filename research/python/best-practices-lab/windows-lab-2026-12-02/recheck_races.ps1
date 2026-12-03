# Re-check after wave B (2026-12-03): the free-threaded race probes RR1-RR4 and RR7b, which wave A ran under load.
# Same scripts and interpreters as wave A (native-wave-a\run), -I, one at a time, Windows CPU (2 s) logged around each.
# Usage: pwsh -NoProfile -File recheck_races.ps1     Outputs: out-recheck\<build>__<script>[_n].txt, out-recheck\loadlog.txt
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$run = Join-Path $here 'native-wave-a\run'
$out = Join-Path $here 'out-recheck'
New-Item -ItemType Directory -Force $out | Out-Null
$log = Join-Path $out 'loadlog.txt'
$py = @{
    default = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
    ft      = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2-freethreaded\python3.15t.exe'
}
function Get-Cpu {
    (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 2).CounterSamples.CookedValue |
        Measure-Object -Average | ForEach-Object { '{0:N1}%' -f $_.Average }
}
function Invoke-Probe([string]$build, [string]$script, [string[]]$extra = @(), [string]$tag = '') {
    $name = "${build}__$([IO.Path]::GetFileNameWithoutExtension($script))$tag.txt"
    Add-Content $log ('{0,-36} start {1} Windows CPU (2 s): {2}' -f $name, (Get-Date).ToString('HH:mm:ss'), (Get-Cpu))
    Push-Location $run
    try { & $py[$build] -I $script @extra *> "$out\$name"; Add-Content "$out\$name" "exit=$LASTEXITCODE" } finally { Pop-Location }
    Add-Content $log ('{0,-36} end   {1} Windows CPU (2 s): {2}' -f $name, (Get-Date).ToString('HH:mm:ss'), (Get-Cpu))
}
Add-Content $log ('== recheck {0}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
foreach ($s in 'probe_longer.py', 'probe_nocall.py', 'probe_switch.py') { Invoke-Probe ft $s }
Invoke-Probe ft probe_repeat.py -extra @('20')
Invoke-Probe default probe_repeat.py -extra @('20')
foreach ($i in 1..3) { Invoke-Probe default as6_nowake.py -tag "_$i"; Invoke-Probe ft as6_nowake.py -tag "_$i" }
Add-Content $log ('== done {0}' -f (Get-Date -Format 'HH:mm:ss'))
