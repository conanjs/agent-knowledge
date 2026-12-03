# T-160: os.process_cpu_count() against the Windows CPU affinity, both python.org CPython 3.15.2 builds.
# Run from PowerShell 7: pwsh -NoProfile -File run_affinity.ps1   (writes affinity_probe.out next to this file)
# Four ways to limit the affinity: none; cmd's start /affinity; inherited from a parent limited to 0xFF (as quiet_native.ps1
# did); SetProcessAffinityMask called by the probe on its own process. Then the -X cpu_count override on top of the last.
$ErrorActionPreference = 'Stop'
$d = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $d 'affinity_probe.out'
$py = @{
    default = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
    ft      = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2-freethreaded\python3.15t.exe'
}
Set-Content $out ("== T-160 affinity probe, {0}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm'))
Push-Location $d
try {
    foreach ($b in 'default', 'ft') {
        $exe = $py[$b]
        Add-Content $out "`n## $b : no restriction"
        & $exe -I affinity_probe.py *>> $out
        Add-Content $out "## $b : cmd start /affinity F (4 CPUs)"
        cmd.exe /d /c "start `"`" /affinity F /b /wait `"$exe`" -I affinity_probe.py" *>> $out
        Add-Content $out "## $b : inherited from a parent PowerShell limited to 0xFF (8 CPUs), as in quiet_native.ps1"
        $child = "[Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity = [IntPtr]0xFF; & '$exe' -I affinity_probe.py"
        pwsh -NoProfile -Command $child *>> $out
        Add-Content $out "## $b : SetProcessAffinityMask(0x3) by the probe itself (2 CPUs)"
        & $exe -I affinity_probe.py --set 0x3 *>> $out
        Add-Content $out "## $b : SetProcessAffinityMask(0x3) and -X cpu_count=5"
        & $exe -I -X cpu_count=5 affinity_probe.py --set 0x3 *>> $out
    }
} finally { Pop-Location }
Get-Content $out
