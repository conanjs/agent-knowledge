<#
t188-run.ps1: runs the T-188 jobs (agent-knowledge tracker item T-188: Linux perf on the pointer-compression gap) on the
two WSL Linux x64 builds. A copy of T-152's t152-run.ps1 with four changes: the WSL folder is ~/t188 and -Sync copies
this lab's scripts; the quiet gate is the mean of two 1-second samples (T-152: one 2-second sample), and both samples
are logged; up to 10 tries of 30 s; the header names T-188.
  E9c = official node-v24.22.3-linux-x64                         (pointer compression off)
  E9n = unofficial node-v24.22.3-linux-x64-pointer-compression   (pointer compression on, 31-bit Smis)
Jobs file: one job per line, "label|build|arguments", build c (E9c) or n (E9n); '#' lines are skipped.
The arguments follow the node path and run in ~/t188; a job whose arguments contain {NODE} runs as written, with {NODE}
replaced by the build's node path (bash rec.sh cyc <label> {NODE} ..., bash cnt.sh a {NODE} ...).
Before every job: wait until the mean of two 1-second samples of \Processor(_Total)\% Processor Time is below -MaxCpu,
up to -Tries tries of -TrySec seconds each; the job then starts (marked "not quiet" if it never dropped).
Output: runs\<label>.txt (header + stdout + stderr), one line per job in run-log.csv.
#>
param(
  [string]$Jobs,
  [double]$MaxCpu = 20,
  [int]$Tries = 10,
  [int]$TrySec = 30,
  [switch]$Sync,          # copy .\scripts to ~/t188 first
  [string]$OutDir = 'runs'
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
if (-not (Test-Path $Log)) { 'start,start_utc,label,build,cpu_start_pct,cpu_sample1,cpu_sample2,quiet,tries,waited_s,exit,wall_ms,command' | Set-Content -Encoding utf8 $Log }

if ($Sync) {
  wsl -d $Distro --exec bash -c "mkdir -p ~/t188/data && cp /mnt/d/Company/labs-windows/round-1203/w9-t188/scripts/* ~/t188/" | Out-Null
}

function Wait-Quiet {
  $t0 = Get-Date; $cpu = $null; $s = @($null, $null)
  for ($try = 1; $try -le $Tries; $try++) {
    $deadline = (Get-Date).AddSeconds($TrySec)
    do {
      $s = @((Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 2) | ForEach-Object { $_.CounterSamples[0].CookedValue })
      $cpu = ($s | Measure-Object -Average).Average
      if ($cpu -lt $MaxCpu) { return [pscustomobject]@{ Cpu = [math]::Round($cpu, 1); S1 = [math]::Round($s[0], 1); S2 = [math]::Round($s[1], 1); Quiet = $true; Tries = $try; Waited = [int]((Get-Date) - $t0).TotalSeconds } }
    } while ((Get-Date) -lt $deadline)
  }
  [pscustomobject]@{ Cpu = [math]::Round($cpu, 1); S1 = [math]::Round($s[0], 1); S2 = [math]::Round($s[1], 1); Quiet = $false; Tries = $Tries; Waited = [int]((Get-Date) - $t0).TotalSeconds }
}

if ($Jobs) {
  foreach ($line in Get-Content $Jobs) {
    if (-not $line.Trim() -or $line.TrimStart().StartsWith('#')) { continue }
    $label, $build, $args1 = $line.Split('|', 3)
    $label = $label.Trim(); $build = $build.Trim(); $args1 = $args1.Trim()
    $cmd = if ($args1.Contains('{NODE}')) { $args1.Replace('{NODE}', $Node[$build]) } else { "$($Node[$build]) $args1" }
    $q = Wait-Quiet
    $now = Get-Date
    $start = $now.ToString('yyyy-MM-ddTHH:mm:ss'); $startUtc = $now.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    $o = [IO.Path]::GetTempFileName(); $e = [IO.Path]::GetTempFileName()
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $p = Start-Process -FilePath 'wsl.exe' -ArgumentList "-d $Distro --cd $WslHome/t188 --exec bash -c `"$cmd`"" -NoNewWindow -PassThru -RedirectStandardOutput $o -RedirectStandardError $e
    $p.WaitForExit(); $sw.Stop()
    $shown = $cmd.Replace($WslHome, '~')
    $hdr = @(
      "# T-188 job: $label | build: $(if ($build -eq 'c') { 'E9c (official node-v24.22.3-linux-x64)' } else { 'E9n (node-v24.22.3-linux-x64-pointer-compression)' })",
      "# command (cwd ~/t188): $shown",
      "# start $start (UTC $startUtc) | CPU before the run (mean of two 1-second samples of \Processor(_Total)\% Processor Time): $($q.Cpu)% ($($q.S1), $($q.S2)) | quiet (below $MaxCpu%): $($q.Quiet) | tries $($q.Tries), waited $($q.Waited) s",
      "# exit $($p.ExitCode) | wall $([int]$sw.Elapsed.TotalMilliseconds) ms",
      '# ---- stdout'
    )
    $body = @($hdr) + [IO.File]::ReadAllLines($o, $Utf8) + @('# ---- stderr') + [IO.File]::ReadAllLines($e, $Utf8)
    New-Item -ItemType Directory -Force (Join-Path $Here $OutDir) | Out-Null
    [IO.File]::WriteAllLines((Join-Path $Here "$OutDir\$label.txt"), [string[]]$body, $Utf8)
    Remove-Item $o, $e -ErrorAction SilentlyContinue
    ('{0},{1},{2},{3},{4},{5},{6},{7},{8},{9},{10},{11},"{12}"' -f $start, $startUtc, $label, $build, $q.Cpu, $q.S1, $q.S2, $q.Quiet, $q.Tries, $q.Waited, $p.ExitCode, [int]$sw.Elapsed.TotalMilliseconds, $shown) | Add-Content -Encoding utf8 $Log
    Write-Host ("{0} [{1}] CPU {2}% ({3}, {4}) quiet={5} exit {6} {7} ms" -f $label, $build, $q.Cpu, $q.S1, $q.S2, $q.Quiet, $p.ExitCode, [int]$sw.Elapsed.TotalMilliseconds)
  }
}
