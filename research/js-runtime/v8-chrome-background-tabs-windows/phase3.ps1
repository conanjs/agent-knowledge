# phase3.ps1: the Chrome background-tab cases of agent-knowledge tracker item T-153 that the Windows batch of 2026-12-02
# (phase2.ps1) lacked, with the repetitions of section 6.2 of knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md:
# the same-site navigation case in a focused front tab, a hidden tab shown again, and a dedicated and a shared worker.
# Run it alone on the machine:
#   pwsh -NoProfile -File <lab folder>\phase3.ps1 [-Quiet 15] [-Only <regex>] [-Smoke]
# Output, retries and the screen rule as in phase2.ps1: results\<stamp>\runs.jsonl, run.log, summary.txt; a run marked
# INVALID is repeated, at most twice; a run refused for a locked screen or a display that is off waits, up to 30 minutes.
#   -Smoke: each selected case once, without the quiet wait, into smoke\batch-<stamp>. The cases that run tier.js or
#   tier-after-3000.js run probes\smoke.js instead (no timing), as in phase2.ps1; the new probes (tier-long.js,
#   worker-probe.js, sw-probe.js) run themselves, because smoke.js cannot test their plumbing (the worker messages, the
#   tab shown again after 6 s); their smoke output is not a result.
param([int]$Quiet = 15, [string]$Only = '', [switch]$Smoke)
$ErrorActionPreference = 'Continue'
$node = "$env:LOCALAPPDATA\Programs\node-lab\24.22.1\node.exe"
$here = $PSScriptRoot
$out = Join-Path $here ($(if ($Smoke) { 'smoke\batch-' } else { 'results\' }) + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force $out | Out-Null
$jsonl = Join-Path $out 'runs.jsonl'; $logf = Join-Path $out 'run.log'
function Write-Log([string]$s) { $s | Tee-Object -FilePath $logf -Append }

$ka = Start-Process pwsh -ArgumentList '-NoProfile', '-NonInteractive', '-File', "$here\win32.ps1", 'keepawake', '-ParentPid', $PID -WindowStyle Hidden -PassThru
Write-Log "[batch] start $(Get-Date -Format o); keep-awake pid $($ka.Id); quiet threshold $Quiet %; other chrome.exe processes: $(@(Get-Process chrome -ErrorAction SilentlyContinue).Count)"
Write-Log "[batch] chrome $((Get-Item 'C:\Program Files\Google\Chrome\Application\chrome.exe').VersionInfo.ProductVersion); $(Get-CimInstance Win32_OperatingSystem | ForEach-Object { $_.Caption + ' ' + $_.Version }); power plan: $((powercfg /getactivescheme) -replace '.*\((.*)\).*','$1'); AC: $((Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue).BatteryStatus -eq 2)"

function Invoke-Case([string]$label, [string]$script, [string[]]$runArgs) {
  if ($Only -and $label -notmatch $Only) { return }
  if ($Smoke) { if ($label -notmatch '#1$') { return }; if ($script -match '^tier(-after-\d+)?\.js$') { $script = 'smoke.js' }; $label = "smoke $label" }
  for ($try = 1; $try -le 3; $try++) {
    for ($wait = 0; $wait -lt 60; $wait++) {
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

# 1. Navigation (section 6.2, bullet "A page reached by a same-site navigation"), five runs each, interleaved:
#    (a) the control, probe inserted as a <script> element after the focused state held 3 s; (b) the same wait, then
#    location.replace() to the page that holds the probe inline; (c) the same with location.href; (d) Chrome started on
#    the probe's page.
for ($r = 1; $r -le 5; $r++) {
  Invoke-Case "nav a focused insert #$r" 'tier.js' @('--mode=focused')
  Invoke-Case "nav b focused replace #$r" 'tier.js' @('--mode=focused', '--load=replace')
  Invoke-Case "nav c focused href #$r" 'tier.js' @('--mode=focused', '--load=href')
  Invoke-Case "nav d visible #$r" 'tier.js' @('--mode=visible')
}
#    What (b) depends on, one change at a time, three runs each: the probe started from a 3 000 ms timer; V8's
#    --no-efficiency-mode; Chrome's --disable-renderer-backgrounding.
for ($r = 1; $r -le 3; $r++) {
  Invoke-Case "nav b timer-3000 #$r" 'tier-after-3000.js' @('--mode=focused', '--load=replace')
  Invoke-Case "nav b no-efficiency-mode #$r" 'tier.js' @('--mode=focused', '--load=replace', '--js-flags=--no-efficiency-mode')
  Invoke-Case "nav b nobg #$r" 'tier.js' @('--mode=focused', '--load=replace', '--flag=--disable-renderer-backgrounding')
}
# 2. A hidden tab shown again (bullet "A hidden tab shown again reaches TurboFan"), five runs: tier-long.js starts in a tab
#    behind another tab; the runner brings its tab to the front (Target.activateTarget) 6 000 ms after the script started.
for ($r = 1; $r -le 5; $r++) {
  Invoke-Case "shown-again #$r" 'tier-long.js' @('--mode=hidden-then-visible', '--show-after=6000', '--sample=2000')
}
# 3. Workers (bullet "Workers of a hidden page run Maglev code too"): a dedicated worker five runs each, a shared worker
#    three runs each, in the front tab (Chrome started on the probe's page) and in a tab behind another tab.
for ($r = 1; $r -le 5; $r++) {
  Invoke-Case "worker visible #$r" 'worker-probe.js' @('--mode=visible')
  Invoke-Case "worker hidden-tab #$r" 'worker-probe.js' @('--mode=hidden-tab')
}
for ($r = 1; $r -le 3; $r++) {
  Invoke-Case "shared-worker visible #$r" 'sw-probe.js' @('--mode=visible')
  Invoke-Case "shared-worker hidden-tab #$r" 'sw-probe.js' @('--mode=hidden-tab')
}
Write-Log "[batch] end $(Get-Date -Format o)"
& $node "$here\summarize.mjs" $jsonl --runs 2>&1 | Tee-Object -FilePath (Join-Path $out 'summary.txt')
