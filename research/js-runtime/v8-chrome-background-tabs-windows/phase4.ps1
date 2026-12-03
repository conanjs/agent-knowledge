# phase4.ps1: the Chrome cases of agent-knowledge tracker item T-189 (follow-up of T-153), on Windows:
#   A. why Maglev code ran about twice as slow while its tab was hidden as after the tab was shown (the T-153 runs of
#      tier-long.js): the same batches of 100 000 calls in Maglev code, one thing changed at a time between the hidden
#      tab (batches 1 s apart through timer throttling, renderer in the idle priority class with EcoQoS on, V8's
#      efficiency mode on) and a visible tab (batches 0.25 s or 1 s apart, normal class, EcoQoS unset);
#   B. the macOS checks of the navigation case not yet run on Windows: the probe from a 0 and a 10 000 ms timer after
#      location.replace(), a navigation to another origin and to another site, the 20-second variant after the
#      navigation, and dedicated and shared workers created by a page reached by location.replace().
# Three runs per case, the cases of each part interleaved. Run it alone on the machine:
#   pwsh -NoProfile -File <runner folder>\phase4.ps1 [-Gate 20] [-GateChrome 15] [-Quiet 15] [-Only <regex>] [-Smoke]
#        [-ProfileRoot <folder outside the repository>]
# Before each run the runner reads Get-Counter (whole machine, two 1 s samples) and waits until the mean is below -Gate %
# and the chrome.exe processes use below -GateChrome % of the machine (0 turns that part off), up to 10 minutes; then
# T-153's own check (-Quiet: whole-machine CPU use over 1 s from os.cpus(), up to 180 s). Every reading is in the record.
# Output, retries and the screen rule as in phase3.ps1: results\<stamp>\runs.jsonl, run.log, summary.txt; a run marked
# INVALID is repeated, at most twice; a run refused for a locked screen or a display that is off waits, up to 30 minutes;
# a run refused because the gate did not open (exit 4) is tried again, at most twice, then the batch stops.
#   -Smoke: each selected case once, into smoke\batch-<stamp>, with one Get-Counter reading per run and no waiting. Cases
#   that run tier.js run probes\smoke.js instead (no timing); the other probes run themselves, because smoke.js cannot
#   test their plumbing (the batch spacing, V8's forced efficiency mode, the timers, the second server, the workers);
#   their smoke output is not a result.
param([int]$Gate = 20, [int]$GateChrome = 15, [int]$Quiet = 15, [string]$Only = '', [switch]$Smoke, [string]$ProfileRoot = '')
$ErrorActionPreference = 'Continue'
$node = "$env:LOCALAPPDATA\Programs\node-lab\24.22.1\node.exe"
$here = $PSScriptRoot
$out = Join-Path $here ($(if ($Smoke) { 'smoke\batch-' } else { 'results\' }) + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force $out | Out-Null
$jsonl = Join-Path $out 'runs.jsonl'; $logf = Join-Path $out 'run.log'
function Write-Log([string]$s) { $s | Tee-Object -FilePath $logf -Append }

$ka = Start-Process pwsh -ArgumentList '-NoProfile', '-NonInteractive', '-File', "$here\win32.ps1", 'keepawake', '-ParentPid', $PID -WindowStyle Hidden -PassThru
Write-Log "[batch] start $(Get-Date -Format o); keep-awake pid $($ka.Id); gate $(if ($Smoke) { 'read only' } else { "Get-Counter below $Gate %, chrome.exe below $GateChrome %, then os.cpus() below $Quiet %" }); profiles: $(if ($ProfileRoot) { $ProfileRoot } else { "$here\profiles" }); other chrome.exe processes: $(@(Get-Process chrome -ErrorAction SilentlyContinue).Count)"
Write-Log "[batch] chrome $((Get-Item 'C:\Program Files\Google\Chrome\Application\chrome.exe').VersionInfo.ProductVersion); $(Get-CimInstance Win32_OperatingSystem | ForEach-Object { $_.Caption + ' ' + $_.Version }); power plan: $((powercfg /getactivescheme) -replace '.*\((.*)\).*','$1'); AC: $((Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue).BatteryStatus -eq 2)"

function Invoke-Case([string]$label, [string]$script, [string[]]$runArgs) {
  if ($Only -and $label -notmatch $Only) { return }
  if ($Smoke) { if ($label -notmatch '#1$') { return }; if ($script -eq 'tier.js') { $script = 'smoke.js' }; $label = "smoke $label" }
  [string[]]$q = if ($Smoke) { @('--gate=0') } else { @("--gate=$Gate", "--gate-chrome=$GateChrome", "--wait-quiet=$Quiet") }
  if ($ProfileRoot) { $q += "--profile-root=$ProfileRoot" }
  $refused = 0
  for ($try = 1; $try -le 3; $try++) {
    for ($wait = 0; $wait -lt 60; $wait++) {
      & $node "$here\browser-run.mjs" @runArgs "--label=$label" "--out=$jsonl" @q "$here\probes\$script" 2>&1 | ForEach-Object { Write-Log "$_" }
      $code = $LASTEXITCODE
      if ($code -eq 4 -and $refused -lt 2) { $refused++; Write-Log "[batch] $label refused: the machine was not quiet for 10 minutes; trying again ($refused/2)"; continue }
      if ($code -ne 3) { break }
      Write-Log "[batch] screen locked or display off; waiting 30 s ($($wait + 1)/60)"; Start-Sleep -Seconds 30
    }
    if ($code -eq 3) { Write-Log "[batch] STOP: the screen stayed locked for 30 minutes"; exit 3 }
    if ($code -eq 4) { Write-Log "[batch] STOP: the machine stayed busy (gate refused 3 times)"; exit 4 }
    if ($code -eq 0) { return }
    Write-Log "[batch] $label exit $code (try $try of 3)"
  }
}

# A. Maglev code, hidden and visible (tier-long.js: batches of 100 000 calls of hot() for about 16 s on a 250 ms timer;
#    tier-long-paced.js: the same, but 1 s start to start while visible). Every run samples the renderer every 2 s.
#    "eff": --js-flags=--efficiency-mode forces V8's efficiency mode on, which keeps the code in Maglev in a visible tab.
for ($r = 1; $r -le 3; $r++) {
  # (a) the hidden tab of T-153: timer throttling spaces the batches 1 s apart; idle class, EcoQoS on; efficiency mode on
  Invoke-Case "t189 hidden #$r" 'tier-long.js' @('--mode=hidden-tab', '--sample=2000')
  #     the same with efficiency mode forced by the flag, the bridge to the cases below that need the flag
  Invoke-Case "t189 hidden eff #$r" 'tier-long.js' @('--mode=hidden-tab', '--sample=2000', '--js-flags=--efficiency-mode')
  # (b) a visible focused tab, Maglev code through the flag, batches 1 s apart start to start
  Invoke-Case "t189 visible eff paced #$r" 'tier-long-paced.js' @('--mode=focused', '--sample=2000', '--js-flags=--efficiency-mode')
  #     the same with tier-long.js's 250 ms timer, the spacing of T-153's visible batches
  Invoke-Case "t189 visible eff 250ms #$r" 'tier-long.js' @('--mode=focused', '--sample=2000', '--js-flags=--efficiency-mode')
  # (c) hidden, the renderer kept in the normal class with EcoQoS unset (--disable-renderer-backgrounding; the renderer is
  #     then never told it is hidden, so the flag forces efficiency mode); the page's timers are still throttled
  Invoke-Case "t189 hidden nobg eff #$r" 'tier-long.js' @('--mode=hidden-tab', '--sample=2000', '--flag=--disable-renderer-backgrounding', '--js-flags=--efficiency-mode')
  #     hidden, idle class but EcoQoS never set (base/process/process_win.cc: SetPriority sets EcoQoS only while the
  #     feature UseEcoQoSForBackgroundProcess is enabled)
  Invoke-Case "t189 hidden no-ecoqos #$r" 'tier-long.js' @('--mode=hidden-tab', '--sample=2000', '--flag=--disable-features=UseEcoQoSForBackgroundProcess')
  #     hidden, idle class and EcoQoS, but batches 0.25 s apart (no timer throttling)
  Invoke-Case "t189 hidden no-timer-throttling #$r" 'tier-long.js' @('--mode=hidden-tab', '--sample=2000', '--flag=--disable-background-timer-throttling')
  #     control: hidden as (a) but TurboFan code (--no-efficiency-mode), which ran at front-tab speed on 2026-12-02
  Invoke-Case "t189 hidden no-eff #$r" 'tier-long.js' @('--mode=hidden-tab', '--sample=2000', '--js-flags=--no-efficiency-mode')
  #     T-153's shown-again case on the same day (no flags: spacing, renderer and V8 mode change together at the showing)
  Invoke-Case "t189 shown-again #$r" 'tier-long.js' @('--mode=hidden-then-visible', '--show-after=6000', '--sample=2000')
  #     in one run, the same Maglev code hidden and then visible, batches 1 s apart in both and V8's efficiency mode forced
  #     on in both, so only the renderer (idle class and EcoQoS, then normal) and the page's visibility change. Without the
  #     flag the paced visible batches reached TurboFan code 1 s after the showing in the smoke batch of 2026-12-03 (one
  #     visible Maglev batch), so the unflagged paced variant was dropped.
  Invoke-Case "t189 shown-again paced eff #$r" 'tier-long-paced.js' @('--mode=hidden-then-visible', '--show-after=6000', '--sample=2000', '--js-flags=--efficiency-mode')
}
# B. The navigation case's macOS checks (deep dive section 6.2, bullet "A page reached by a same-site navigation"), in the
#    focused front tab, with (a) and (b) of phase3.ps1 again as same-batch controls.
for ($r = 1; $r -le 3; $r++) {
  Invoke-Case "nav a focused insert #$r" 'tier.js' @('--mode=focused')
  Invoke-Case "nav b focused replace #$r" 'tier.js' @('--mode=focused', '--load=replace')
  Invoke-Case "nav b timer-0 #$r" 'tier-after-0.js' @('--mode=focused', '--load=replace')
  Invoke-Case "nav b timer-10000 #$r" 'tier-after-10000.js' @('--mode=focused', '--load=replace')
  Invoke-Case "nav b cross-origin #$r" 'tier.js' @('--mode=focused', '--load=replace', '--nav-to=origin')
  Invoke-Case "nav b cross-site #$r" 'tier.js' @('--mode=focused', '--load=replace', '--nav-to=site')
  Invoke-Case "nav b probe20 #$r" 'probe20.js' @('--mode=focused', '--load=replace')
  # workers created by the first script of a page reached by location.replace(): in a tab behind another tab (the macOS
  # method), and in the focused front tab (does the navigation effect reach the worker's own isolate?)
  Invoke-Case "worker hidden-tab replace #$r" 'worker-probe.js' @('--mode=hidden-tab', '--load=replace')
  Invoke-Case "shared-worker hidden-tab replace #$r" 'sw-probe.js' @('--mode=hidden-tab', '--load=replace')
  Invoke-Case "worker focused replace #$r" 'worker-probe.js' @('--mode=focused', '--load=replace')
  Invoke-Case "shared-worker focused replace #$r" 'sw-probe.js' @('--mode=focused', '--load=replace')
}
Write-Log "[batch] end $(Get-Date -Format o)"
& $node "$here\summarize.mjs" $jsonl --runs 2>&1 | Tee-Object -FilePath (Join-Path $out 'summary.txt')
