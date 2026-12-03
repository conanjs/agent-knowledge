# quiet.ps1: the Windows replacement for tools/quiet.sh (tracker T-168, 2026-12-03). Dot-source it, then call
#   Invoke-Quiet <out base path> <env hashtable> <program> <argument array>
# for ONE timing run on an idle machine:
#   1. CPU gate (V's rule for this run): the 2-second average of \Processor(_Total)\% Processor Time, read with
#      Get-Counter -SampleInterval 2 -MaxSamples 1, must be below 20 %. Up to 3 tries of up to 45 s each (samples back to back);
#      if no sample is below the gate, the run is still made and marked BUSY in <base>.load and in the pass log.
#   2. the program runs in the foreground (never two timing runs at once): stdout to <base>.out, stderr to <base>.err, the exit
#      code to <base>.rc; the environment variables of the hashtable are set for that run only.
#   3. <base>.load: the counter, the gate result with every sample, the CPU value right before the run (the last gate sample)
#      and right after it (a fresh 2-second sample), the run's wall time and exit code.
#   4. a browser run that exits 4 (the runner's INVALID) is repeated, up to 3 attempts, as in quiet.sh.
# Windows has no load average: this replaces quiet.sh's `uptime` gate (one-minute load below 3.0) and its lab lock (one pass
# runs at a time on this machine, by design).
$script:CpuCounter = '\Processor(_Total)\% Processor Time'
$script:CpuGate = 20.0
$script:PassLog = $null

function Get-Cpu2s {
  [math]::Round((Get-Counter $script:CpuCounter -SampleInterval 2 -MaxSamples 1).CounterSamples[0].CookedValue, 1)
}

function Write-PassLog([string]$Line) {
  $l = "$(Get-Date -Format 'HH:mm:ss') $Line"
  if ($script:PassLog) { Add-Content -Path $script:PassLog -Value $l }
  Write-Host $l
}

function Wait-Idle {
  $samples = [System.Collections.Generic.List[double]]::new(); $t0 = Get-Date
  for ($try = 1; $try -le 3; $try++) {
    $tt = Get-Date
    while (((Get-Date) - $tt).TotalSeconds -lt 45) {
      $v = Get-Cpu2s; $samples.Add($v)
      if ($v -lt $script:CpuGate) {
        return [pscustomobject]@{ Ok = $true; Try = $try; Waited = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1); Samples = $samples; Last = $v }
      }
    }
  }
  [pscustomobject]@{ Ok = $false; Try = 3; Waited = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1); Samples = $samples; Last = $samples[$samples.Count - 1] }
}

function Invoke-Quiet {
  param([string]$Base, [hashtable]$Env, [string]$Exe, [string[]]$ArgList)
  New-Item -ItemType Directory -Force -Path (Split-Path $Base) | Out-Null
  $lines = [System.Collections.Generic.List[string]]::new()
  $lines.Add("counter: $script:CpuCounter, Get-Counter -SampleInterval 2 -MaxSamples 1 (2-second average); gate: below $script:CpuGate %, up to 3 tries of 45 s")
  $attempt = 1; $busyAny = $false
  while ($true) {
    $g = Wait-Idle
    $gate = if ($g.Ok) { "reached on try $($g.Try) after $($g.Waited) s" } else { "NOT reached after 3 tries ($($g.Waited) s): BUSY" }
    if (-not $g.Ok) { $busyAny = $true }
    $lines.Add("gate: $gate; samples: $($g.Samples -join ', ')")
    $lines.Add("before: $(Get-Date -Format 'HH:mm:ss') cpu $($g.Last) %")
    $saved = @{}
    foreach ($k in $Env.Keys) { $saved[$k] = [Environment]::GetEnvironmentVariable($k); [Environment]::SetEnvironmentVariable($k, [string]$Env[$k]) }
    $sw = [Diagnostics.Stopwatch]::StartNew()
    & $Exe @ArgList > "$Base.out" 2> "$Base.err"
    $rc = $LASTEXITCODE
    $sw.Stop()
    # a variable that was unset before is removed again (passing $null to SetEnvironmentVariable from PowerShell 7.6 leaves it set
    # to an empty string, which made Deno 2.9.8 panic on DENO_TOKIO_EVENT_INTERVAL=""; fixed 2026-12-03, T-168 the rest)
    foreach ($k in $Env.Keys) { if ($null -eq $saved[$k]) { Remove-Item -Path "Env:$k" -ErrorAction SilentlyContinue } else { [Environment]::SetEnvironmentVariable($k, $saved[$k]) } }
    $after = Get-Cpu2s
    $lines.Add("after:  $(Get-Date -Format 'HH:mm:ss') cpu $after % (attempt $attempt, exit $rc, run $([math]::Round($sw.Elapsed.TotalSeconds, 2)) s)")
    if ($rc -ne 4 -or $attempt -ge 3) { break }
    Move-Item -Force "$Base.out" "$Base.invalid$attempt.out"; Move-Item -Force "$Base.err" "$Base.invalid$attempt.err"
    $attempt++
  }
  if ($busyAny) { $lines.Add('BUSY: the CPU gate was not reached before this run') }
  Set-Content -Path "$Base.load" -Value $lines
  Set-Content -Path "$Base.rc" -Value $rc
  $leaf = Split-Path $Base -Leaf
  Write-PassLog ("run {0} exit {1} cpu before {2} after {3} gate try {4}{5} ({6} s)" -f $leaf, $rc, $g.Last, $after, $g.Try, $(if ($busyAny) { ' BUSY' } else { '' }), [math]::Round($sw.Elapsed.TotalSeconds, 1))
}
