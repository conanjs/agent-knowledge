# pass-t168b.ps1: the rest of tracker T-168 on Windows 11 x64 (prepared 2026-12-03): what windows/pass.ps1 did not run.
# Run from anywhere:  pwsh -NoProfile -File research/javascript/event-loop-blocking/windows/pass-t168b.ps1 -Part <part>[,<part>…]
# Case names are the macOS names with the win- prefix, so that deep dive B's names map one to one (macOS script in brackets):
#   setup            not timing: checks certs/, builds download-server/data/ (payloads with prepare.mjs, node-bin/ from the local
#                    node:24.22.1-bookworm-slim image) when missing, records browser versions
#   w-browser        windowed browser area [browser/pass.sh # WINDOWED]: Chrome and Edge --mode=focused (calib x3, support x1,
#                    worker x3), Firefox --mode=visible (calib x3), input-run.mjs --visible in Chrome, Edge, Firefox (x3)
#   w-dl             windowed page downloads [download-browser/pass.sh # WINDOWED, MODE=focused case.sh]: the 11 macOS Chrome
#                    cases in Chrome and Edge (--mode=focused) and Firefox (--mode=visible), x3
#   extra-chromium   headless Chrome and Edge [download-browser/pass-extra.sh]: browser-saved downloads (<a download> 256M, 1G,
#                    and 256M with the page blocked) and HTTPS against HTTP (arrayBuffer, reader-discard), x3, trace-run.mjs
#                    --no-trace; HTTPS trusts only certs/cert.pem (--ignore-certificate-errors-spki-list=<its SPKI hash>)
#   extra-firefox    the same in headless Firefox [download-browser/pass-extra-firefox.sh], ff-run.mjs; HTTPS trusted only
#                    through the throwaway profile's cert_override.txt
#   dl-extra         headless gzip, 50 MB/s and 1 GiB page downloads [download-browser/pass.sh: the r50000000, gzip, gzip+rscd
#                    and 1G lines], Chrome and Firefox as on macOS, x3
#   traces           Chrome and Edge traces [download-browser/pass.sh and pass-extra.sh: every trace-run.mjs line without
#                    --no-trace; browser/pass.sh input-chrome-trace-1], x1, raw traces saved to the scratch folder
#   server-native    download-server cases natively [download-server/pass.sh: the 1 GiB, HTTPS, 50 MB/s (rate=50m) and gzip
#                    (fetch-gz-reader) cases, deno-ei1 = DENO_TOKIO_EVENT_INTERVAL=1], x3
#   server-container the same cases in Docker Desktop (WSL2) containers, as macOS ran them (dl.sh), x3
#   server-gctrace   the GC-log cases [download-server/pass.sh GCCASES: BUN_JSC_logGC=1, deno --v8-flags=--trace-gc], natively
#                    and in containers, x1 (counts of collections, not timings)
#   webkit-trace     profiles for windows/RESULTS.md §9.5 (Playwright WebKit build 2311), x1 each: (a) the §9 visible window
#                    (browser-run.mjs) with windows/tools/thread-sampler.ps1 (CPU per process and thread); (b) Playwright-driven
#                    headed WebKit with Web Inspector instruments (windows/tools/wk-trace-run.mjs: CPUProfiler, Timeline,
#                    ScriptProfiler) plus the sampler; (c) the same headless for HTTPS against HTTP and rAF
#   cleanup          removes this pass's leftover containers, temporary folders and downloaded files
#   smoke            one short run of each new mode (64M bodies), gate skipped, outputs in windows/smoke/ (not measurements)
#   smoke-env        the Deno runs again after the quiet.ps1 environment fix (smoke, outputs *-rerun in windows/smoke/)
#   smoke-sampler    one WebKit run again after the thread-sampler.ps1 summary fix (smoke, *-rerun in windows/smoke/)
# Every run goes through Invoke-Quiet (tools/quiet.ps1: CPU gate below 20 %, 2-second Get-Counter average, logged before and
# after; exit 4 = INVALID is repeated up to 3 attempts). Windowed runs first wait for tools/screen.ps1 to report the session
# unlocked and the display on (every 20 s, up to 30 minutes) and record it before and after in <case>.screen. After every
# browser run, browser processes whose command line names a throwaway profile (brun-*, r1203-t168b-*, r1203-t106-input-*) are
# ended and counted in <case>.left. Outputs: windows/<area>/out/<case>.{out,err,rc,load[,screen,left,threads.jsonl]}.
# -Rounds N: runs 1..N of every case that repeats (default 3; V's shortened plan of 2026-12-04 runs -Rounds 1).
# Docker runs use --pull never: the three images are already local, so a missing tag fails instead of downloading.
# Environment for WebKit and the defaults below: -WkBrowsers (PLAYWRIGHT_BROWSERS_PATH, the folder that holds webkit-2311),
# -PwCore (PLAYWRIGHT_CORE, the playwright-core 1.61.1 package folder), -Scratch (lab scratch folder outside the repository:
# browser-saved downloads, raw traces and inspector data).
param(
  [Parameter(Mandatory)][string[]]$Part,
  [string]$Scratch = 'D:\Company\labs-windows\round-1203\w6-t168',
  [string]$WkBrowsers = 'D:\Company\labs-windows\round-1203\w5-webkit\ms-playwright',
  [string]$PwCore = 'D:\Company\labs-windows\round-1203\w5-webkit\node_modules\playwright-core',
  [int]$Rounds = 3
)
$Part = $Part -split ','   # pwsh -File passes "a,b" as one string
$ErrorActionPreference = 'Continue'
$W = $PSScriptRoot
$LAB = (Resolve-Path (Join-Path $W '..')).Path
. (Join-Path $W 'tools\quiet.ps1')
$script:PassLog = Join-Path $W 'pass-t168b.log'
Set-Location $LAB
if (-not $env:PLAYWRIGHT_BROWSERS_PATH) { $env:PLAYWRIGHT_BROWSERS_PATH = $WkBrowsers }
if (-not $env:PLAYWRIGHT_CORE) { $env:PLAYWRIGHT_CORE = $PwCore }

$H24 = "$env:LOCALAPPDATA\Programs\node-lab\24.22.1\node.exe"
$BUN = "$env:USERPROFILE\scoop\apps\bun\1.4.5\bun.exe"          # the real binary, not the Scoop shim
$DENO = "$env:LOCALAPPDATA\Programs\deno-lab\2.9.8\deno.exe"
$DENV = @{ DENO_NO_UPDATE_CHECK = '1'; DENO_DIR = "$env:TEMP\r1203-t106-deno-dir" }
$FL = '--disable-renderer-backgrounding --disable-background-timer-throttling --disable-backgrounding-occluded-windows'
$RUN = Join-Path $W 'tools\browser-run.mjs'
$IN = Join-Path $W 'tools\input-run.mjs'
$TR = Join-Path $W 'tools\trace-run.mjs'
$FF = Join-Path $W 'tools\ff-run.mjs'
$WKT = Join-Path $W 'tools\wk-trace-run.mjs'
$SAMPLER = Join-Path $W 'tools\thread-sampler.ps1'
$SCREEN = Join-Path $W 'tools\screen.ps1'
$WKDIR = Join-Path $env:PLAYWRIGHT_BROWSERS_PATH 'webkit-2311'
$IMG_NODE = 'node:24.22.1-bookworm-slim'; $IMG_BUN = 'oven/bun:1.4.5'; $IMG_DENO = 'denoland/deno:alpine-2.9.8'
$NB = Join-Path $LAB 'download-server\data\node-bin'
$CERT = Join-Path $LAB 'certs\cert.pem'
$DL = Join-Path $Scratch 'dl-tmp'          # browser-saved downloads (emptied by the runners after each run)
$TRACES = Join-Path $Scratch 'traces'   # raw Chrome traces and WebKit inspector data (packed later)
$script:Smoke = $false

# Smoke mode: the CPU gate is skipped (one sample is still logged), so that a smoke run does not wait for a quiet machine.
function Use-SmokeGate {
  $script:Smoke = $true
  function script:Wait-Idle { $v = Get-Cpu2s; [pscustomobject]@{ Ok = $true; Try = 'smoke (gate skipped)'; Waited = 0; Samples = @($v); Last = $v } }
}

# Waits until the session is unlocked and the display on (a check every 20 s, up to 30 minutes); returns the state line, or
# $null when the screen never became ready (as windows/pass.ps1)
function Wait-Screen {
  $t0 = Get-Date
  while ($true) {
    $s = (pwsh -NoProfile -File $SCREEN) -join ' '
    $ok = try { [bool]($s | ConvertFrom-Json).ok } catch { $false }
    if ($ok) { return $s }
    if (((Get-Date) - $t0).TotalMinutes -ge 30) { Write-PassLog "screen not ready for 30 minutes, stopping: $s"; return $null }
    Write-PassLog "waiting for the screen: $s"; Start-Sleep -Seconds 20
  }
}
# Browser processes of this lab still alive after a run (their command line names a throwaway profile folder): ended, counted
function Stop-LabBrowsers {
  $ps = @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe' OR Name='firefox.exe'" |
    Where-Object { $_.CommandLine -match 'brun-|r1203-t168b-|r1203-t106-input-' })
  $ps | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  $wk = @(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith("$WKDIR\", [StringComparison]::OrdinalIgnoreCase) })
  $wk | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  return "lab browser processes alive after the run: $($ps.Count) chromium/firefox, $($wk.Count) webkit (ended)"
}
# One browser run: [screen check] -> Invoke-Quiet (node.exe <args>) -> leftovers -> [screen check]; <base>.screen, <base>.left.
# Returns $false when a windowed run found no unlocked screen for 30 minutes (the part then stops).
function Invoke-Browser([string]$Base, [hashtable]$Envs, [string[]]$ArgList, [switch]$Windowed, [switch]$Sampled) {
  $s0 = if ($Windowed) { Wait-Screen } else { 'not checked (headless)' }
  if (-not $s0) { return $false }
  $stop = "$Base.sampler-stop"; $sp = $null
  if ($Sampled) {
    Remove-Item -Force $stop, "$Base.threads.jsonl" -ErrorAction SilentlyContinue
    $sp = Start-Process -FilePath pwsh -WindowStyle Hidden -PassThru -ArgumentList @('-NoProfile', '-File', $SAMPLER, '-ExeDir', $WKDIR, '-Out', "$Base.threads.jsonl", '-StopFile', $stop, '-IntervalMs', '100', '-MaxSeconds', '240')
    for ($i = 0; $i -lt 100 -and -not ((Test-Path "$Base.threads.jsonl") -and (Get-Content "$Base.threads.jsonl" -TotalCount 1)); $i++) { Start-Sleep -Milliseconds 100 }
  }
  Invoke-Quiet $Base $Envs $H24 $ArgList
  if ($Sampled) { New-Item -ItemType File -Force $stop | Out-Null; if (-not $sp.WaitForExit(30000)) { $sp.Kill() }; Remove-Item -Force $stop -ErrorAction SilentlyContinue }
  $left = Stop-LabBrowsers
  Set-Content -Path "$Base.left" -Value $left
  if ($Windowed) {
    $s1 = (pwsh -NoProfile -File $SCREEN) -join ' '
    Set-Content -Path "$Base.screen" -Value @("before: $s0", "after:  $s1")
  }
  return $true
}
function Write-Conditions([string]$What) {
  $p1 = Get-Process | Select-Object Id, Name, CPU; Start-Sleep -Seconds 3; $p2 = Get-Process | Select-Object Id, Name, CPU
  $top = $p2 | ForEach-Object { $o = $p1 | Where-Object Id -EQ $_.Id; if ($o -and $null -ne $_.CPU -and $null -ne $o.CPU) { [pscustomobject]@{ N = $_.Name; P = [math]::Round(($_.CPU - $o.CPU) / 3 / [Environment]::ProcessorCount * 100, 1) } } } |
    Sort-Object P -Descending | Select-Object -First 6 | ForEach-Object { "$($_.N) $($_.P)%" }
  Add-Content -Path (Join-Path $W 'pass-t168b-conditions.txt') -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $What; cpu $(Get-Cpu2s) %; top processes (share of all $([Environment]::ProcessorCount) logical CPUs over 3 s): $($top -join ', '); screen $((pwsh -NoProfile -File $SCREEN) -join ' ')"
}

# ---- the commands, shared by the real parts and the smoke part ----
# a page download through browser-run.mjs: the same as download-browser/case.sh <browser> <variant> <size> [rate] [extra], MODE=<mode>
function Get-DlbArgs([string]$b, [string]$mode, [string]$v, [string]$s, [int64]$rate = 0, [string]$x = '') {
  $case = '{"variant":"' + $v + '","size":"' + $s + '","rate":' + $rate + ',"extra":"' + $x + '"}'
  $a = @($RUN, "--browser=$b", "--mode=$mode", '--module', '--routes=download-browser\routes.mjs', '--wait=60000')
  if ($x -match 'coi') { $a += '--coi' }
  if ($b -in 'chrome', 'edge') { $f = $FL; if ($x -match 'rscd') { $f += ' --enable-features=RendererSideContentDecoding' }; $a += "--browser-flags=$f" }
  return @{ Env = @{ DLB_CASE = $case }; Args = ($a + @('download-browser\page.js')) }
}
function Get-Case([string]$v, [string]$s, [string]$x = '') { @{ DLB_CASE = '{"variant":"' + $v + '","size":"' + $s + '","rate":0,"extra":"' + $x + '"}' } }
# one download-server case natively: runtime node | bun | deno | bun-gctrace | deno-gctrace | deno-ei<N>, as download-server/dl.sh
function Invoke-ServerNative([string]$Base, [string]$rt, [string[]]$cargs) {
  $envs = @{ NODE_EXTRA_CA_CERTS = $CERT }
  switch -Regex ($rt) {
    '^node$' { $client = @($H24) }
    '^bun' { $client = @($BUN); if ($rt -eq 'bun-gctrace') { $envs.BUN_JSC_logGC = '1' } }
    '^deno' { $client = @($DENO, 'run', '-A', '--cert', $CERT) + $(if ($rt -eq 'deno-gctrace') { @('--v8-flags=--trace-gc') } else { @() }); $envs += $DENV
      if ($rt -match '^deno-ei(\d+)$') { $envs.DENO_TOKIO_EVENT_INTERVAL = $Matches[1] } }
  }
  Invoke-Quiet $Base $envs $H24 (@('windows\tools\run-case.mjs') + $client + @('windows\download-server\client.mjs') + $cargs)
}
# the same case in a container (network none, loopback only), as download-server/dl.sh with the Windows client copy
function Invoke-ServerContainer([string]$Base, [string]$rt, [string[]]$cargs, [string]$cn) {
  $d = @('run', '--rm', '--pull', 'never', '--name', "r1203-t168b-$cn", '--network', 'none', '-v', "${LAB}:/lab", '-w', '/lab')
  switch -Regex ($rt) {
    '^node$' { $dargs = $d + @('-e', 'NODE_EXTRA_CA_CERTS=/lab/certs/cert.pem', $IMG_NODE, 'sh', '/lab/download-server/run-case.sh', 'node') }
    '^bun' { $dargs = $d + @('-v', "${NB}:/nb", '-e', 'NODE=/nb/node', '-e', 'NODE_EXTRA_CA_CERTS=/lab/certs/cert.pem') + $(if ($rt -eq 'bun-gctrace') { @('-e', 'BUN_JSC_logGC=1') } else { @() }) + @($IMG_BUN, 'sh', '/lab/download-server/run-case.sh', 'bun') }
    '^deno' { $dargs = $d + @('-v', "${NB}:/nb", '-e', 'DENO_NO_UPDATE_CHECK=1') + $(if ($rt -match '^deno-ei(\d+)$') { @('-e', "DENO_TOKIO_EVENT_INTERVAL=$($Matches[1])") } else { @() }) +
        @('-e', 'NODE=env LD_LIBRARY_PATH=/nb/lib:/usr/local/lib/glibc /nb/node', '--entrypoint', 'sh', $IMG_DENO, '/lab/download-server/run-case.sh', 'deno', 'run', '-A', '--cert', '/lab/certs/cert.pem') + $(if ($rt -eq 'deno-gctrace') { @('--v8-flags=--trace-gc') } else { @() }) }
  }
  Invoke-Quiet $Base @{} docker ($dargs + @('/lab/windows/download-server/client.mjs') + $cargs)
}
# download-server cases of download-server/pass.sh in scope here: name | runtime | client arguments
$SERVER_CASES = @(
  'node-http-discard-1g|node|variant=http-discard size=1g', 'node-http-file-1g|node|variant=http-file size=1g',
  'node-http-sha256-1g|node|variant=http-sha256 size=1g', 'node-fetch-reader-1g|node|variant=fetch-reader size=1g',
  'node-https-http-discard-1g|node|variant=http-discard scheme=https size=1g', 'node-https-fetch-ab-256m|node|variant=fetch-ab scheme=https size=256m',
  'node-fetch-gz-reader|node|variant=fetch-gz-reader', 'node-rate-fetch-reader-256m|node|variant=fetch-reader size=256m rate=50m',
  'node-rate-fetch-ab-256m|node|variant=fetch-ab size=256m rate=50m', 'node-rate-fetch-json|node|variant=fetch-json rate=50m',
  'bun-fetch-reader-1g|bun|variant=fetch-reader size=1g', 'bun-http-discard-1g|bun|variant=http-discard size=1g',
  'bun-https-fetch-ab-256m|bun|variant=fetch-ab scheme=https size=256m', 'bun-https-http-discard-1g|bun|variant=http-discard scheme=https size=1g',
  'bun-fetch-gz-reader|bun|variant=fetch-gz-reader', 'bun-rate-fetch-reader-256m|bun|variant=fetch-reader size=256m rate=50m',
  'bun-rate-fetch-ab-256m|bun|variant=fetch-ab size=256m rate=50m',
  'deno-fetch-reader-1g|deno|variant=fetch-reader size=1g', 'deno-http-discard-1g|deno|variant=http-discard size=1g',
  'deno-https-fetch-ab-256m|deno|variant=fetch-ab scheme=https size=256m', 'deno-https-http-discard-1g|deno|variant=http-discard scheme=https size=1g',
  'deno-fetch-gz-reader|deno|variant=fetch-gz-reader', 'deno-rate-fetch-reader-256m|deno|variant=fetch-reader size=256m rate=50m',
  'deno-rate-fetch-ab-256m|deno|variant=fetch-ab size=256m rate=50m',
  'deno-ei1-http-discard-1g|deno-ei1|variant=http-discard size=1g', 'deno-ei1-https-http-discard-1g|deno-ei1|variant=http-discard scheme=https size=1g')
$GC_CASES = @(
  'bun-gctrace-fetch-ab-256m|bun-gctrace|variant=fetch-ab size=256m', 'bun-gctrace-fetch-json|bun-gctrace|variant=fetch-json',
  'bun-gctrace-fetch-reader-1g|bun-gctrace|variant=fetch-reader size=1g', 'deno-gctrace-fetch-ab-256m|deno-gctrace|variant=fetch-ab size=256m',
  'deno-gctrace-fetch-json|deno-gctrace|variant=fetch-json', 'deno-gctrace-fetch-reader-1g|deno-gctrace|variant=fetch-reader size=1g')
# the 11 windowed page-download cases of download-browser/pass.sh (# WINDOWED, Chrome): variant, size
$W_DL = @(@('calib', '0'), @('arrayBuffer', '256M'), @('blob', '256M'), @('text', '256M'), @('json', '64M'), @('reader-discard', '256M'),
  @('arrayBuffer-blocked-after-call', '256M'), @('worker-arrayBuffer-transfer', '256M'), @('worker-arrayBuffer-clone', '256M'),
  @('worker-json-clone', '64M'), @('worker-main-blocked', '256M'))
# the trace-run.mjs lines of download-browser/pass.sh and pass-extra.sh: name | browser | variant | size | extra | runner flags
$TRACE_CASES = @(
  'trace-chrome-idle-0|chrome|idle|0||', 'trace-chrome-arrayBuffer-256M|chrome|arrayBuffer|256M||', 'trace-chrome-blob-256M|chrome|blob|256M||',
  'trace-chrome-blob-late-256M|chrome|blob-late|256M||', 'trace-chrome-reader-discard-256M|chrome|reader-discard|256M||',
  'trace-chrome-text-256M|chrome|text|256M||', 'trace-chrome-xhr-arraybuffer-256M|chrome|xhr-arraybuffer|256M||',
  'trace-chrome-worker-arrayBuffer-transfer-256M|chrome|worker-arrayBuffer-transfer|256M||',
  'trace-chrome-worker-arrayBuffer-clone-256M|chrome|worker-arrayBuffer-clone|256M||', 'trace-chrome-json-64M|chrome|json|64M||',
  'trace-chrome-worker-json-clone-64M|chrome|worker-json-clone|64M||', 'trace-chrome-arrayBuffer-256M-nostore|chrome|arrayBuffer|256M|nostore|',
  'trace-chrome-blob-late-256M-nostore|chrome|blob-late|256M|nostore|', 'trace-chrome-reader-discard-256M-nostore|chrome|reader-discard|256M|nostore|',
  'trace-chrome-arrayBuffer-256M-gzip|chrome|arrayBuffer|256M|gzip|',
  'trace-chrome-arrayBuffer-256M-gzip+rscd|chrome|arrayBuffer|256M|gzip,rscd|--browser-flags=--enable-features=RendererSideContentDecoding',
  'trace-edge-arrayBuffer-256M|edge|arrayBuffer|256M||',
  'trace-chrome-download-attr-256M|chrome|download-attr|256M||dl', 'trace-chrome-download-attr-blocked-256M|chrome|download-attr-blocked|256M||dl',
  'trace-chrome-https-arrayBuffer-256M|chrome|arrayBuffer|256M||--https', 'trace-chrome-https-reader-discard-256M|chrome|reader-discard|256M||--https',
  'trace-edge-download-attr-256M|edge|download-attr|256M||dl', 'trace-edge-download-attr-blocked-256M|edge|download-attr-blocked|256M||dl',
  'trace-edge-https-arrayBuffer-256M|edge|arrayBuffer|256M||--https', 'trace-edge-https-reader-discard-256M|edge|reader-discard|256M||--https',
  'trace-edge-reader-discard-256M|edge|reader-discard|256M||')

foreach ($p in $Part) {
  Write-PassLog "START $p"
  if ($p -ne 'setup') { Write-Conditions "START $p" }
  switch ($p) {

    'setup' {
      # not timing: prerequisites (git-ignored certs/ and download-server/data/), browser versions
      New-Item -ItemType Directory -Force $Scratch, $DL, $TRACES | Out-Null
      if (-not (Test-Path $CERT)) { Write-PassLog 'certs/cert.pem missing: in Git Bash run  MSYS_NO_PATHCONV=1 sh tools/make-cert.sh  (README.md, RESULTS.md §9.1)' }
      $data = Join-Path $LAB 'download-server\data'
      if (-not ((Test-Path "$data\payload.json") -and (Test-Path "$data\payload.json.gz"))) {
        docker run --rm --pull never --network none -v "${LAB}:/lab" -w /lab $IMG_NODE node download-server/prepare.mjs 2>&1 | ForEach-Object { Write-PassLog "prepare: $_" }
      }
      if (-not ((Test-Path "$NB\node") -and (Test-Path "$NB\lib\libstdc++.so.6"))) {
        New-Item -ItemType Directory -Force "$NB\lib" | Out-Null
        $cid = docker create --pull never $IMG_NODE
        docker cp "${cid}:/usr/local/bin/node" "$NB\node"
        docker rm $cid | Out-Null
        # libstdc++ as a plain file (docker cp -L failed on Docker Desktop in the first Windows round): cp -L inside the image
        docker run --rm --pull never --network none -v "${NB}:/nb" $IMG_NODE sh -c 'cp -L /usr/lib/x86_64-linux-gnu/libstdc++.so.6 /nb/lib/'
      }
      Write-PassLog ("data: " + ((Get-ChildItem $data -Recurse -File | ForEach-Object { "$($_.FullName.Substring($data.Length + 1))=$($_.Length)" }) -join ', '))
      foreach ($b in 'C:\Program Files\Google\Chrome\Application\chrome.exe', 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', 'C:\Program Files\Mozilla Firefox\firefox.exe') {
        Write-PassLog "version: $b $((Get-Item $b).VersionInfo.ProductVersion)"
      }
      Write-PassLog "webkit: $WKDIR\Playwright.exe exists=$(Test-Path "$WKDIR\Playwright.exe"); playwright-core: $env:PLAYWRIGHT_CORE"
    }

    'w-browser' {
      $O = Join-Path $W 'browser\out'
      foreach ($b in 'chrome', 'edge') {
        if (-not (Invoke-Browser "$O\win-w-support-$b-focused-1" @{} @($RUN, "--browser=$b", '--mode=focused', "--browser-flags=$FL", '--module', 'browser\support.js') -Windowed)) { break }
      }
      :rounds foreach ($n in 1..$Rounds) {
        $runs = @(
          @("win-w-calib-chrome-focused-$n", @($RUN, '--browser=chrome', '--mode=focused', "--browser-flags=$FL", '--module', 'browser\calib.js')),
          @("win-w-calib-edge-focused-$n", @($RUN, '--browser=edge', '--mode=focused', "--browser-flags=$FL", '--module', 'browser\calib.js')),
          @("win-w-calib-firefox-visible-$n", @($RUN, '--browser=firefox', '--mode=visible', '--module', 'browser\calib.js')),
          @("win-w-worker-chrome-focused-$n", @($RUN, '--browser=chrome', '--mode=focused', "--browser-flags=$FL", '--module', 'browser\worker-main.js')),
          @("win-w-worker-edge-focused-$n", @($RUN, '--browser=edge', '--mode=focused', "--browser-flags=$FL", '--module', 'browser\worker-main.js')),
          @("win-w-input-chrome-visible-$n", @($IN, '--browser=chrome', '--visible', "--browser-flags=$FL", '--sizes=0,20,50,100,250', '--reps=2')),
          @("win-w-input-edge-visible-$n", @($IN, '--browser=edge', '--visible', "--browser-flags=$FL", '--sizes=0,20,50,100,250', '--reps=2')),
          @("win-w-input-firefox-visible-$n", @($IN, '--browser=firefox', '--visible', '--sizes=0,20,50,100,250', '--reps=2')))
        foreach ($r in $runs) { if (-not (Invoke-Browser "$O\$($r[0])" @{} $r[1] -Windowed)) { break rounds } }
      }
    }

    'w-dl' {
      $O = Join-Path $W 'download-browser\out'
      :rounds foreach ($n in 1..$Rounds) {
        foreach ($bm in @(@('chrome', 'focused'), @('edge', 'focused'), @('firefox', 'visible'))) {
          foreach ($c in $W_DL) {
            $a = Get-DlbArgs $bm[0] $bm[1] $c[0] $c[1]
            if (-not (Invoke-Browser "$O\win-$($bm[0])-$($bm[1])-$($c[0])-$($c[1])-$n" $a.Env $a.Args -Windowed)) { break rounds }
          }
        }
      }
    }

    'extra-chromium' {
      $O = Join-Path $W 'download-browser\out'
      foreach ($b in 'chrome', 'edge') {
        foreach ($n in 1..$Rounds) {
          foreach ($c in @(@('download-attr', '256M'), @('download-attr-blocked', '256M'), @('download-attr', '1G'))) {
            [void](Invoke-Browser "$O\win-dl-$b-$($c[0])-$($c[1])-$n" (Get-Case $c[0] $c[1]) @($TR, "--browser=$b", '--no-trace', "--download-dir=$DL"))
          }
        }
        foreach ($n in 1..$Rounds) {
          foreach ($v in 'arrayBuffer', 'reader-discard') {
            [void](Invoke-Browser "$O\win-tls-$b-https-$v-256M-$n" (Get-Case $v '256M') @($TR, "--browser=$b", '--no-trace', '--https'))
            [void](Invoke-Browser "$O\win-tls-$b-http-$v-256M-$n" (Get-Case $v '256M') @($TR, "--browser=$b", '--no-trace'))
          }
        }
      }
    }

    'extra-firefox' {
      $O = Join-Path $W 'download-browser\out'
      foreach ($n in 1..$Rounds) {
        foreach ($c in @(@('download-attr', '256M'), @('download-attr-blocked', '256M'), @('download-attr', '1G'))) {
          [void](Invoke-Browser "$O\win-dl-firefox-$($c[0])-$($c[1])-$n" (Get-Case $c[0] $c[1]) @($FF, "--download-dir=$DL"))
        }
      }
      foreach ($n in 1..$Rounds) {
        foreach ($v in 'arrayBuffer', 'reader-discard') {
          [void](Invoke-Browser "$O\win-tls-firefox-https-$v-256M-$n" (Get-Case $v '256M') @($FF, '--https'))
          [void](Invoke-Browser "$O\win-tls-firefox-http-$v-256M-$n" (Get-Case $v '256M') @($FF))
        }
      }
    }

    'dl-extra' {
      $O = Join-Path $W 'download-browser\out'
      # browser | variant | size | rate | extra | macOS case name without the run number
      $cases = @(@('chrome', 'arrayBuffer', '256M', 50000000, '', 'chrome-arrayBuffer-256M-r50000000'), @('chrome', 'reader-discard', '256M', 50000000, '', 'chrome-reader-discard-256M-r50000000'),
        @('chrome', 'arrayBuffer', '256M', 0, 'gzip', 'chrome-arrayBuffer-256M-gzip'), @('chrome', 'arrayBuffer', '256M', 0, 'gzip,rscd', 'chrome-arrayBuffer-256M-gzip+rscd'),
        @('chrome', 'blob', '1G', 0, '', 'chrome-blob-1G'), @('chrome', 'reader-discard', '1G', 0, '', 'chrome-reader-discard-1G'),
        @('firefox', 'arrayBuffer', '256M', 50000000, '', 'firefox-arrayBuffer-256M-r50000000'), @('firefox', 'arrayBuffer', '256M', 0, 'gzip', 'firefox-arrayBuffer-256M-gzip'),
        @('firefox', 'blob', '1G', 0, '', 'firefox-blob-1G'))
      foreach ($n in 1..$Rounds) {
        foreach ($c in $cases) { $a = Get-DlbArgs $c[0] 'headless' $c[1] $c[2] $c[3] $c[4]; [void](Invoke-Browser "$O\win-$($c[5])-$n" $a.Env $a.Args) }
      }
    }

    'traces' {
      $O = Join-Path $W 'download-browser\out'; New-Item -ItemType Directory -Force $TRACES | Out-Null
      foreach ($t in $TRACE_CASES) {
        $f = $t -split '\|'; $a = @($TR, "--browser=$($f[1])", "--save=$TRACES\win-$($f[0])-1.trace.json")
        if ($f[5] -eq 'dl') { $a += "--download-dir=$DL" } elseif ($f[5]) { $a += $f[5] }
        [void](Invoke-Browser "$O\win-$($f[0])-1" (Get-Case $f[2] $f[3] $f[4]) $a)
      }
      [void](Invoke-Browser "$(Join-Path $W 'browser\out')\win-input-chrome-trace-1" @{} @($IN, '--browser=chrome', "--browser-flags=$FL", '--sizes=100', '--reps=1', '--trace', '--profile', "--trace-dir=$TRACES"))
    }

    'server-native' {
      $O = Join-Path $W 'download-server\out'
      foreach ($n in 1..$Rounds) { foreach ($c in $SERVER_CASES) { $f = $c -split '\|'; Invoke-ServerNative "$O\win-$($f[0])-$n" $f[1] ($f[2] -split ' ') } }
    }
    'server-container' {
      $O = Join-Path $W 'download-server\out'
      foreach ($n in 1..$Rounds) { foreach ($c in $SERVER_CASES) { $f = $c -split '\|'; Invoke-ServerContainer "$O\win-c-$($f[0])-$n" $f[1] ($f[2] -split ' ') "c-$($f[0])-$n" } }
    }
    'server-gctrace' {
      $O = Join-Path $W 'download-server\out'
      # natively only Bun: Deno 2.9.8 on Windows printed no --trace-gc line when its stdout was a file or a pipe (smoke and a
      # check on 2026-12-03: 0 lines; the same case in the container printed them), so native Deno GC-log runs would count nothing
      foreach ($c in ($GC_CASES -match '^bun-')) { $f = $c -split '\|'; Invoke-ServerNative "$O\win-$($f[0])-1" $f[1] ($f[2] -split ' ') }
      foreach ($c in $GC_CASES) { $f = $c -split '\|'; Invoke-ServerContainer "$O\win-c-$($f[0])-1" $f[1] ($f[2] -split ' ') "c-$($f[0])-1" }
    }

    'webkit-trace' {
      # §9.5: (a) the §9 visible window + thread sampler; (b) Playwright headed + inspector + sampler; (c) headless HTTPS/HTTP, rAF
      $O = Join-Path $W 'download-browser\out'; $OB = Join-Path $W 'browser\out'; New-Item -ItemType Directory -Force $TRACES | Out-Null
      $dcases = @(@('arrayBuffer', '256M', 'gzip'), @('reader-discard', '256M', 'gzip'), @('text', '256M', ''), @('blob', '256M', ''), @('arrayBuffer', '256M', ''))
      $ok = $true
      foreach ($c in $dcases) {
        $sfx = "$($c[0])-$($c[1])" + $(if ($c[2]) { "-$($c[2])" } else { '' })
        $a = Get-DlbArgs 'webkit' 'visible' $c[0] $c[1] 0 $c[2]
        if (-not (Invoke-Browser "$O\win-wkprof-visible-$sfx-1" $a.Env $a.Args -Windowed -Sampled)) { $ok = $false; break }
        if (-not (Invoke-Browser "$O\win-wkprof-headed-$sfx-1" (Get-Case $c[0] $c[1] $c[2]) @($WKT, '--headed', "--save=$TRACES\win-wkprof-headed-$sfx-1.inspector.json") -Windowed -Sampled)) { $ok = $false; break }
      }
      if ($ok) {
        foreach ($s in 'calib-mc', 'calib') {
          if (-not (Invoke-Browser "$OB\win-wkprof-visible-$s-1" @{} @($RUN, '--browser=webkit', '--mode=visible', '--module', "browser\$s.js") -Windowed -Sampled)) { break }
          if (-not (Invoke-Browser "$OB\win-wkprof-headed-$s-1" @{} @($WKT, '--headed', "--script=browser\$s.js", "--save=$TRACES\win-wkprof-headed-$s-1.inspector.json") -Windowed -Sampled)) { break }
        }
      }
      [void](Invoke-Browser "$O\win-wkprof-headless-https-arrayBuffer-256M-1" (Get-Case 'arrayBuffer' '256M') @($WKT, '--https', "--save=$TRACES\win-wkprof-headless-https-arrayBuffer-256M-1.inspector.json") -Sampled)
      [void](Invoke-Browser "$O\win-wkprof-headless-http-arrayBuffer-256M-1" (Get-Case 'arrayBuffer' '256M') @($WKT, "--save=$TRACES\win-wkprof-headless-http-arrayBuffer-256M-1.inspector.json") -Sampled)
      [void](Invoke-Browser "$OB\win-wkprof-headless-calib-1" @{} @($WKT, '--script=browser\calib.js', "--save=$TRACES\win-wkprof-headless-calib-1.inspector.json") -Sampled)
    }

    'smoke' {
      # one short run of each new mode (64M bodies; gate skipped): checks paths, flags, certificates, windows and cleanup
      Use-SmokeGate
      $S = Join-Path $W 'smoke'; New-Item -ItemType Directory -Force $S, $DL, $TRACES | Out-Null
      $null = Invoke-Browser "$S\win-smoke-w-support-chrome-focused" @{} @($RUN, '--browser=chrome', '--mode=focused', "--browser-flags=$FL", '--module', 'browser\support.js') -Windowed
      $null = Invoke-Browser "$S\win-smoke-w-support-edge-focused" @{} @($RUN, '--browser=edge', '--mode=focused', "--browser-flags=$FL", '--module', 'browser\support.js') -Windowed
      $null = Invoke-Browser "$S\win-smoke-w-support-firefox-visible" @{} @($RUN, '--browser=firefox', '--mode=visible', '--module', 'browser\support.js') -Windowed
      foreach ($b in 'chrome', 'edge', 'firefox') {
        $fl = if ($b -eq 'firefox') { @() } else { @("--browser-flags=$FL") }
        $null = Invoke-Browser "$S\win-smoke-w-input-$b-visible" @{} (@($IN, "--browser=$b", '--visible') + $fl + @('--sizes=20', '--reps=1')) -Windowed
      }
      $a = Get-DlbArgs 'chrome' 'focused' 'arrayBuffer' '64M'; $null = Invoke-Browser "$S\win-smoke-chrome-focused-arrayBuffer-64M" $a.Env $a.Args -Windowed
      $a = Get-DlbArgs 'firefox' 'visible' 'arrayBuffer' '64M'; $null = Invoke-Browser "$S\win-smoke-firefox-visible-arrayBuffer-64M" $a.Env $a.Args -Windowed
      $null = Invoke-Browser "$S\win-smoke-dl-chrome-download-attr-64M" (Get-Case 'download-attr' '64M') @($TR, '--browser=chrome', '--no-trace', "--download-dir=$DL")
      $null = Invoke-Browser "$S\win-smoke-dl-edge-download-attr-blocked-64M" (Get-Case 'download-attr-blocked' '64M') @($TR, '--browser=edge', '--no-trace', "--download-dir=$DL")
      $null = Invoke-Browser "$S\win-smoke-tls-chrome-https-arrayBuffer-64M" (Get-Case 'arrayBuffer' '64M') @($TR, '--browser=chrome', '--no-trace', '--https')
      $null = Invoke-Browser "$S\win-smoke-dl-firefox-download-attr-64M" (Get-Case 'download-attr' '64M') @($FF, "--download-dir=$DL")
      $null = Invoke-Browser "$S\win-smoke-tls-firefox-https-arrayBuffer-64M" (Get-Case 'arrayBuffer' '64M') @($FF, '--https')
      $a = Get-DlbArgs 'chrome' 'headless' 'arrayBuffer' '64M' 0 'gzip,rscd'; $null = Invoke-Browser "$S\win-smoke-chrome-arrayBuffer-64M-gzip+rscd" $a.Env $a.Args
      $a = Get-DlbArgs 'firefox' 'headless' 'reader-discard' '64M' 50000000; $null = Invoke-Browser "$S\win-smoke-firefox-reader-discard-64M-r50000000" $a.Env $a.Args
      $null = Invoke-Browser "$S\win-smoke-trace-edge-https-reader-discard-64M" (Get-Case 'reader-discard' '64M') @($TR, '--browser=edge', '--https', "--save=$TRACES\win-smoke-trace-edge-https-reader-discard-64M.trace.json")
      $null = Invoke-Browser "$S\win-smoke-input-chrome-trace" @{} @($IN, '--browser=chrome', "--browser-flags=$FL", '--sizes=100', '--reps=1', '--trace', '--profile', "--trace-dir=$TRACES")
      Invoke-ServerNative "$S\win-smoke-node-https-http-discard-64m" 'node' @('variant=http-discard', 'scheme=https', 'size=64m')
      Invoke-ServerNative "$S\win-smoke-node-http-file-64m" 'node' @('variant=http-file', 'size=64m')
      Invoke-ServerNative "$S\win-smoke-node-http-sha256-64m" 'node' @('variant=http-sha256', 'size=64m')
      Invoke-ServerNative "$S\win-smoke-bun-https-fetch-ab-64m" 'bun' @('variant=fetch-ab', 'scheme=https', 'size=64m')
      Invoke-ServerNative "$S\win-smoke-bun-rate-fetch-reader-64m" 'bun' @('variant=fetch-reader', 'size=64m', 'rate=50m')
      Invoke-ServerNative "$S\win-smoke-deno-fetch-gz-reader" 'deno' @('variant=fetch-gz-reader')
      Invoke-ServerNative "$S\win-smoke-deno-ei1-https-http-discard-64m" 'deno-ei1' @('variant=http-discard', 'scheme=https', 'size=64m')
      Invoke-ServerNative "$S\win-smoke-bun-gctrace-fetch-ab-64m" 'bun-gctrace' @('variant=fetch-ab', 'size=64m')
      Invoke-ServerNative "$S\win-smoke-deno-gctrace-fetch-ab-64m" 'deno-gctrace' @('variant=fetch-ab', 'size=64m')
      Invoke-ServerContainer "$S\win-smoke-c-node-https-fetch-ab-64m" 'node' @('variant=fetch-ab', 'scheme=https', 'size=64m') 'smoke-node-https'
      Invoke-ServerContainer "$S\win-smoke-c-bun-gctrace-fetch-ab-64m" 'bun-gctrace' @('variant=fetch-ab', 'size=64m') 'smoke-bun-gc'
      Invoke-ServerContainer "$S\win-smoke-c-deno-ei1-https-http-discard-64m" 'deno-ei1' @('variant=http-discard', 'scheme=https', 'size=64m') 'smoke-deno-ei1'
      Invoke-ServerContainer "$S\win-smoke-c-deno-gctrace-fetch-ab-64m" 'deno-gctrace' @('variant=fetch-ab', 'size=64m') 'smoke-deno-gc'
      $a = Get-DlbArgs 'webkit' 'visible' 'reader-discard' '64M' 0 'gzip'; $null = Invoke-Browser "$S\win-smoke-wkprof-visible-reader-discard-64M-gzip" $a.Env $a.Args -Windowed -Sampled
      $null = Invoke-Browser "$S\win-smoke-wkprof-headed-arrayBuffer-64M-gzip" (Get-Case 'arrayBuffer' '64M' 'gzip') @($WKT, '--headed', "--save=$TRACES\win-smoke-wkprof-headed-arrayBuffer-64M-gzip.inspector.json") -Windowed -Sampled
      $null = Invoke-Browser "$S\win-smoke-wkprof-headless-https-arrayBuffer-64M" (Get-Case 'arrayBuffer' '64M') @($WKT, '--https', "--save=$TRACES\win-smoke-wkprof-headless-https-arrayBuffer-64M.inspector.json") -Sampled
      $null = Invoke-Browser "$S\win-smoke-wkprof-headless-calib-mc" @{} @($WKT, '--script=browser\calib-mc.js', "--save=$TRACES\win-smoke-wkprof-headless-calib-mc.inspector.json")
    }

    'smoke-env' {
      # re-check after the quiet.ps1 fix: the smoke's deno-gctrace run panicked on DENO_TOKIO_EVENT_INTERVAL="" left by deno-ei1
      Use-SmokeGate
      $S = Join-Path $W 'smoke'
      Invoke-ServerNative (Join-Path $S "win-smoke-deno-ei1-https-http-discard-64m-rerun") 'deno-ei1' @('variant=http-discard', 'scheme=https', 'size=64m')
      Invoke-ServerNative (Join-Path $S "win-smoke-deno-gctrace-fetch-ab-64m-rerun") 'deno-gctrace' @('variant=fetch-ab', 'size=64m')
      Invoke-ServerNative (Join-Path $S "win-smoke-deno-fetch-gz-reader-rerun") 'deno' @('variant=fetch-gz-reader')
      Write-PassLog "env after the runs: DENO_TOKIO_EVENT_INTERVAL set=$(Test-Path Env:DENO_TOKIO_EVENT_INTERVAL), BUN_JSC_logGC set=$(Test-Path Env:BUN_JSC_logGC), DLB_CASE set=$(Test-Path Env:DLB_CASE)"
    }
    'smoke-rounds' {
      # check of -Rounds (2026-12-04): one download-server case, runs 1..$Rounds, outputs in windows/smoke/
      $S = Join-Path $W 'smoke'; $f = $SERVER_CASES[0] -split '\|'
      foreach ($n in 1..$Rounds) { Invoke-ServerNative (Join-Path $S "win-smoke-rounds-$($f[0])-$n") $f[1] ($f[2] -split ' ') }
    }
    'smoke-sampler' {
      # re-check after the thread-sampler.ps1 fix: the smoke's sampler files had samples but no sampler-summary line
      Use-SmokeGate
      $S = Join-Path $W 'smoke'
      $null = Invoke-Browser (Join-Path $S 'win-smoke-wkprof-headless-http-arrayBuffer-64M-rerun') (Get-Case 'arrayBuffer' '64M') @($WKT, "--save=$(Join-Path $TRACES 'win-smoke-wkprof-headless-http-arrayBuffer-64M-rerun.inspector.json')") -Sampled
    }

    'cleanup' {
      $left = docker ps -a --filter 'name=r1203-t168b-' --format '{{.Names}}'
      if ($left) { docker rm -f $left | Out-Null; Write-PassLog "removed containers: $($left -join ', ')" }
      foreach ($d in (Get-ChildItem $env:TEMP -Directory -Filter 'r1203-t168b-*' -ErrorAction SilentlyContinue)) { Remove-Item -Recurse -Force $d.FullName -ErrorAction SilentlyContinue }
      if (Test-Path $DL) { Get-ChildItem $DL -Force | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue }
      Write-PassLog ("left in %TEMP%: brun-* " + @(Get-ChildItem $env:TEMP -Directory -Filter 'brun-*' -ErrorAction SilentlyContinue).Count +
        ", r1203-t168b-* " + @(Get-ChildItem $env:TEMP -Directory -Filter 'r1203-t168b-*' -ErrorAction SilentlyContinue).Count + "; files in $DL " + @(Get-ChildItem $DL -Force -ErrorAction SilentlyContinue).Count)
      Write-PassLog (Stop-LabBrowsers)
    }

    default { Write-PassLog "unknown part $p" }
  }
  Write-PassLog "END   $p"
}
