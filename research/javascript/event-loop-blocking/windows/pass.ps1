# pass.ps1: the Windows x64 pass of the event-loop-blocking lab (tracker T-168), with the exact commands. Windows 11 Pro x64.
# Run from anywhere:  pwsh -NoProfile -File research/javascript/event-loop-blocking/windows/pass.ps1 -Part <part>[,<part>…]
# Parts (run one at a time, in this order on 2026-12-03):
#   setup         non-timing checks: process.threadCpuUsage per runtime, the shaped-network qdisc smoke check
#   server-native Node.js 24.22.1, Bun 1.4.5, Deno 2.9.8 natively on Windows (node/ and bun-deno/ scripts)
#   containers    the same timer-floor and calibration scripts in Linux containers (Docker Desktop, WSL2)
#   browser       Chrome 158, Edge 158, Firefox 161 headless: support.js, calib.js, worker-main.js
#   dl-native     download-server cases natively (server and pinger: Node.js 24.22.1; client: Node.js, Bun, Deno), end costs
#   dl-container  the same download cases in containers (network none, loopback only), unshaped
#   dl-shaped     the same download cases in containers whose loopback is shaped by tc netem (delay 25ms loss 1%)
#   dl-browser    download-browser cases in Chrome, Edge, Firefox headless
#   cleanup       removes this pass's leftover containers and temporary folders
#   endcosts      the node and bun end-cost runs again (their dl-native runs had a broken command line; deno's were valid)
#   input         trusted input in Chrome, Edge, Firefox headless (windows/tools/input-run.mjs): Event Timing, first-input, LoAF;
#                 Firefox support.js with its default timer precision
# Added later on 2026-12-03 (T-168, WebKit part; Playwright and its WebKit build 2311 installed with V's approval):
#   webkit        Playwright's WebKit build 2311 in a visible window (windows/tools/browser-run.mjs --browser=webkit --mode=visible):
#                 the cases the macOS run did in WebKit windows (browser/pass.sh and download-browser/pass.sh, # WINDOWED), 3 runs
#                 each, interleaved; before each run windows/tools/screen.ps1 must report the session unlocked and the display on
#                 (waits up to 30 minutes, then the part stops); outputs <case>.screen beside the others
#   webkit-pw     headless WebKit through playwright-core (windows/tools/wk-run.mjs), as macOS download-browser/pass-extra-webkit.sh
#                 and pass-extra-webkit2.sh: browser-saved downloads (256M and 1G, also with the page blocked) and HTTPS against HTTP
#   Environment for both: PLAYWRIGHT_BROWSERS_PATH = the folder that holds webkit-2311 (else Playwright's default
#   %LOCALAPPDATA%\ms-playwright); webkit-pw also PLAYWRIGHT_CORE = the playwright-core 1.61.1 package folder; HTTPS needs certs/
#   (tools/make-cert.sh). After every WebKit run, any process still running from the webkit-2311 folder is ended and counted.
# Every timing run goes through Invoke-Quiet (tools/quiet.ps1): CPU gate (2-second average of \Processor(_Total)\% Processor
# Time below 20 %, up to 3 x 45 s, else BUSY), CPU before and after, one run at a time; 3 runs per timing case, interleaved
# (run 1 of every case, then run 2, then run 3). Outputs: windows/<area>/out/<case>.{out,err,rc,load}; case names start with win-.
# Native case names: h22/h24/h25 = Node.js on the Windows host, -h = Bun or Deno on the host; container names: c24, -c.
param([Parameter(Mandatory)][string[]]$Part)
$Part = $Part -split ','   # pwsh -File passes "a,b" as one string
$ErrorActionPreference = 'Continue'
$W = $PSScriptRoot
$LAB = (Resolve-Path (Join-Path $W '..')).Path
. (Join-Path $W 'tools\quiet.ps1')
$script:PassLog = Join-Path $W 'pass.log'
Set-Location $LAB

$H22 = "$env:LOCALAPPDATA\Programs\node-lab\22.23.4\node.exe"
$H24 = "$env:LOCALAPPDATA\Programs\node-lab\24.22.1\node.exe"
$H25 = "$env:LOCALAPPDATA\Programs\node-lab\25.7.0\node.exe"
$BUN = "$env:USERPROFILE\scoop\apps\bun\1.4.5\bun.exe"          # the real binary, not the Scoop shim
$DENO = "$env:LOCALAPPDATA\Programs\deno-lab\2.9.8\deno.exe"
$DENV = @{ DENO_NO_UPDATE_CHECK = '1'; DENO_DIR = "$env:TEMP\r1203-t106-deno-dir" }
$FL = '--disable-renderer-backgrounding --disable-background-timer-throttling --disable-backgrounding-occluded-windows'
$RUN = Join-Path $W 'tools\browser-run.mjs'
$IMG_NODE = 'node:24.22.1-bookworm-slim'; $IMG_BUN = 'oven/bun:1.4.5'; $IMG_DENO = 'denoland/deno:alpine-2.9.8'
$NB = Join-Path $LAB 'download-server\data\node-bin'
$NS = 'r1203-t106-ns'

# docker run prefix: a named, self-removing container with the lab folder at /lab
function D([string]$Name, [string[]]$Net = @('--network', 'none')) { @('run', '--rm', '--name', "r1203-t106-$Name") + $Net + @('-v', "${LAB}:/lab", '-w', '/lab') }

# end costs: the one-off work after the last byte, timed alone (no network): concat, copy, decode, parse, structured clone.
# @( ) keeps a one-element result an array: a bare switch returned the Node.js path as a string, so [0] was its first letter
# and the node and bun runs of the first dl-native pass never started (part endcosts re-ran them).
function Invoke-EndCosts([string]$O, [string]$rt, [int]$n) {
  $ec = @(switch ($rt) { 'node' { $H24 } 'bun' { $BUN } 'deno' { $DENO, 'run', '-A' } })
  $envs = @{ DLS_LAB = $LAB.Replace('\', '/') } + $(if ($rt -eq 'deno') { $DENV } else { @{} })
  Invoke-Quiet "$O\win-endcosts-$rt-$n" $envs $ec[0] (@($ec | Select-Object -Skip 1) + @('download-server\end-costs.mjs'))
}

# WebKit (parts webkit and webkit-pw): Playwright's browsers folder, the runners and the screen check
$WKDIR = Join-Path $(if ($env:PLAYWRIGHT_BROWSERS_PATH) { $env:PLAYWRIGHT_BROWSERS_PATH } else { Join-Path $env:LOCALAPPDATA 'ms-playwright' }) 'webkit-2311'
$WKRUN = Join-Path $W 'tools\wk-run.mjs'
$SCREEN = Join-Path $W 'tools\screen.ps1'
# Waits until the session is unlocked and the display on (a check every 20 s, up to 30 minutes); returns the state line, or
# $null when the screen never became ready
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
function Get-WebKitProcs { @(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith("$WKDIR\", [StringComparison]::OrdinalIgnoreCase) }) }
# One WebKit run: the screen check (windowed runs), Invoke-Quiet, then the WebKit processes still alive (ended and logged);
# <base>.screen holds the screen state before and after and that count. Returns $false when the screen never became ready.
function Invoke-WebKit([string]$Base, [hashtable]$Envs, [string[]]$ArgList, [switch]$Windowed) {
  $s0 = if ($Windowed) { Wait-Screen } else { 'not checked (headless)' }
  if (-not $s0) { return $false }
  Invoke-Quiet $Base $Envs $H24 $ArgList
  $left = Get-WebKitProcs
  if ($left.Count) { $left | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Write-PassLog "WebKit processes left after $(Split-Path $Base -Leaf): $(($left | ForEach-Object Name) -join ', ') (ended)" }
  $s1 = if ($Windowed) { (pwsh -NoProfile -File $SCREEN) -join ' ' } else { 'not checked (headless)' }
  Set-Content -Path "$Base.screen" -Value @("before: $s0", "after:  $s1", "webkit processes alive after the run: $($left.Count)")
  return $true
}

function Write-Conditions([string]$What) {
  $p1 = Get-Process | Select-Object Id, Name, CPU; Start-Sleep -Seconds 3; $p2 = Get-Process | Select-Object Id, Name, CPU
  $top = $p2 | ForEach-Object { $o = $p1 | Where-Object Id -EQ $_.Id; if ($o -and $null -ne $_.CPU -and $null -ne $o.CPU) { [pscustomobject]@{ N = $_.Name; P = [math]::Round(($_.CPU - $o.CPU) / 3 / [Environment]::ProcessorCount * 100, 1) } } } |
    Sort-Object P -Descending | Select-Object -First 6 | ForEach-Object { "$($_.N) $($_.P)%" }
  Add-Content -Path (Join-Path $W 'pass-conditions.txt') -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $What; cpu $(Get-Cpu2s) %; top processes (share of all $([Environment]::ProcessorCount) logical CPUs over 3 s): $($top -join ', ')"
}

foreach ($p in $Part) {
  Write-PassLog "START $p"
  Write-Conditions "START $p"
  switch ($p) {

    'setup' {
      $O = Join-Path $W 'download-server\out'; New-Item -ItemType Directory -Force $O | Out-Null
      # not timing: does process.threadCpuUsage() count the main thread only? (once per runtime)
      & $H24 windows\tools\thread-cpu-check.mjs > "$O\win-thread-cpu-check-node-h.out" 2>&1
      & $BUN windows\tools\thread-cpu-check.mjs > "$O\win-thread-cpu-check-bun-h.out" 2>&1
      $env:DENO_NO_UPDATE_CHECK = '1'; $env:DENO_DIR = $DENV.DENO_DIR
      & $DENO run -A windows\tools\thread-cpu-check.mjs > "$O\win-thread-cpu-check-deno-h.out" 2>&1
    }

    'server-native' {
      $O = Join-Path $W 'node\out'; $B = Join-Path $W 'bun-deno\out'
      # API availability and defaults (not timing; once per build)
      Invoke-Quiet "$O\win-api-matrix-h22" @{} $H22 @('node\api-matrix.mjs')
      Invoke-Quiet "$O\win-api-matrix-h24" @{} $H24 @('node\api-matrix.mjs')
      Invoke-Quiet "$O\win-api-matrix-h25" @{} $H25 @('node\api-matrix.mjs')
      foreach ($n in 1..3) {
        # node area: monitorEventLoopDelay at 1/10/20 ms, the probe heartbeat at 1/10 ms, the timer floor, ELU
        Invoke-Quiet "$O\win-eld-calibrate-interval-h24-$n" @{} $H24 @('node\eld-calibrate.mjs', '--res=1,10,20', '--blocks=5,20,50,100,250', '--trials=5')
        Invoke-Quiet "$O\win-probe-calibrate-h24-$n" @{} $H24 @('node\probe-calibrate.mjs', '--intervals=1,10', '--trials=3')
        Invoke-Quiet "$O\win-timer-floor-h24-$n" @{} $H24 @('node\timer-floor.mjs')
        Invoke-Quiet "$O\win-elu-calibrate-h24-$n" @{} $H24 @('windows\node\elu-calibrate.mjs')
        # bun-deno area: support matrix, heartbeat and monitorEventLoopDelay calibration, timer floor
        Invoke-Quiet "$B\win-api-matrix-bun-h-$n" @{} $BUN @('bun-deno\api-matrix.mjs')
        Invoke-Quiet "$B\win-api-matrix-deno-h-$n" $DENV $DENO @('run', '-A', '--v8-flags=--expose-gc', 'bun-deno\api-matrix.mjs')
        Invoke-Quiet "$B\win-api-matrix-node-h-$n" @{} $H24 @('--expose-gc', 'bun-deno\api-matrix.mjs')
        foreach ($iv in 1, 10) {
          Invoke-Quiet "$B\win-calib-hb$iv-bun-h-$n" @{} $BUN @('bun-deno\calib.mjs', 'mode=hb', "interval=$iv")
          Invoke-Quiet "$B\win-calib-hb$iv-deno-h-$n" $DENV $DENO @('run', '-A', 'bun-deno\calib.mjs', 'mode=hb', "interval=$iv")
        }
        foreach ($res in 1, 10, 20) {
          Invoke-Quiet "$B\win-calib-eld$res-bun-h-$n" @{} $BUN @('bun-deno\calib.mjs', 'mode=eld', "resolution=$res")
          Invoke-Quiet "$B\win-calib-eld$res-deno-h-$n" $DENV $DENO @('run', '-A', 'bun-deno\calib.mjs', 'mode=eld', "resolution=$res")
        }
        Invoke-Quiet "$B\win-timer-floor-bun-h-$n" @{} $BUN @('bun-deno\timer-floor.mjs')
        Invoke-Quiet "$B\win-timer-floor-deno-h-$n" $DENV $DENO @('run', '-A', 'bun-deno\timer-floor.mjs')
        Invoke-Quiet "$B\win-timer-floor-node-h-$n" @{} $H24 @('bun-deno\timer-floor.mjs')
      }
    }

    'containers' {
      $O = Join-Path $W 'node\out'; $B = Join-Path $W 'bun-deno\out'
      foreach ($n in 1..3) {
        Invoke-Quiet "$O\win-eld-calibrate-interval-c24-$n" @{} docker ((D "eldcal-c24-$n") + @($IMG_NODE, 'node', 'node/eld-calibrate.mjs', '--res=1,10,20', '--blocks=5,20,50,100,250', '--trials=5'))
        Invoke-Quiet "$O\win-probe-calibrate-c24-$n" @{} docker ((D "probecal-c24-$n") + @($IMG_NODE, 'node', 'node/probe-calibrate.mjs', '--intervals=1,10', '--trials=3'))
        Invoke-Quiet "$O\win-timer-floor-c24-$n" @{} docker ((D "tf-c24-$n") + @($IMG_NODE, 'node', 'node/timer-floor.mjs'))
        foreach ($iv in 1, 10) {
          Invoke-Quiet "$B\win-calib-hb$iv-bun-c-$n" @{} docker ((D "hb$iv-bun-$n") + @($IMG_BUN, 'bun', 'bun-deno/calib.mjs', 'mode=hb', "interval=$iv"))
          Invoke-Quiet "$B\win-calib-hb$iv-deno-c-$n" @{} docker ((D "hb$iv-deno-$n") + @('-e', 'DENO_NO_UPDATE_CHECK=1', $IMG_DENO, 'deno', 'run', '-A', 'bun-deno/calib.mjs', 'mode=hb', "interval=$iv"))
        }
        foreach ($res in 1, 10, 20) {
          Invoke-Quiet "$B\win-calib-eld$res-bun-c-$n" @{} docker ((D "eld$res-bun-$n") + @($IMG_BUN, 'bun', 'bun-deno/calib.mjs', 'mode=eld', "resolution=$res"))
          Invoke-Quiet "$B\win-calib-eld$res-deno-c-$n" @{} docker ((D "eld$res-deno-$n") + @('-e', 'DENO_NO_UPDATE_CHECK=1', $IMG_DENO, 'deno', 'run', '-A', 'bun-deno/calib.mjs', 'mode=eld', "resolution=$res"))
        }
        Invoke-Quiet "$B\win-timer-floor-bun-c-$n" @{} docker ((D "tf-bun-$n") + @($IMG_BUN, 'bun', 'bun-deno/timer-floor.mjs'))
        Invoke-Quiet "$B\win-timer-floor-deno-c-$n" @{} docker ((D "tf-deno-$n") + @('-e', 'DENO_NO_UPDATE_CHECK=1', $IMG_DENO, 'deno', 'run', '-A', 'bun-deno/timer-floor.mjs'))
        Invoke-Quiet "$B\win-timer-floor-node-c-$n" @{} docker ((D "tf-node-$n") + @($IMG_NODE, 'node', 'bun-deno/timer-floor.mjs'))
        # one CPU, without and with a spinning worker: is the container floor the cost of waking an idle virtual CPU?
        Invoke-Quiet "$B\win-timer-floor-cpu0-bun-c-$n" @{} docker ((D "tf-cpu0-bun-$n") + @('--cpuset-cpus=0', $IMG_BUN, 'bun', 'bun-deno/timer-floor.mjs', 'n=200'))
        Invoke-Quiet "$B\win-timer-floor-cpu0-spin-bun-c-$n" @{} docker ((D "tf-cpu0s-bun-$n") + @('--cpuset-cpus=0', $IMG_BUN, 'bun', 'bun-deno/timer-floor.mjs', 'n=200', 'spinner=1'))
        Invoke-Quiet "$B\win-timer-floor-cpu0-spin-deno-c-$n" @{} docker ((D "tf-cpu0s-deno-$n") + @('--cpuset-cpus=0', '-e', 'DENO_NO_UPDATE_CHECK=1', $IMG_DENO, 'deno', 'run', '-A', 'bun-deno/timer-floor.mjs', 'n=200', 'spinner=1'))
      }
    }

    'browser' {
      $O = Join-Path $W 'browser\out'
      foreach ($b in 'chrome', 'edge', 'firefox') {
        $fl = if ($b -eq 'firefox') { @() } else { @("--browser-flags=$FL") }
        Invoke-Quiet "$O\win-support-$b-1" @{} $H24 (@($RUN, "--browser=$b", '--mode=headless') + $fl + @('--module', 'browser\support.js'))
        Invoke-Quiet "$O\win-support-$b-coi-1" @{} $H24 (@($RUN, "--browser=$b", '--mode=headless') + $fl + @('--coi', '--module', 'browser\support.js'))
      }
      foreach ($n in 1..3) {
        foreach ($b in 'chrome', 'edge', 'firefox') {
          $fl = if ($b -eq 'firefox') { @() } else { @("--browser-flags=$FL") }
          Invoke-Quiet "$O\win-calib-$b-$n" @{} $H24 (@($RUN, "--browser=$b", '--mode=headless') + $fl + @('--module', 'browser\calib.js'))
          Invoke-Quiet "$O\win-worker-$b-$n" @{} $H24 (@($RUN, "--browser=$b", '--mode=headless') + $fl + @('--module', 'browser\worker-main.js'))
        }
      }
    }

    { $_ -in 'dl-native', 'dl-container', 'dl-shaped' } {
      $O = Join-Path $W 'download-server\out'
      $cases = @(
        @('calib', 'variant=calib'),
        @('http-discard-256m', 'variant=http-discard', 'size=256m'),
        @('fetch-reader-256m', 'variant=fetch-reader', 'size=256m'),
        @('fetch-ab-256m', 'variant=fetch-ab', 'size=256m'),
        @('fetch-json', 'variant=fetch-json'),
        @('worker-ab-256m', 'variant=worker-ab', 'size=256m'))
      $prefix = @{ 'dl-native' = 'win'; 'dl-container' = 'win-c'; 'dl-shaped' = 'win-shaped' }[$p]
      if ($p -eq 'dl-shaped') {
        # the shaped network: one container holds the network namespace and its loopback qdisc; every case joins it
        docker rm -f $NS 2>$null | Out-Null
        docker run -d --name $NS --network none --cap-add NET_ADMIN r1203-t106-tc:local sleep 7200 | Out-Null
        docker exec $NS tc qdisc add dev lo root netem delay 25ms loss 1%
        Write-PassLog ("qdisc: " + ((docker exec $NS tc qdisc show dev lo) -join ' | '))
        $net = @('--network', "container:$NS")
      } else { $net = @('--network', 'none') }
      foreach ($n in 1..3) {
        foreach ($rt in 'node', 'bun', 'deno') {
          foreach ($c in $cases) {
            if ($p -eq 'dl-shaped' -and $c[0] -eq 'calib') { continue }   # no network in the calibration case
            $name = "$prefix-$rt-$($c[0])-$n"; $cargs = $c[1..($c.Count - 1)]
            if ($p -eq 'dl-native') {
              $client = switch ($rt) { 'node' { @($H24) } 'bun' { @($BUN) } 'deno' { @($DENO, 'run', '-A', '--cert', "$LAB\certs\cert.pem") } }
              $envs = @{ NODE_EXTRA_CA_CERTS = "$LAB\certs\cert.pem" } + $(if ($rt -eq 'deno') { $DENV } else { @{} })
              Invoke-Quiet "$O\$name" $envs $H24 (@('windows\tools\run-case.mjs') + $client + @('windows\download-server\client.mjs') + $cargs)
            } else {
              $cn = "$($p.Substring(3))-$rt-$($c[0])-$n"
              $dargs = switch ($rt) {
                'node' { (D $cn $net) + @('-e', 'NODE_EXTRA_CA_CERTS=/lab/certs/cert.pem', $IMG_NODE, 'sh', '/lab/download-server/run-case.sh', 'node') }
                'bun' { (D $cn $net) + @('-v', "${NB}:/nb", '-e', 'NODE=/nb/node', '-e', 'NODE_EXTRA_CA_CERTS=/lab/certs/cert.pem', $IMG_BUN, 'sh', '/lab/download-server/run-case.sh', 'bun') }
                'deno' { (D $cn $net) + @('-v', "${NB}:/nb", '-e', 'DENO_NO_UPDATE_CHECK=1', '-e', 'NODE=env LD_LIBRARY_PATH=/nb/lib:/usr/local/lib/glibc /nb/node', '--entrypoint', 'sh', $IMG_DENO, '/lab/download-server/run-case.sh', 'deno', 'run', '-A', '--cert', '/lab/certs/cert.pem') }
              }
              Invoke-Quiet "$O\$name" @{} docker ($dargs + @('/lab/windows/download-server/client.mjs') + $cargs)
            }
          }
          if ($p -eq 'dl-native') { Invoke-EndCosts $O $rt $n }
        }
      }
      if ($p -eq 'dl-shaped') {
        Write-PassLog ("qdisc at the end: " + ((docker exec $NS tc -s qdisc show dev lo) -join ' | '))
        docker rm -f $NS | Out-Null
      }
    }

    'input' {
      # trusted input (Event Timing, first-input, INP estimate, LoAF) through windows/tools/input-run.mjs (DevTools protocol for
      # Chrome and Edge, WebDriver BiDi for Firefox; headless, 127.0.0.1 only); and Firefox's default timer precision
      $O = Join-Path $W 'browser\out'; $IN = Join-Path $W 'tools\input-run.mjs'
      Invoke-Quiet "$O\win-support-firefox-defaultprefs-1" @{} $H24 @($IN, '--browser=firefox', '--ff-default-prefs', '--script=browser/support.js')
      Invoke-Quiet "$O\win-support-firefox-defaultprefs-coi-1" @{} $H24 @($IN, '--browser=firefox', '--ff-default-prefs', '--coi', '--script=browser/support.js')
      foreach ($n in 1..3) {
        foreach ($b in 'chrome', 'edge', 'firefox') {
          $fl = if ($b -eq 'firefox') { @() } else { @("--browser-flags=$FL") }
          Invoke-Quiet "$O\win-input-$b-$n" @{} $H24 (@($IN, "--browser=$b") + $fl + @('--sizes=0,20,50,100,250', '--reps=2'))
        }
      }
    }

    'endcosts' {
      # the node and bun end-cost runs again: in the first dl-native pass their command line broke (see Invoke-EndCosts)
      $O = Join-Path $W 'download-server\out'
      foreach ($n in 1..3) { foreach ($rt in 'node', 'bun') { Invoke-EndCosts $O $rt $n } }
    }

    'dl-browser' {
      $O = Join-Path $W 'download-browser\out'
      $cases = @(@('calib', '0'), @('arrayBuffer', '256M'), @('blob', '256M'), @('text', '256M'), @('json', '64M'),
        @('reader-discard', '256M'), @('arrayBuffer-main-blocked', '256M'), @('worker-arrayBuffer-transfer', '256M'))
      foreach ($n in 1..3) {
        foreach ($b in 'chrome', 'edge', 'firefox') {
          $fl = if ($b -eq 'firefox') { @() } else { @("--browser-flags=$FL") }
          foreach ($c in $cases) {
            # the same as download-browser/case.sh <browser> <variant> <size> (rate 0, no extra), with the Windows runner
            $case = '{"variant":"' + $c[0] + '","size":"' + $c[1] + '","rate":0,"extra":""}'
            Invoke-Quiet "$O\win-$b-$($c[0])-$($c[1])-$n" @{ DLB_CASE = $case } $H24 (@($RUN, "--browser=$b", '--mode=headless', '--module', '--routes=download-browser\routes.mjs', '--wait=60000') + $fl + @('download-browser\page.js'))
          }
        }
      }
    }

    'webkit' {
      # the macOS WebKit window cases: browser/pass.sh (support, calib x3, calib-mc, worker) and download-browser/pass.sh
      # (17 download cases), here 3 runs of each; no browser flags (the macOS runs passed none to WebKit)
      $OB = Join-Path $W 'browser\out'; $OD = Join-Path $W 'download-browser\out'
      Write-PassLog "WebKit: $(Join-Path $WKDIR 'Playwright.exe') (exists: $(Test-Path (Join-Path $WKDIR 'Playwright.exe')))"
      $bcases = @(@('w-support', 'browser\support.js'), @('w-calib', 'browser\calib.js'), @('w-calib-mc', 'browser\calib-mc.js'), @('w-worker', 'browser\worker-main.js'))
      $dcases = @(@('calib', '0', ''), @('arrayBuffer', '256M', ''), @('blob', '256M', ''), @('text', '256M', ''), @('json', '64M', ''),
        @('reader-discard', '256M', ''), @('arrayBuffer-blocked-after-call', '256M', ''), @('worker-arrayBuffer-transfer', '256M', ''),
        @('worker-arrayBuffer-clone', '256M', ''), @('worker-json-clone', '64M', ''), @('blob-late', '256M', ''), @('reader-keep-join', '256M', ''),
        @('xhr-arraybuffer', '256M', ''), @('arrayBuffer-main-blocked', '256M', ''), @('worker-main-blocked', '256M', ''),
        @('worker-start-main-blocked', '256M', ''), @('arrayBuffer', '256M', 'gzip'))
      :rounds foreach ($n in 1..3) {
        foreach ($c in $bcases) {
          if (-not (Invoke-WebKit "$OB\win-$($c[0])-webkit-$n" @{} @($RUN, '--browser=webkit', '--mode=visible', '--module', $c[1]) -Windowed)) { break rounds }
        }
        foreach ($c in $dcases) {
          # the same as MODE=visible download-browser/case.sh webkit <variant> <size> 0 <extra>, with the Windows runner
          $case = '{"variant":"' + $c[0] + '","size":"' + $c[1] + '","rate":0,"extra":"' + $c[2] + '"}'
          $name = "win-webkit-visible-$($c[0])-$($c[1])" + $(if ($c[2]) { "-$($c[2])" } else { '' }) + "-$n"
          if (-not (Invoke-WebKit "$OD\$name" @{ DLB_CASE = $case } @($RUN, '--browser=webkit', '--mode=visible', '--module', '--routes=download-browser\routes.mjs', '--wait=60000', 'download-browser\page.js') -Windowed)) { break rounds }
        }
      }
    }

    'webkit-pw' {
      # headless WebKit through playwright-core, as macOS download-browser/pass-extra-webkit.sh and pass-extra-webkit2.sh
      $OD = Join-Path $W 'download-browser\out'
      Write-PassLog "WebKit: $WKDIR; playwright-core: $env:PLAYWRIGHT_CORE"
      foreach ($n in 1..3) {
        foreach ($s in '256M', '1G') {
          foreach ($v in 'download-attr', 'download-attr-blocked') {
            [void](Invoke-WebKit "$OD\win-dl-webkit-$v-$s-$n" @{ DLB_CASE = '{"variant":"' + $v + '","size":"' + $s + '","rate":0,"extra":""}' } @($WKRUN))
          }
        }
        foreach ($v in 'arrayBuffer', 'reader-discard') {
          $case = '{"variant":"' + $v + '","size":"256M","rate":0,"extra":""}'
          [void](Invoke-WebKit "$OD\win-tls-webkit-https-$v-256M-$n" @{ DLB_CASE = $case } @($WKRUN, '--https'))
          [void](Invoke-WebKit "$OD\win-tls-webkit-http-$v-256M-$n" @{ DLB_CASE = $case } @($WKRUN))
        }
      }
    }

    'cleanup' {
      $left = docker ps -a --filter 'name=r1203-t106-' --format '{{.Names}}'
      if ($left) { docker rm -f $left | Out-Null; Write-PassLog "removed containers: $($left -join ', ')" }
      foreach ($d in (Get-ChildItem $env:TEMP -Directory -Filter 'r1203-t106-*' -ErrorAction SilentlyContinue)) { Remove-Item -Recurse -Force $d.FullName -ErrorAction SilentlyContinue }
      Write-PassLog ("brun-* profile folders left in %TEMP%: " + @(Get-ChildItem $env:TEMP -Directory -Filter 'brun-*' -ErrorAction SilentlyContinue).Count)
    }

    default { Write-PassLog "unknown part $p" }
  }
  Write-PassLog "END   $p"
}
