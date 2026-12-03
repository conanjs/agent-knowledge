# Runs the packaging lab natively on Windows with the python.org CPython 3.15.2 build.
# Usage (PowerShell 7):  pwsh -NoProfile -File run_native.ps1 [-Run 1] [-Work <folder>]
# Starts two pypiserver containers (A on 127.0.0.1:18111 with --disable-fallback,
# B on 127.0.0.1:18112 with the default fallback), both with authentication off
# (-P . -a .), runs lab_steps.py, writes out\win-run<N>.txt, removes the containers.
# The work folder defaults to %TEMP%, outside any Git checkout, because Hatchling
# applies the first .gitignore it finds in the project folder or above it.
param([int]$Run = 1, [string]$Work = "$env:TEMP\r1203-b2-t111\work-run$Run")
$ErrorActionPreference = 'Stop'
$lab = $PSScriptRoot
$py = "$env:LOCALAPPDATA\Programs\python-lab\3.15.2\python.exe"
$img = 'pypiserver/pypiserver@sha256:038126afe344248e83f938c1fd889a064c683322074373636821099a721f1fcf'
$a = 'r1203-b2-t111-win-pypi-a'
$b = 'r1203-b2-t111-win-pypi-b'
New-Item -ItemType Directory -Force "$lab\out" | Out-Null
docker rm -f $a $b 2>&1 | Out-Null
docker run -d --name $a -p 127.0.0.1:18111:8080 $img run -P . -a . --disable-fallback /data/packages | Out-Null
docker run -d --name $b -p 127.0.0.1:18112:8080 $img run -P . -a . /data/packages | Out-Null
try {
    # -E -s: ignore PYTHON* variables and the user site-packages.
    & $py -E -s "$lab\lab_steps.py" --work $Work --index-a http://127.0.0.1:18111 `
        --index-b http://127.0.0.1:18112 --out "$lab\out\win-run$Run.txt"
    Write-Host "lab_steps.py exit $LASTEXITCODE"
} finally {
    docker rm -f $a $b 2>&1 | Out-Null
}
