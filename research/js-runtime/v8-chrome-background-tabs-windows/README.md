# Chrome background tabs on Windows: the runner (tracker items T-53, T-153 and T-189)

The runner behind the Windows results in `knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md` §6.2 (the bullets "Chrome 158 on Windows 11 x64", "Chrome 158 on Windows 11 x64, second run" and "Chrome 158 on Windows 11 x64, third run"; footnotes `[^lab-windows-chrome]`, `[^lab-windows-chrome-1203]` and `[^lab-windows-chrome-t189]`), which `knowledge/javascript/best-practices/browser-rendering-and-interaction.md` and `measuring-performance.md` summarize. The macOS runner of §6.2 was not kept: this one was written on 2026-12-02 from that section's method text and extended on 2026-12-03, for T-153 and then for T-189 (`phase4.ps1`, section "The T-189 cases" below). What it does in place of the macOS parts (window placement, the screen check, the renderer readings) is in the details block of the first Windows bullet of §6.2.

The run records are here (V's rule on lab evidence, 2026-12-03): `results\` and `smoke\` hold every batch's `runs.jsonl`, `run.log` and `summary.txt` as written, with the local paths and the titles of the top windows on the screen during each run. The T-53 and T-153 records (`results\20261202-200935`, `results\20261203-155402`, `results\20261203-160433`, `results\phase2-console.log`, the three `smoke\batch-…` folders of 2026-12-02 and 2026-12-03 before 20:00, and `smoke\smoke.jsonl`; the T-189 smoke runs are described in the section "The T-189 cases") were copied in unchanged on 2026-12-03 from the lab folder `D:\Company\labs-windows\chrome\`, where they had been kept out of the repository until then. Only the throwaway Chrome profiles stay out (`.gitignore`: `profiles/`); `phase4.ps1 -ProfileRoot` puts them outside the repository.

## Versions used

| Item | Run of 2026-12-02 | Run of 2026-12-03 | T-189 smoke and measurement batches (2026-12-03, evening) |
|---|---|---|---|
| Chrome | 158.0.8127.37, as installed | 158.0.8127.89 (Chrome updated itself between the runs) | 158.0.8127.89 |
| V8 (`Browser.getVersion`) | 15.8.62.31 | 15.8.62.31 | 15.8.62.31 |
| Machine | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB, AC power, power plan "Performance", screen 1920 × 1080 at 125 % | the same laptop and settings | the same |
| Node.js | 24.22.1, official `win-x64` build in `%LOCALAPPDATA%\Programs\node-lab\24.22.1\` | the same | the same |
| PowerShell | 7.6 (`pwsh`) | the same | 7.6.9 |

## Files

| File | What it does |
|---|---|
| `browser-run.mjs` | One run: starts Chrome with a new empty profile, brings the test page into the state of `--mode`, runs one probe, judges the run (VALID, INVALID, NOT RUN) and appends one JSON record to `--out`. Its header lists every mode and option; T-189 added `--nav-to` (another origin or another site), `--gate`, `--gate-chrome`, `--gate-wait` (the Get-Counter CPU gate), `--profile-root`, and the main-thread readings |
| `win32.ps1` | The Win32 half, started by `browser-run.mjs` as `win32.ps1 serve`: the screen check (session lock, input desktop, `LogonUI.exe`, display power state), keep-awake, finding Chrome's windows, topmost and foreground, and the priority class and EcoQoS state of each renderer process; since T-189 also the renderer's main thread (`CrRendererMain`: base and current priority, its own power-throttling setting) and `cpucounter`, the Get-Counter reading |
| `phase2.ps1` | The batch of 2026-12-02 (T-53): twelve probe cases, a front tab hidden later, the 20-second variant in three cases; `-Extra` adds `--no-efficiency-mode` and `location.replace()` loading in a tab behind another tab |
| `phase3.ps1` | The batch of 2026-12-03 (T-153): the navigation case in a focused front tab (four loadings and three one-change variants), a hidden tab shown again, a dedicated and a shared worker |
| `phase4.ps1` | The batch of T-189 (section "The T-189 cases" below): Maglev code hidden and visible, one change at a time, and the navigation case's macOS checks not yet run on Windows; with the Get-Counter CPU gate |
| `analyze-t189.mjs` | Every number of the T-189 write-up, from one `phase4.ps1` batch's `runs.jsonl`: the gate and CPU readings, per run and per case the Maglev and TurboFan batch medians and the spacing, the renderer and main-thread readings, the shown-again ratios, the one-change comparisons and the part B results. `node analyze-t189.mjs results\20261203-221801\runs.jsonl`; its output is kept as `analysis-t189.txt` in that folder |
| `summarize.mjs` | One summary per case (the label without its `#n`) from a `runs.jsonl`; `--runs` also prints each valid run's own line. Since T-189 also the gate readings and, for `tier-long.js` and `tier-long-paced.js` in any mode, one line per visibility state: per run, the median time of the Maglev and of the TurboFan batches (the run's first batch left out) and the median start-to-start spacing; the shown-again line is printed only for `hidden-then-visible` runs. Run on the three T-53 and T-153 result folders, it prints their `summary.txt` unchanged apart from these added lines |
| `probes/tier.js` | The probe of §6.2: 60 000 warm-up calls with the status every 5 000, then 200 000 timed calls |
| `probes/tier-after-3000.js` | The same probe started 3 000 ms after the page's script began |
| `probes/tier-after-0.js`, `probes/tier-after-10000.js` | The same with 0 and 10 000 ms (T-189; the macOS variants, which "differ only in the number") |
| `probes/tier-long.js` | Batches of 100 000 calls on a 250 ms timer for about 16 s, with the visibility and status per batch (a hidden tab shown again) |
| `probes/tier-long-paced.js` | `tier-long.js` with one change (T-189): while the page is visible, the next batch starts 1 000 ms after the last one started, the spacing timer throttling gives `tier-long.js` in a hidden tab (its hidden batches of 2026-12-03 started at 0.0, 1.0, 2.0 … s); while hidden it keeps the 250 ms timer. The macOS `tier-long-1s.js` used `setTimeout(batch, 1000)`: 1 s plus the batch time |
| `probes/front-then-hidden.js` | `f1` warmed up in front, then batches for about 20 s; `f2` first called after the hiding |
| `probes/probe20.js` | The probe, then more batches on a timer for up to 20 s (the 20-second variant) |
| `probes/worker-probe.js`, `probes/sw-probe.js` | The probe inside a dedicated `Worker` and a `SharedWorker`, both from `blob:` URLs |
| `probes/smoke.js` | No timing: checks that the natives syntax works and reports the page state at the start and 4 s later |

## How to run

Run it alone on the machine, with the session unlocked and the display on, and never with an everyday Chrome profile: every run makes its own profile under `profiles\` (or `--profile-root`, `phase4.ps1 -ProfileRoot`) and deletes it afterwards. The scripts write their records next to themselves (`results\`, `smoke\`), which are committed since 2026-12-03; `profiles\` stays out of git if a run leaves one behind.

```powershell
# one run: Chrome started on the probe's page, wait for whole-machine CPU use below 15 % first
& "$env:LOCALAPPDATA\Programs\node-lab\24.22.1\node.exe" .\browser-run.mjs --mode=visible --wait-quiet=15 --label=try --out=.\try.jsonl .\probes\tier.js

# a batch: first the plumbing (each case once, smoke.js in place of tier.js, no CPU wait), then the timing runs
pwsh -NoProfile -File .\phase3.ps1 -Smoke
pwsh -NoProfile -File .\phase3.ps1 -Quiet 15
pwsh -NoProfile -File .\phase3.ps1 -Quiet 15 -Only '^nav b'    # only the cases whose label matches
pwsh -NoProfile -File .\phase2.ps1 -Quiet 15 -Extra

# the 12 runs of 2026-12-02 that had started at 15 % CPU use or more, as run again on 2026-12-03
pwsh -NoProfile -File .\phase2.ps1 -Quiet 15 -Extra -Only '^(tier visible #[145]|tier minimized #3|tier occluded #3|tier unfocused #3|tier hidden-tab #4|probe20 hidden-tab nobg no-timer-throttling #1|tier hidden-tab no-efficiency-mode #[23]|probe20 hidden-tab #3|tier hidden-tab replace #3)$'

# T-189: the smoke batch (one Get-Counter reading per run, no waiting), then the timing runs with the gate
pwsh -NoProfile -File .\phase4.ps1 -Smoke -ProfileRoot D:\Company\labs-windows\round-1203\w6-t189\profiles
pwsh -NoProfile -File .\phase4.ps1 -Gate 20 -GateChrome 15 -Quiet 15 -ProfileRoot D:\Company\labs-windows\round-1203\w6-t189\profiles
pwsh -NoProfile -File .\phase4.ps1 -Gate 20 -GateChrome 15 -Quiet 15 -Only '^t189 ' -ProfileRoot D:\Company\labs-windows\round-1203\w6-t189\profiles   # part A only
```

- Chrome is taken from `C:\Program Files\Google\Chrome\Application\chrome.exe`, or from the `CHROME` environment variable; PowerShell from `pwsh` on the `PATH`, or from `PWSH`. The batch scripts run Node.js from `%LOCALAPPDATA%\Programs\node-lab\24.22.1\node.exe` (the `$node` line near their top); `browser-run.mjs` needs a Node.js with the global `WebSocket` (22 or later).
- The window sizes in `browser-run.mjs` (`TEST`, `SIDE`, `COVER`) fit a screen of 1536 × 864 device-independent pixels (1920 × 1080 at 125 %); on another screen the covering window must still cover the test window.
- `browser-run.mjs` exits with 0 for a valid run, 2 for a run marked INVALID, 3 for NOT RUN (session locked or display off before Chrome started), 4 for NOT RUN because the `--gate` reading stayed at or above its threshold for `--gate-wait` ms (10 minutes by default), 1 for an error. `T53_FAKE_LOCKED=1` forces the NOT RUN path of exit code 3, to test it.
- The CPU gates (T-189). Before Chrome starts, `--gate=<pct>` reads Get-Counter `\Processor(_Total)\% Processor Time` and `\Process(chrome*)\% Processor Time`, two samples 1 s apart (`win32.ps1 cpucounter`), and repeats until the mean of the two `_Total` values is below `pct` and, with `--gate-chrome`, the chrome.exe processes' share of the machine (their sum divided by the 12 logical processors) is below its threshold; every reading is kept in the record's `gate` field. Then T-153's `--wait-quiet` check follows (whole-machine CPU use over 1 s from `os.cpus()`, `cpuBusyBefore`). `phase4.ps1` uses `--gate=20 --gate-chrome=15 --wait-quiet=15` by default; `-Smoke` takes one reading per run and does not wait.
- The batch scripts repeat an INVALID run at most twice and count every try in the record file; on exit code 3 they wait 30 s and try again, for up to 30 minutes, then stop the batch with exit code 3; `phase4.ps1` tries a run refused with exit code 4 again at most twice, then stops the batch with exit code 4. While a batch runs, `win32.ps1 keepawake` keeps the display on and the machine awake; it does not stop a screen saver (Microsoft's page on `SetThreadExecutionState` says so), and none was set on this machine on 2026-12-03.
- Each batch writes `results\<yyyyMMdd-HHmmss>\` (`-Smoke`: `smoke\batch-<yyyyMMdd-HHmmss>\`) with `runs.jsonl` (one record per run: the page's state events, the renderer readings, the screen check before and after, the CPU use before the run, the Chrome and V8 versions, the probe's lines), `run.log` (everything printed) and `summary.txt` (`summarize.mjs --runs`).

## The T-189 cases (`phase4.ps1`)

The question (tracker item T-189): in T-153's `tier-long.js` runs (`results\20261203-160433`, label `shown-again`) the same Maglev code took a median of 53.2 to 57.9 ms per 100 000 calls while its tab was hidden and 25.8 to 36.9 ms after the tab was shown. Three things changed together at the showing: the batch spacing (1.0 s start to start while hidden, through timer throttling, against 0.3 s visible), the renderer process (idle priority class with EcoQoS on, then the normal class with EcoQoS unset) and V8's efficiency mode (on while hidden). Part A changes one at a time; part B runs the macOS checks of the navigation case that Windows had not run. Three runs per case, the cases of each part interleaved (all of part A for run 1, then for run 2, …). Minutes are estimates from the T-153 run lengths and the smoke batch, plus about 3 s per run for the Get-Counter reading, and leave out any wait for the gate.

| Part A case (label `t189 …`) | Probe and mode | Flags | Spacing / renderer / V8 efficiency mode | Minutes for 3 runs |
|---|---|---|---|---|
| `hidden` (T-189 (a), T-153's hidden tab) | `tier-long.js`, tab behind another tab | none | 1 s (throttled) / idle, EcoQoS on / on | 1.4 |
| `hidden eff` | the same | `--js-flags=--efficiency-mode` | 1 s / idle, EcoQoS on / on (forced) | 1.4 |
| `visible eff paced` (T-189 (b)) | `tier-long-paced.js`, focused front tab | `--js-flags=--efficiency-mode` | 1 s / normal, unset / on (forced) | 1.4 |
| `visible eff 250ms` | `tier-long.js`, focused front tab | `--js-flags=--efficiency-mode` | 0.25 s / normal, unset / on (forced) | 1.4 |
| `hidden nobg eff` (T-189 (c)) | `tier-long.js`, tab behind another tab | `--disable-renderer-backgrounding`, `--js-flags=--efficiency-mode` | 1 s / normal, unset / on (forced) | 1.4 |
| `hidden no-ecoqos` | the same | `--disable-features=UseEcoQoSForBackgroundProcess` | 1 s / idle, EcoQoS not set / on | 1.4 |
| `hidden no-timer-throttling` | the same | `--disable-background-timer-throttling` | 0.25 s / idle, EcoQoS on / on | 1.4 |
| `hidden no-eff` (control: TurboFan code) | the same | `--js-flags=--no-efficiency-mode` | 1 s / idle, EcoQoS on / off | 1.4 |
| `shown-again` (T-153's case, same day) | `tier-long.js`, hidden, shown after 6 000 ms | none | 1 s then 0.25 s / idle, on then normal / on then off | 1.4 |
| `shown-again paced eff` | `tier-long-paced.js`, the same | `--js-flags=--efficiency-mode` | 1 s then 1 s / idle, on then normal / on (forced) | 1.4 |

Every part A run samples the renderer every 2 s (`--sample=2000`) and reads its main thread at `ready`, `shown+1s` and `end`. The spacing column is what the flags are meant to give; the record's batch times show the spacing each run got. A `shown-again paced` case without the flag was dropped after the smoke batch of 2026-12-03: its visible batches reached TurboFan code 1 s after the showing (batch 9), so only one visible batch ran Maglev code; with the flag the code stays Maglev, and the showing changes only the renderer and the page's visibility.

| Part B case | Probe and mode | macOS counterpart (deep dive §6.2, bullet "A page reached by a same-site navigation") | Minutes for 3 runs |
|---|---|---|---|
| `nav a focused insert`, `nav b focused replace` | `tier.js`, focused front tab, inserted / after `location.replace()` | the same-batch controls (a) and (b) | 0.5 each |
| `nav b timer-0`, `nav b timer-10000` | `tier-after-0.js`, `tier-after-10000.js` after `location.replace()` | the probe from a 0 and a 10 000 ms timer | 0.5 and 1.0 |
| `nav b cross-origin` | `tier.js` after `location.replace()` to `http://127.0.0.1:<second port>/page` (`--nav-to=origin`) | another origin, the same site | 0.5 |
| `nav b cross-site` | the same to `http://localhost:<second port>/page` (`--nav-to=site`) | another site | 0.5 |
| `nav b probe20` | `probe20.js` after `location.replace()` | the 20-second variant | 1.6 |
| `worker hidden-tab replace`, `shared-worker hidden-tab replace` | `worker-probe.js`, `sw-probe.js`, tab behind another tab, after `location.replace()` | the hidden workers, created by a navigated page's first script | 0.6 each |
| `worker focused replace`, `shared-worker focused replace` | the same in the focused front tab | open on macOS: does the navigation effect reach a worker's own isolate? | 0.5 each |

Total: part A about 14 minutes, part B about 7.5 minutes, so about 22 minutes plus any gate waits.

The smoke runs of 2026-12-03 (20:10 to 20:19 local time, UTC+7; the machine was shared with other agents and Get-Counter read 19.4 to 63.6 % before the runs, so none of their times is a result): `smoke\pre-20261203-201001` is one cross-site run started by hand before the batch; `smoke\batch-20261203-201021` is `phase4.ps1 -Smoke` (every case once; `console.log` is the batch's console); `smoke\batch-20261203-201902` is the `shown-again paced eff` case added after it. What they checked, one run each: all 22 cases ended VALID, one after a retry (`nav b timer-10000`: the window had lost the focus at the end of the first try); `--efficiency-mode` kept the visible tab's code at `25` in every batch; `--disable-renderer-backgrounding` gave the hidden renderer the normal class with EcoQoS unset; `--disable-features=UseEcoQoSForBackgroundProcess` gave the idle class with EcoQoS not set; `--disable-background-timer-throttling` spaced the hidden batches 0.4 s apart instead of 1.0 s; `tier-long-paced.js` ran 1.0 s apart while visible; the main thread read base priority 5 in the idle class and 9 in the normal class, and its own power throttling `default` (not set) in both; `--nav-to=origin` and `site` navigated to the second server (another origin kept the waiting page's renderer, another site got a new one); Get-Counter took 2.6 to 3.0 s per reading.

What the cases rely on, read in the sources on 2026-12-03:

- `Process::SetPriority` sets EcoQoS only while the feature `kUseEcoQoSForBackgroundProcess` is enabled (`BASE_FEATURE(kUseEcoQoSForBackgroundProcess, FEATURE_ENABLED_BY_DEFAULT)`): `kUserBlocking` gets EcoQoS unset, every other priority EcoQoS on; the priority class (`IDLE_PRIORITY_CLASS` for `kBestEffort`) is set either way. Source: `base/process/process_win.cc` at tag 158.0.8127.89 (<https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.89/base/process/process_win.cc>). A two-argument `BASE_FEATURE` takes its name from the identifier without the `k` (`BASE_FEATURE(kMyFeature, "MyFeature", …)` is the stated equivalent), so the switch is `--disable-features=UseEcoQoSForBackgroundProcess`: `base/feature.h` at the same tag. In that file no feature changes the idle class of `kBestEffort`; a switch elsewhere that keeps a hidden renderer above `kBestEffort` while it is still told it is hidden was not searched for. `--disable-renderer-backgrounding` keeps "a foreground priority at the OS level", and "renderers are never told that they are backgrounded or hidden" (`content/public/common/content_switches.cc` at tag 158.0.8127.89, read on the GitHub mirror <https://github.com/chromium/chromium/blob/158.0.8127.89/content/public/common/content_switches.cc>), which is why `hidden nobg eff` forces V8's efficiency mode with its own flag.
- Thread level: `base/threading/platform_thread_win.cc` at tag 158.0.8127.89 requests EcoQoS for the thread types `kBackground` and `kUtility` only, and sets `ControlMask` 0 (the system decides) for `kDefault`, `kPresentation`, `kAudioProcessing` and `kRealtimeAudio`; `kPresentation` is `THREAD_PRIORITY_ABOVE_NORMAL`. The main-thread readings show which of these the renderer's main thread had in each state.
- V8 15.8.62.31, `src/flags/flag-definitions.h` (<https://github.com/v8/v8/blob/15.8.62.31/src/flags/flag-definitions.h>): `DEFINE_MAYBE_BOOL(efficiency_mode, "Forces efficiency mode on or off, disregarding any dynamic signals. Efficiency mode is optimized for situations with no latency requirements and uses fewer threads.")`, so `--efficiency-mode` gives a visible renderer V8's hidden-tab mode, and `--no-efficiency-mode` takes it from a hidden one; `--efficiency-mode-delay-turbofan-multiply` defaults to 3 and `--efficiency-mode-disable-turbofan` to false.

### The measurement batch: `results\20261203-221801`

Run on 2026-12-03 from 22:18:01 to 22:38:34 local time (UTC+7; 15:18 to 15:38 UTC) with the command of "How to run" (`-Gate 20 -GateChrome 15 -Quiet 15`), no other agent on the machine, V at the machine with the screen unlocked, Docker Desktop's Linux VM running but idle. Files: `runs.jsonl`, `run.log` and `summary.txt` as the runner wrote them; `console.log`, the batch's console (copied from `D:\Company\labs-windows\round-1203\w6-t189\measure-console.log`); `analysis-t189.txt`, the output of `analyze-t189.mjs`. Every figure below is from `analysis-t189.txt`.

- 63 runs, 3 per case, all VALID on the first try (none repeated, none refused); the screen check passed before and after all 63. The batch took about 20.5 minutes, against the 22 estimated above.
- The gate: the last Get-Counter reading before each run was 4.5 to 16.2 % for the whole machine (median 8.2 %) and 0.0 % for chrome.exe; one run waited (`t189 visible eff 250ms #1`: 39.8 %, then 11.9 %, 4.9 s in all). T-153's `os.cpus()` check then read 6.1 to 14.6 % (median 10.8 %); 10 runs waited 1.0 to 6.2 s for it.
- Part A (per run, the median of the Maglev batches, the run's first batch left out, in ms per 100 000 calls): with V8's efficiency mode on, forced by `--efficiency-mode` or turned on by the hiding, every case and state ran 51.7 to 67.3 ms (30 run medians), hidden or visible, idle or normal class, EcoQoS on or not set, batches 1 s or 0.3 s apart; the visible part of `shown-again`, the only Maglev code with efficiency mode off, ran 26.7 to 31.0 ms, as fast as TurboFan code (26.0 to 29.4 ms hidden with `--no-efficiency-mode`). Hidden over visible per run: `shown-again` 1.83 to 1.97, `shown-again paced eff` 0.94 to 1.02.
- Part B: `nav b timer-0`, `nav b cross-origin` and `nav b cross-site` stayed Maglev code in 3 of 3 each; `nav b timer-10000` reached TurboFan code in 3 of 3; `nav b probe20`'s inline probe stayed Maglev code in 3 of 3 and all 392 to 396 later batches read `41`; the workers after `location.replace()` ran Maglev code in the hidden tab (3 of 3 each) and TurboFan code in the focused front tab (3 of 3 each). The cross-site runs' test renderer was not among the renderers read before the navigation.

What the readings mean is written up in the deep dive §6.2, bullet "Chrome 158 on Windows 11 x64, third run".

## When a run counts

- A run counts (VALID) when the page reported the state of its mode when the probe started and when it ended (for example `hidden` for a tab behind another tab, `visible` with the focus for `focused`), and the screen check passed before and after the run.
- For a page reached by a navigation (`--load=replace` or `--load=href`), the start state is the waiting page's: it must have held the state of the mode for the settle time (3 000 ms) and still have it when it navigates. The probe page's own first script must then report the visibility of the mode; its focus is recorded in the record's `probeStart` field, not checked, because on Windows that script read `document.hasFocus()` `false` in every navigated run of 2026-12-03 while the window kept the focus (true again in the page's next script). The deep dive's second Windows bullet gives the numbers and compares this rule with the macOS one.
