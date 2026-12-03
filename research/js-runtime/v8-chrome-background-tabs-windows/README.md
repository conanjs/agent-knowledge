# Chrome background tabs on Windows: the runner (tracker items T-53 and T-153)

The runner behind the Windows results in `knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md` §6.2 (the bullets "Chrome 158 on Windows 11 x64" and "Chrome 158 on Windows 11 x64, second run"; footnotes `[^lab-windows-chrome]` and `[^lab-windows-chrome-1203]`), which `knowledge/javascript/best-practices/browser-rendering-and-interaction.md` and `measuring-performance.md` summarize. The macOS runner of §6.2 was not kept: this one was written on 2026-12-02 from that section's method text and extended on 2026-12-03. What it does in place of the macOS parts (window placement, the screen check, the renderer readings) is in the details block of the first Windows bullet of §6.2.

The run records are not here: they hold the titles of the top windows on the screen during each run, so they stay in the lab folder outside this repository.

## Versions used

| Item | Run of 2026-12-02 | Run of 2026-12-03 |
|---|---|---|
| Chrome | 158.0.8127.37, as installed | 158.0.8127.89 (Chrome updated itself between the runs) |
| V8 (`Browser.getVersion`) | 15.8.62.31 | 15.8.62.31 |
| Machine | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB, AC power, power plan "Performance", screen 1920 × 1080 at 125 % | the same laptop and settings |
| Node.js | 24.22.1, official `win-x64` build in `%LOCALAPPDATA%\Programs\node-lab\24.22.1\` | the same |
| PowerShell | 7.6 (`pwsh`) | the same |

## Files

| File | What it does |
|---|---|
| `browser-run.mjs` | One run: starts Chrome with a new empty profile, brings the test page into the state of `--mode`, runs one probe, judges the run (VALID, INVALID, NOT RUN) and appends one JSON record to `--out`. Its header lists every mode and option |
| `win32.ps1` | The Win32 half, started by `browser-run.mjs` as `win32.ps1 serve`: the screen check (session lock, input desktop, `LogonUI.exe`, display power state), keep-awake, finding Chrome's windows, topmost and foreground, and the priority class and EcoQoS state of each renderer process |
| `phase2.ps1` | The batch of 2026-12-02 (T-53): twelve probe cases, a front tab hidden later, the 20-second variant in three cases; `-Extra` adds `--no-efficiency-mode` and `location.replace()` loading in a tab behind another tab |
| `phase3.ps1` | The batch of 2026-12-03 (T-153): the navigation case in a focused front tab (four loadings and three one-change variants), a hidden tab shown again, a dedicated and a shared worker |
| `summarize.mjs` | One summary per case (the label without its `#n`) from a `runs.jsonl`; `--runs` also prints each valid run's own line |
| `probes/tier.js` | The probe of §6.2: 60 000 warm-up calls with the status every 5 000, then 200 000 timed calls |
| `probes/tier-after-3000.js` | The same probe started 3 000 ms after the page's script began |
| `probes/tier-long.js` | Batches of 100 000 calls on a 250 ms timer for about 16 s, with the visibility and status per batch (a hidden tab shown again) |
| `probes/front-then-hidden.js` | `f1` warmed up in front, then batches for about 20 s; `f2` first called after the hiding |
| `probes/probe20.js` | The probe, then more batches on a timer for up to 20 s (the 20-second variant) |
| `probes/worker-probe.js`, `probes/sw-probe.js` | The probe inside a dedicated `Worker` and a `SharedWorker`, both from `blob:` URLs |
| `probes/smoke.js` | No timing: checks that the natives syntax works and reports the page state at the start and 4 s later |

## How to run

Run it alone on the machine, with the session unlocked and the display on, and never with an everyday Chrome profile: every run makes its own profile under `profiles\` and deletes it afterwards. The scripts write next to themselves, so run them from a copy of this folder outside the repository (the `.gitignore` here keeps `results\`, `smoke\` and `profiles\` out of git if they are run in place).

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
```

- Chrome is taken from `C:\Program Files\Google\Chrome\Application\chrome.exe`, or from the `CHROME` environment variable; PowerShell from `pwsh` on the `PATH`, or from `PWSH`. The batch scripts run Node.js from `%LOCALAPPDATA%\Programs\node-lab\24.22.1\node.exe` (the `$node` line near their top); `browser-run.mjs` needs a Node.js with the global `WebSocket` (22 or later).
- The window sizes in `browser-run.mjs` (`TEST`, `SIDE`, `COVER`) fit a screen of 1536 × 864 device-independent pixels (1920 × 1080 at 125 %); on another screen the covering window must still cover the test window.
- `browser-run.mjs` exits with 0 for a valid run, 2 for a run marked INVALID, 3 for NOT RUN (session locked or display off before Chrome started), 1 for an error. `T53_FAKE_LOCKED=1` forces the NOT RUN path, to test it.
- The batch scripts repeat an INVALID run at most twice and count every try in the record file; on exit code 3 they wait 30 s and try again, for up to 30 minutes, then stop the batch with exit code 3. While a batch runs, `win32.ps1 keepawake` keeps the display on and the machine awake.
- Each batch writes `results\<yyyyMMdd-HHmmss>\` (`-Smoke`: `smoke\batch-<yyyyMMdd-HHmmss>\`) with `runs.jsonl` (one record per run: the page's state events, the renderer readings, the screen check before and after, the CPU use before the run, the Chrome and V8 versions, the probe's lines), `run.log` (everything printed) and `summary.txt` (`summarize.mjs --runs`).

## When a run counts

- A run counts (VALID) when the page reported the state of its mode when the probe started and when it ended (for example `hidden` for a tab behind another tab, `visible` with the focus for `focused`), and the screen check passed before and after the run.
- For a page reached by a navigation (`--load=replace` or `--load=href`), the start state is the waiting page's: it must have held the state of the mode for the settle time (3 000 ms) and still have it when it navigates. The probe page's own first script must then report the visibility of the mode; its focus is recorded in the record's `probeStart` field, not checked, because on Windows that script read `document.hasFocus()` `false` in every navigated run of 2026-12-03 while the window kept the focus (true again in the page's next script). The deep dive's second Windows bullet gives the numbers and compares this rule with the macOS one.
