# Runs every lab script natively on Windows with both CPython 3.15.2 builds.
# Usage (PowerShell 7):  pwsh -NoProfile -File run_native.ps1 [-Run 1]
# Each run gets a fresh work folder next to this script; outputs go to out\.
param([int]$Run = 1)
$ErrorActionPreference = 'Stop'
$lab = $PSScriptRoot
$builds = [ordered]@{
    'default'       = "$env:LOCALAPPDATA\Programs\python-lab\3.15.2\python.exe"
    'freethreaded'  = "$env:LOCALAPPDATA\Programs\python-lab\3.15.2-freethreaded\python3.15t.exe"
}
$jobs = @(
    @{ name = 'queue';       args = @('lab_queue.py') },
    @{ name = 'context';     args = @('lab_context.py') },
    @{ name = 'json';        args = @('lab_json.py') },
    @{ name = 'library';     args = @('lab_library.py') },
    @{ name = 'rotation';    args = @('lab_rotation.py') },
    @{ name = 'pool-manager'; args = @('lab_processpool.py', 'default', 'manager') },
    @{ name = 'pool-mp';     args = @('lab_processpool.py', 'default', 'mp') }
)
New-Item -ItemType Directory -Force "$lab\out" | Out-Null
foreach ($b in $builds.Keys) {
    $work = Join-Path $lab "work-$b-run$Run"
    if (Test-Path $work) { Remove-Item -Recurse -Force $work }
    New-Item -ItemType Directory $work | Out-Null
    Copy-Item "$lab\*.py" $work
    Push-Location $work
    try {
        foreach ($j in $jobs) {
            $out = "$lab\out\win-$b-$($j.name)-run$Run.txt"
            # -E -s: ignore PYTHON* variables and the user site; unlike -I, keep
            # the script's folder on sys.path so the scripts can import logsetup.
            & $builds[$b] -E -s @($j.args) *> $out
            "exit code $LASTEXITCODE" | Add-Content $out
            Write-Host "$b $($j.name): exit $LASTEXITCODE"
        }
    } finally { Pop-Location }
}
