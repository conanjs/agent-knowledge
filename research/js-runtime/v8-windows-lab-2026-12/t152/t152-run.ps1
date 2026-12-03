<#
t152-run.ps1: runs the T-152 jobs (agent-knowledge tracker item T-152, phase A) on the two WSL Linux x64 builds.
  E9c = official node-v24.22.3-linux-x64                         (pointer compression off)
  E9n = unofficial node-v24.22.3-linux-x64-pointer-compression   (pointer compression on, 31-bit Smis)
Jobs file: one job per line, "label|build|arguments", build c (E9c) or n (E9n); '#' lines are skipped.
The arguments follow the node path and run in ~/t152 (scripts copied there from .\scripts by -Sync).
Before every job: wait until a 2-second average of \Processor(_Total)\% Processor Time is below -MaxCpu,
up to -Tries tries of -TrySec seconds each; the job then starts (marked "not quiet" if it never dropped).
Output: runs\<label>.txt (header + stdout + stderr), one line per job in run-log.csv.
#>
param(
  [string]$Jobs,
  [double]$MaxCpu = 20,
  [int]$Tries = 3,
  [int]$TrySec = 45,
  [switch]$Sync,          # copy .\scripts to ~/t152 first
  [switch]$Fetch,         # copy ~/t152/prof back to .\prof after the jobs
  [string]$OutDir = 'runs' # phase A2 (2026-12-03): perf\runs; a job whose arguments contain {NODE} runs as written,
                           # with {NODE} replaced by the build's node path (for python3 counters.py {NODE} ...)
)
$ErrorActionPreference = 'Stop'
$Here = $PSScriptRoot
$Distro = 'Ubuntu-24.04'
$Utf8 = [Text.UTF8Encoding]::new($false)
$WslHome = (wsl -d $Distro --exec printenv HOME).Trim()
$Node = @{
  c = "$WslHome/node-lab/node-v24.22.3-linux-x64/bin/node"
  n = "$WslHome/node-pc/node-v24.22.3-linux-x64-pointer-compression/bin/node"
}
$Log = Join-Path $Here 'run-log.csv'
if (-not (Test-Path $Log)) { 'start,label,build,cpu_start_pct,quiet,tries,waited_s,exit,wall_ms,command' | Set-Content -Encoding utf8 $Log }

if ($Sync) {
  wsl -d $Distro --exec bash -c "mkdir -p ~/t152/prof && cp /mnt/d/Company/labs-windows/js/out/t152/scripts/* ~/t152/" | Out-Null
}

function Wait-Quiet {
  $t0 = Get-Date; $cpu = $null
  for ($try = 1; $try -le $Tries; $try++) {
    $deadline = (Get-Date).AddSeconds($TrySec)
    do {
      $cpu = (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 2 -MaxSamples 1).CounterSamples[0].CookedValue
      if ($cpu -lt $MaxCpu) { return [pscustomobject]@{ Cpu = [math]::Round($cpu, 1); Quiet = $true; Tries = $try; Waited = [int]((Get-Date) - $t0).TotalSeconds } }
    } while ((Get-Date) -lt $deadline)
  }
  [pscustomobject]@{ Cpu = [math]::Round($cpu, 1); Quiet = $false; Tries = $Tries; Waited = [int]((Get-Date) - $t0).TotalSeconds }
}

if ($Jobs) {
  foreach ($line in Get-Content $Jobs) {
    if (-not $line.Trim() -or $line.TrimStart().StartsWith('#')) { continue }
    $label, $build, $args1 = $line.Split('|', 3)
    $label = $label.Trim(); $build = $build.Trim(); $args1 = $args1.Trim()
    $cmd = if ($args1.Contains('{NODE}')) { $args1.Replace('{NODE}', $Node[$build]) } else { "$($Node[$build]) $args1" }
    $q = Wait-Quiet
    $start = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ss')
    $o = [IO.Path]::GetTempFileName(); $e = [IO.Path]::GetTempFileName()
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $p = Start-Process -FilePath 'wsl.exe' -ArgumentList "-d $Distro --cd $WslHome/t152 --exec bash -c `"$cmd`"" -NoNewWindow -PassThru -RedirectStandardOutput $o -RedirectStandardError $e
    $p.WaitForExit(); $sw.Stop()
    $shown = $cmd.Replace($WslHome, '~')
    $hdr = @(
      "# T-152 job: $label | build: $(if ($build -eq 'c') { 'E9c (official node-v24.22.3-linux-x64)' } else { 'E9n (node-v24.22.3-linux-x64-pointer-compression)' })",
      "# command (cwd ~/t152): $shown",
      "# start $start | CPU before the run (2-second average of \Processor(_Total)\% Processor Time): $($q.Cpu)% | quiet (below $MaxCpu%): $($q.Quiet) | tries $($q.Tries), waited $($q.Waited) s",
      "# exit $($p.ExitCode) | wall $([int]$sw.Elapsed.TotalMilliseconds) ms",
      '# ---- stdout'
    )
    $body = @($hdr) + [IO.File]::ReadAllLines($o, $Utf8) + @('# ---- stderr') + [IO.File]::ReadAllLines($e, $Utf8)
    New-Item -ItemType Directory -Force (Join-Path $Here $OutDir) | Out-Null
    [IO.File]::WriteAllLines((Join-Path $Here "$OutDir\$label.txt"), [string[]]$body, $Utf8)
    Remove-Item $o, $e -ErrorAction SilentlyContinue
    ('{0},{1},{2},{3},{4},{5},{6},{7},{8},"{9}"' -f $start, $label, $build, $q.Cpu, $q.Quiet, $q.Tries, $q.Waited, $p.ExitCode, [int]$sw.Elapsed.TotalMilliseconds, $shown) | Add-Content -Encoding utf8 $Log
    Write-Host ("{0} [{1}] CPU {2}% quiet={3} exit {4} {5} ms" -f $label, $build, $q.Cpu, $q.Quiet, $p.ExitCode, [int]$sw.Elapsed.TotalMilliseconds)
  }
}

if ($Fetch) {
  wsl -d $Distro --exec bash -c "cp ~/t152/prof/* /mnt/d/Company/labs-windows/js/out/t152/prof/ 2>/dev/null; ls ~/t152/prof | wc -l"
}
