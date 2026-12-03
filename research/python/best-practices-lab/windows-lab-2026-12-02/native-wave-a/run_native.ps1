# Native Windows behaviour runs of the Python lab probes (wave A, 2026-12-02): both CPython 3.15.2 builds from python.org.
# Each probe runs with -I, one at a time, from the run folder; the Windows CPU use (2 s average) is logged before and after.
# Usage: pwsh -File run_native.ps1 <label>      Outputs: out\<label>\<build>__<script>.txt, out\<label>\loadlog.txt
param([string]$Label = 'r1')
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$run = Join-Path $here 'run'
$out = Join-Path $here "out\$Label"
New-Item -ItemType Directory -Force $out | Out-Null
$log = Join-Path $out 'loadlog.txt'
$py = @{
    default = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
    ft      = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2-freethreaded\python3.15t.exe'
}
function Get-Cpu {
    try {
        (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 2).CounterSamples.CookedValue |
            Measure-Object -Average | ForEach-Object { '{0:N1}%' -f $_.Average }
    } catch { '{0}% (Win32_Processor)' -f (Get-CimInstance Win32_Processor).LoadPercentage }
}
function Invoke-Probe([string]$build, [string]$script, [string[]]$extra = @(), [string[]]$flags = @(), [string]$tag = '') {
    $name = "${build}__$([IO.Path]::GetFileNameWithoutExtension($script))$tag.txt"
    $t0 = Get-Date
    Add-Content $log ("{0,-45} start {1} Windows CPU (2 s): {2}" -f $name, $t0.ToString('HH:mm:ss'), (Get-Cpu))
    Push-Location $run
    try {
        $p = Start-Process -FilePath $py[$build] -ArgumentList (@('-I') + $flags + @($script) + $extra) -NoNewWindow -Wait -PassThru `
            -RedirectStandardOutput "$out\$name" -RedirectStandardError "$out\$name.err"
        $code = $p.ExitCode
    } finally { Pop-Location }
    $err = Get-Content "$out\$name.err" -Raw
    if ($err) { Add-Content "$out\$name" $err }
    Remove-Item "$out\$name.err"
    Add-Content "$out\$name" "exit=$code"
    Add-Content $log ("{0,-45} end   {1} Windows CPU (2 s): {2} | exit {3} | {4:N1} s" -f $name, (Get-Date).ToString('HH:mm:ss'), (Get-Cpu), $code, ((Get-Date) - $t0).TotalSeconds)
}

Add-Content $log ("== native run {0} {1}" -f $Label, (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
foreach ($b in 'default', 'ft') {
    $v = & $py[$b] -I -c "import sys, sysconfig; print(sys.version, '| GIL enabled:', sys._is_gil_enabled(), '| Py_GIL_DISABLED:', sysconfig.get_config_var('Py_GIL_DISABLED'), '| thread_inherit_context:', sys.flags.thread_inherit_context)"
    Add-Content $log "$b : $($py[$b] -replace [regex]::Escape($env:LOCALAPPDATA), '%LOCALAPPDATA%') : $v"
}
# Best-practices behaviour probes, default build (the security probes ran natively earlier; bench_* are timing: wave B)
foreach ($s in 'probe_idioms.py', 'probe_functions.py', 'probe_classes.py', 'probe_frozen.py', 'probe_radd.py',
               'probe_errors.py', 'probe_typing.py', 'probe_builtins.py', 'probe_xml.py', 'probe_text.py',
               'probe_projects.py', 'probe_projects_container.py', 'probe_testing.py') {
    Invoke-Probe default $s
}
Invoke-Probe default probe_oo.py -flags @('-OO') -tag '_OO'
foreach ($s in 'probe_specialize.py', 'probe_memory.py') { Invoke-Probe default $s; Invoke-Probe ft $s }
# Synchronization deep dive: section 4.1 to 4.3 on the default build, the thread probes on both builds
Invoke-Probe default sync_processes.py
Invoke-Probe default sync_asyncio.py
foreach ($b in 'default', 'ft') {
    foreach ($s in 'sync_threads.py', 'probe_longer.py', 'probe_nocall.py', 'probe_switch.py', 'probe_ctx_threads.py',
                   'probe_ctx_pool.py', 'probe_rwlock_starve.py', 'rw_writer_pref.py', 'as6_nowake.py', 'bsem1.py',
                   'probe_mp_bsem.py', 'sync_pipeline.py') {
        Invoke-Probe $b $s
    }
    Invoke-Probe $b probe_repeat.py -extra @('20')
}
Invoke-Probe default probe_as6.py
# Windows follow-ups: PY-T5's os.replace onto an open file, PY-Q13's empty environment, AS9 without SIGUSR1
foreach ($s in 'replace_open_win.py', 'empty_env_win.py', 'as9_win.py') { Invoke-Probe default $s }
Invoke-Probe ft replace_open_win.py
Add-Content $log ("== done {0}" -f (Get-Date -Format 'HH:mm:ss'))
