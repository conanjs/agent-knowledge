# Explains why the Windows and the Linux builds of the same sources differ.
# Usage (PowerShell 7), after run_native.ps1 -Run <N>:  pwsh -NoProfile -File run_compare.ps1 [-Run 1]
# 1. In the python:3.15.2-slim container, builds the demo once more from copies set
#    to mode 0644 (as step S14 of the Linux transcript does) into a scratch folder.
# 2. Runs tools\compare_archives.py on the Linux build and on the Windows build of
#    run <N> (work folder dist\), first with the container's zlib, then with the
#    Windows interpreter's zlib.
# 3. Runs the doc's one-line metadata check on both wheels, and lists the zip that
#    is appended to the lab-greet.exe launcher pip wrote in step S11 of run <N>.
# Writes out\compare-run<N>.txt. Needs network access to PyPI for build and hatchling.
param([int]$Run = 1, [string]$Work = "$env:TEMP\r1203-b2-t111\work-run$Run")
$ErrorActionPreference = 'Continue'
$lab = $PSScriptRoot
$py = "$env:LOCALAPPDATA\Programs\python-lab\3.15.2\python.exe"
$img = 'python@sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5'
$cmp = "$env:TEMP\r1203-b2-t111\compare-run$Run"
$out = "$lab\out\compare-run$Run.txt"
$whl = 'lab_greet-0.1.0-py3-none-any.whl'
$sdist = 'lab_greet-0.1.0.tar.gz'
Remove-Item -Recurse -Force $cmp -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$cmp\lnx-dist" | Out-Null
$inner = @"
set -e
python -m venv /tmp/t
/tmp/t/bin/python -m pip install -q --disable-pip-version-check --progress-bar off build==1.6.1
cp -r /lab/demo /tmp/demo
find /tmp/demo -type f -exec chmod 0644 {} +
/tmp/t/bin/python -m build /tmp/demo --outdir /lnx-dist 2>&1 | grep -E 'hatchling==|Successfully built'
echo
python -I /lab/tools/compare_archives.py linux=/lnx-dist/$whl windows=/win-dist/$whl linux=/lnx-dist/$sdist windows=/win-dist/$sdist
"@ -replace "`r", ''
$pypiImg = 'pypiserver/pypiserver@sha256:038126afe344248e83f938c1fd889a064c683322074373636821099a721f1fcf'
$lines = @('######## C0 versions: Docker Engine, and pypiserver and its Python in the index image')
$lines += docker version --format 'Docker Engine server {{.Server.Version}} ({{.Server.Os}}/{{.Server.Arch}})' 2>&1 | ForEach-Object { "$_" }
$lines += docker run --rm --name "r1203-b2-t111-ver-run$Run" --entrypoint python $pypiImg -c `
    "import sys, pypiserver; print('pypiserver', pypiserver.__version__, 'on Python', sys.version.split()[0])" 2>&1 | ForEach-Object { "$_" }
$lines += ''
$lines += @("######## C1 Linux build (python:3.15.2-slim, $img), then compare_archives.py with the container's zlib")
$lines += docker run --rm --name "r1203-b2-t111-cmp-run$Run" -v "${lab}:/lab:ro" `
    -v "$Work\dist:/win-dist:ro" -v "$cmp\lnx-dist:/lnx-dist" $img sh -c $inner 2>&1 | ForEach-Object { "$_" }
$lines += "[exit $LASTEXITCODE]"
$lines += ''
$lines += '######## C2 compare_archives.py with the Windows interpreter''s zlib'
$lines += & $py -I "$lab\tools\compare_archives.py" "windows=$Work\dist\$whl" "linux=$cmp\lnx-dist\$whl" `
    "windows=$Work\dist\$sdist" "linux=$cmp\lnx-dist\$sdist" 2>&1 | ForEach-Object { "$_" }
$lines += "[exit $LASTEXITCODE]"
$lines += ''
$lines += '######## C3 the one-line metadata check from the doc''s Verify table, on both wheels'
$check = "import sys, zipfile; z = zipfile.ZipFile(sys.argv[1]); m = next(n for n in z.namelist() if n.endswith('.dist-info/METADATA')); print([l for l in z.read(m).decode().splitlines() if l.startswith(('Requires-Dist', 'Provides-Extra'))])"
foreach ($pair in @(@('windows', "$Work\dist\$whl"), @('linux', "$cmp\lnx-dist\$whl"))) {
    $lines += "## $($pair[0]): python -c `"$check`" $whl"
    $lines += & $py -I -c $check $pair[1] 2>&1 | ForEach-Object { "$_" }
    $lines += "[exit $LASTEXITCODE]"
}
$lines += ''
$lines += '######## C4 the .exe launcher pip wrote into this run''s testenv (step S11): its appended zip'
$launcher = "import hashlib, sys, zipfile; p = sys.argv[1]; d = open(p, 'rb').read(); print('size', len(d), 'sha256', hashlib.sha256(d).hexdigest()); [print(i.filename, i.date_time, i.file_size) for i in zipfile.ZipFile(p).infolist()]"
$lines += & $py -I -c $launcher "$Work\testenv\Scripts\lab-greet.exe" 2>&1 | ForEach-Object { "$_" }
$lines += "[exit $LASTEXITCODE]"
$lines += ''
$lines += '######## C5 tools\launcher_check.py: the launcher installed twice without and twice with SOURCE_DATE_EPOCH'
$lines += & $py -I "$lab\tools\launcher_check.py" $cmp "$Work\dist\$whl" 2>&1 | ForEach-Object { "$_" }
$lines += "[exit $LASTEXITCODE]"
[IO.File]::WriteAllText($out, (($lines -join "`n") + "`n"), [Text.UTF8Encoding]::new($false))
Write-Host "wrote $out"
