# phase2.ps1: every Chrome background-tab case of agent-knowledge tracker item T-53, on Windows, with the repetitions of
# section 6.2 of knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md. Run it alone on the machine:
#   pwsh -NoProfile -File <lab folder>\phase2.ps1 [-Quiet 15] [-Only <regex>] [-Extra] [-Smoke]
# Output: results\<stamp>\runs.jsonl (one JSON record per run), run.log (everything printed), summary.txt.
# A run marked INVALID (the page did not report the state of its mode at start and end) is repeated, at most twice.
# A run refused because the screen is locked or the display is off (exit 3) waits for the screen, up to 30 minutes.
#   -Smoke: run each selected case once with probes\smoke.js (no timing) to test the batch plumbing
param([int]$Quiet = 15, [string]$Only = '', [switch]$Extra, [switch]$Smoke)
$ErrorActionPreference = 'Continue'
$node = "$env:LOCALAPPDATA\Programs\node-lab\24.22.1\node.exe"
$here = $PSScriptRoot
$out = Join-Path $here ($(if ($Smoke) { 'smoke\batch-' } else { 'results\' }) + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force $out | Out-Null
$jsonl = Join-Path $out 'runs.jsonl'; $logf = Join-Path $out 'run.log'
function Write-Log([string]$s) { $s | Tee-Object -FilePath $logf -Append }

# keep the display on and the machine awake for the whole batch (Windows releases it when this script's process ends)
$ka = Start-Process pwsh -ArgumentList '-NoProfile', '-NonInteractive', '-File', "$here\win32.ps1", 'keepawake', '-ParentPid', $PID -WindowStyle Hidden -PassThru
Write-Log "[batch] start $(Get-Date -Format o); keep-awake pid $($ka.Id); quiet threshold $Quiet %; other chrome.exe processes: $(@(Get-Process chrome -ErrorAction SilentlyContinue).Count)"
Write-Log "[batch] chrome $((Get-Item 'C:\Program Files\Google\Chrome\Application\chrome.exe').VersionInfo.ProductVersion); $(Get-CimInstance Win32_OperatingSystem | ForEach-Object { $_.Caption + ' ' + $_.Version }); power plan: $((powercfg /getactivescheme) -replace '.*\((.*)\).*','$1'); AC: $((Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue).BatteryStatus -eq 2)"

function Invoke-Case([string]$label, [string]$script, [string[]]$runArgs) {
  if ($Only -and $label -notmatch $Only) { return }
  if ($Smoke) { if ($label -notmatch '#1$') { return }; $script = 'smoke.js'; $label = "smoke $label" }
  for ($try = 1; $try -le 3; $try++) {
    for ($wait = 0; $wait -lt 60; $wait++) {
      # [string[]]: a one-element array from an if-expression is unrolled to a string, and @q then passed nothing (seen in the
      # run of 2026-12-02, whose records have no quietWaitMs)
      [string[]]$q = if ($Smoke) { @() } else { @("--wait-quiet=$Quiet") }
      & $node "$here\browser-run.mjs" @runArgs "--label=$label" "--out=$jsonl" @q "$here\probes\$script" 2>&1 | ForEach-Object { Write-Log "$_" }
      $code = $LASTEXITCODE
      if ($code -ne 3) { break }
      Write-Log "[batch] screen locked or display off; waiting 30 s ($($wait + 1)/60)"; Start-Sleep -Seconds 30
    }
    if ($code -eq 3) { Write-Log "[batch] STOP: the screen stayed locked for 30 minutes"; exit 3 }
    if ($code -eq 0) { return }
    Write-Log "[batch] $label exit $code (try $try of 3)"
  }
}

# Round A, five runs per case, the cases interleaved so that drift over the batch touches all of them alike
for ($r = 1; $r -le 5; $r++) {
  Invoke-Case "tier visible #$r" 'tier.js' @('--mode=visible')
  Invoke-Case "tier hidden-tab #$r" 'tier.js' @('--mode=hidden-tab')
  Invoke-Case "tier minimized #$r" 'tier.js' @('--mode=minimized')
  Invoke-Case "tier occluded #$r" 'tier.js' @('--mode=occluded')
  Invoke-Case "tier unfocused #$r" 'tier.js' @('--mode=unfocused')
  Invoke-Case "tier focused #$r" 'tier.js' @('--mode=focused')
  Invoke-Case "tier headless #$r" 'tier.js' @('--mode=headless')
  Invoke-Case "front-then-hidden #$r" 'front-then-hidden.js' @('--mode=visible-then-hidden', '--hide-after=5000', '--sample=2000')
}
# Round B, three runs per case
for ($r = 1; $r -le 3; $r++) {
  Invoke-Case "tier hidden-tab nobg #$r" 'tier.js' @('--mode=hidden-tab', '--flag=--disable-renderer-backgrounding')
  Invoke-Case "tier hidden-tab no-timer-throttling #$r" 'tier.js' @('--mode=hidden-tab', '--flag=--disable-background-timer-throttling')
  Invoke-Case "tier headless nobg #$r" 'tier.js' @('--mode=headless', '--flag=--disable-renderer-backgrounding')
  Invoke-Case "probe20 hidden-tab #$r" 'probe20.js' @('--mode=hidden-tab', '--sample=2000')
  Invoke-Case "probe20 hidden-tab nobg #$r" 'probe20.js' @('--mode=hidden-tab', '--flag=--disable-renderer-backgrounding', '--sample=2000')
  Invoke-Case "probe20 hidden-tab nobg no-timer-throttling #$r" 'probe20.js' @('--mode=hidden-tab', '--flag=--disable-renderer-backgrounding', '--flag=--disable-background-timer-throttling', '--sample=2000')
  if ($Extra) {
    Invoke-Case "tier hidden-tab no-efficiency-mode #$r" 'tier.js' @('--mode=hidden-tab', '--js-flags=--no-efficiency-mode')
    Invoke-Case "tier hidden-tab replace #$r" 'tier.js' @('--mode=hidden-tab', '--load=replace')
  }
}
Write-Log "[batch] end $(Get-Date -Format o)"
& $node "$here\summarize.mjs" $jsonl --runs 2>&1 | Tee-Object -FilePath (Join-Path $out 'summary.txt')
