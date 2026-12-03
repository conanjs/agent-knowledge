# Windows x64 results of the event-loop-blocking lab (tracker T-168)

Run on 2026-12-03 (timing runs 14:17 to 15:28 local time) by a Claude Code session on a Windows 11 x64 PC, following `../WINDOWS.md`.
WebKit followed the same evening, 18:23 to 18:47, on the same PC (§9).
Windowed Chrome, Edge and Firefox, page extras and native server extras followed on 2026-12-04, 00:33 to 00:51, one run per case (§10).
The macOS run (Apple M2, same day) is the baseline: its values are quoted from the two deep dives in
`knowledge/js-runtime/event-loop-blocking/` and stand beside the Windows values, never replaced by them. Native results are
labelled "Windows 11 x64 native (Smart App Control off)"; container results name the image and its digest.

## 1. Builds and versions

| Item | Windows run | macOS baseline (for comparison) |
|---|---|---|
| Machine | Windows 11 Pro 10.0.26300 x64; Intel Core i7-10750H 2.60 GHz, 6 cores / 12 logical CPUs (AVX2), 31.8 GB, AC power; Smart App Control off | Apple M2, macOS 26.1, 8 cores |
| Node.js (native) | 24.22.1 for every timing case; 22.23.4 and 25.7.0 only in `api-matrix.mjs` (official zips in `%LOCALAPPDATA%\Programs\node-lab\<version>\`) | 22.23.4 / 24.22.1 / 25.7.0 |
| Bun (native) | 1.4.5+a7733435c (Scoop; the real binary `%USERPROFILE%\scoop\apps\bun\1.4.5\bun.exe`, not the shim) | only in containers |
| Deno (native) | 2.9.8 (V8 15.0.245.2), `%LOCALAPPDATA%\Programs\deno-lab\2.9.8\deno.exe`, downloaded for this run (§3); `DENO_NO_UPDATE_CHECK=1`, `DENO_DIR=%TEMP%\r1203-t106-deno-dir` | only in containers |
| Browsers (headless) | Chrome 158.0.8127.89, Edge 158.0.4370.45, Firefox 161.0 | Chrome 158.0.8127.108, Edge 158.0.4370.45, Firefox 161.0.1, WebKit build 2311 |
| WebKit (§9; visible window, and headless through Playwright) | Playwright's WebKit build 2311 for Windows (playwright-core 1.61.1's `browsers.json`: revision 2311, `browserVersion` 26.5); its executables carry no version resource, so no WebKit version number could be read | build 2311, WebKit 625.1.21 |
| Containers | Docker Desktop 4.96.3 (244472), Engine 29.9.2, WSL 3.0.5.0, kernel 6.18.58.1-microsoft-standard-WSL2, 12 vCPUs, 16,658,472,960 bytes of memory, clocksource `hyperv_clocksource_tsc_page`, timerslack 50,000 ns (read in the Node.js and Bun images; the Deno image got `PermissionDenied`), linux/amd64 | OrbStack Linux VM, 8 vCPUs, 8 GB, linux/arm64 |
| Images (linux/amd64) | `node:24.22.1-bookworm-slim` `sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`; `oven/bun:1.4.5` `sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18`; `denoland/deno:alpine-2.9.8` `sha256:75749604f68aea01d39bead15fd1c86343639e44eb8c58ab051da8a924799d01`; `r1203-t106-tc:local` `sha256:c0eca5720268577651464dd60b4c65e3fadb139cad87541c4716ce4ee32bd977` (from `alpine:latest` `sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf`) | same tags (arm64) |
| Node.js internals | V8 13.6.233.17-node.58, libuv 1.52.1 (24.22.1); libuv 1.51.0 in 22.23.4 and 25.7.0 | same builds |

WSL2 is itself a Hyper-V virtual machine: the container numbers come from a second VM, not from bare-metal Linux, exactly
as the macOS container numbers came from the OrbStack VM.

## 2. Method: what differs from the macOS run

- **CPU gate instead of the load gate.** Windows has no load average. Before every timing run `tools/quiet.ps1` sampled
  `Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 2 -MaxSamples 1` (the 2-second average over all 12
  logical CPUs) back to back until a sample was below 20 %, for up to 45 s, up to 3 tries; a run that still started above
  the gate would be marked BUSY. The CPU value before and after each run is in `<case>.load` and in `pass.log`.
- **One run at a time, 3 runs per timing case**: the 389 runs are 126 cases run 3 times and 11 run once (`api-matrix`
  for Node.js 22, 24 and 25, and the 8 browser `support` runs, which check API presence and clock steps, not time);
  interleaved (run 1 of every case, then run 2, then run 3), exactly the
  commands in `pass.ps1`. Case names are the macOS names with a `win-` prefix: `h22`/`h24`/`h25` and `-h` are native on the
  Windows host, `c24` and `-c` are containers, `win-c-` and `win-shaped-` are container download cases.
- **Native servers bind `127.0.0.1` only** (`download-server/server.mjs`, the client's cheap endpoint in
  `windows/download-server/client.mjs`, the browser runners' page servers); the runners reach the DevTools and WebDriver BiDi ports at `127.0.0.1`, with the browsers' default listen
  address unchanged. No firewall, registry or certificate setting was changed.
- **Per-thread CPU natively.** `WINDOWS.md` expected only process CPU on native Windows. `process.threadCpuUsage()` turned
  out to be per-thread in all three runtimes (`tools/thread-cpu-check.mjs`: a worker spins 500 ms while the main thread
  sleeps): main thread 15 / 0 / 16 ms of 562 / 515 / 563 ms process CPU in Node.js / Bun / Deno, and 297 / 296 / 297 ms of
  297 ms when the main thread spins 300 ms. `windows/download-server/client.mjs` therefore reports main-thread CPU and
  "other threads" (process minus main); per named thread is available only in containers (`/proc/self/task`), where both
  methods agree (for example Node.js `fetch` + `arrayBuffer()`: main 898–1013 ms by `threadCpuUsage`, 900–1020 ms by `/proc`).
- **Download sizes.** The server download cases use 256 MiB (and the 100 MB JSON payload of `prepare.mjs`). The macOS
  streaming table used 1 GiB, so compare MB/s and gaps, not totals. The macOS server download numbers came from Linux
  containers (OrbStack); the like-for-like comparison is the Windows container rows (WSL2), and the native rows are new.
- **Containers for downloads.** As on macOS, each case is one container (`--network none`) running server, pinger and
  client; in the Bun and Deno images the server and pinger run on the Node.js 24.22.1 binary copied from the Node.js image
  into the git-ignored `download-server/data/node-bin/` (with `libstdc++.so.6` copied as a plain file because
  `docker cp -L` failed on Docker Desktop; Deno's Alpine image runs it with its bundled glibc).
- **Shaped network (Q4).** One container (`r1203-t106-ns`, `--cap-add NET_ADMIN`, image `r1203-t106-tc:local`) holds the
  network namespace; `tc qdisc add dev lo root netem delay 25ms loss 1%`; every case joins it with
  `--network container:r1203-t106-ns`. The delay applies per packet on loopback, so a request and its reply each wait 25 ms.
- **Ported tools** (copies in `windows/tools/`, the shared tools are unchanged): `browser-run.mjs` (Windows browser paths;
  `screenLocked()` looks for `LogonUI.exe`, and the lock and invalid-run guard apply only to non-headless runs, which were
  not run until the WebKit part of §9, whose visible windows exercised them; Firefox gets `-wait-for-browser`; the browser is stopped with `taskkill /T /F` plus a sweep for processes whose
  command line names the profile folder, then the profile is removed with retries), `input-run.mjs` (the same changes for
  the trusted-input runner), `run-case.mjs` (native counterpart of `download-server/run-case.sh`), `quiet.ps1` (the CPU
  gate), `thread-cpu-check.mjs`, `summarize.mjs`, `tc.Dockerfile`. `windows/node/elu-calibrate.mjs` replaces the macOS
  `spawnSync('sleep', ['1'])` case with `spawnSync(node, ['-e', 'setTimeout(() => {}, 1000)'])` (Windows has no `sleep`);
  `windows/download-server/client.mjs` adds the `threadCpuUsage` split.
- **Browsers:** headless only, throwaway profiles in `%TEMP%` (each removed after its run; `pass.log` counts leftovers), the
  same Chromium flags as macOS (`--disable-renderer-backgrounding --disable-background-timer-throttling
  --disable-backgrounding-occluded-windows`), Firefox with `privacy.reduceTimerPrecision` off as on macOS.
- **WebKit** (§9) is the exception: it ran in a visible window, as on macOS, and headless through Playwright's launcher only
  for the 8 cases macOS also ran that way; `pass.ps1` parts `webkit` and `webkit-pw`, the same CPU gate, plus a screen check.

## 3. Downloads (approved by V in chat on 2026-12-03)

| What | Source | Version | Integrity |
|---|---|---|---|
| Deno for Windows x64 (`deno-x86_64-pc-windows-msvc.zip`, 42,917,472 bytes), unzipped to `%LOCALAPPDATA%\Programs\deno-lab\2.9.8\`; PATH not changed | `https://github.com/denoland/deno/releases/download/v2.9.8/deno-x86_64-pc-windows-msvc.zip` (official release) | 2.9.8 | SHA-256 `CBA84B26E0DF5AE7F74FC66B86A95B866872A86292EBD84FA1E959927EDD93BF`, equal to the published `deno-x86_64-pc-windows-msvc.zip.sha256sum` |
| Image `denoland/deno:alpine-2.9.8` | Docker Hub, the vendor's official image | 2.9.8 | digest `sha256:75749604f68aea01d39bead15fd1c86343639e44eb8c58ab051da8a924799d01` |
| `iproute2-tc` in the local image `r1203-t106-tc:local` (`tools/tc.Dockerfile`: `FROM alpine` + `apk add --no-cache iproute2-tc`; `alpine:latest` was already present) | Alpine package repository through `apk` | 7.0.0-r0 | no hash checked by hand (no per-package hash is published for comparison); `apk` ran with its default settings, so its own repository-signature check was not turned off |

Nothing else was downloaded or installed for the parts above, 14:17 to 15:28 (no Playwright, no other image, runtime or
browser). For the WebKit part (§9), V approved installing Playwright on 2026-12-03, and these were in place, in a lab folder
outside the repository, from 18:11–18:12 (file times), before that part started; the install commands are not recorded here:

| What | Source | Version | Integrity |
|---|---|---|---|
| npm package `playwright-core` (no other package) | `https://registry.npmjs.org/playwright-core/-/playwright-core-1.61.1.tgz` (the npm registry) | 1.61.1 | `package-lock.json` records `sha512-h7Qlt6m4REp25qvIdvbDtVmD4LqVXfpRxhORv9L0jzETM05p4fuPJ3dKyuSXQxDSbXnmS79HAgi9589lGSpLkg==` |
| Playwright's browser folder `ms-playwright\` with `webkit-2311\` (and the helpers `ffmpeg-1011\` and `winldd-1007\`) | Playwright's own browser builds | WebKit build 2311 | no hash checked by hand; the folder holds Playwright's `INSTALLATION_COMPLETE` marker |

No certificate was installed: the HTTPS cases of §9 used the lab's throwaway self-signed loopback certificate (§9.1).

## 4. Summary

- **Native Windows sleeps in 15.5 ms steps (Node.js, Deno).** `setTimeout(fn, 1)` to `setTimeout(fn, 10)` and even
  `Atomics.wait(0.1 ms)` all slept 15.4 to 15.6 ms (p50), against 1.3 ms for Node.js on macOS. Bun is the exception at
  1.552–1.583 ms for 0 and 1 ms timers (`Atomics.wait(1)` 1.001 ms). A Node.js or Deno heartbeat or delay histogram on Windows therefore reports a block
  as the block plus 0 to about 16 ms, and cannot separate blocks under about 16 ms from noise.
- **Native Node.js downloads turn the loop only every ~25 ms.** While a 256 MiB `node:http` body streamed at 625–637 MB/s,
  the heartbeat's median gap was 23–26 ms and a cheap endpoint's median wait 24.8–27.6 ms (macOS, container: worst 4.0–6.6 ms).
  libuv 1.52.1's Windows loop handles up to 8 rounds of completed requests after each poll and one more before the next
  poll, so 8 or 9 rounds between two timer runs, each TCP read completion reading up to 32 × 64 KiB (source quoted in
  §5.1); that is 16–18 MiB per turn, about 26–30 ms at this rate.
  The match is arithmetic, not a measurement of the batches.
- **WSL2 containers: timer floor about 1.1 ms, not 3 ms.** Node.js, Bun and `Atomics.wait` 1.08–1.14 ms; Deno's
  `setTimeout` 2.13–2.17 ms (macOS/OrbStack: about 3 ms for all).
- **The verdicts of the macOS run hold.** Bun `fetch` keeps the main thread free (main-thread CPU 0–15 ms for a 256 MiB
  `arrayBuffer()`), Deno reads on its main thread, Node.js delivers every chunk on its main thread, the end-of-body
  `json()` parse blocks in every runtime (528–808 ms natively for 100 MB), Chrome and Edge pay `arrayBuffer()`'s final copy
  on the page's main thread, Firefox does not, and a page blocked for 1000 ms stops its own `fetch` download in all three
  browsers. This CPU took 1.8–2.6 times as long as the M2 to parse and clone (ratio of the range midpoints of the end-cost
  steps), so compare ratios, not milliseconds.
- **Shaped network (25 ms per packet, 1 % loss):** 16–32 MB/s; the streaming gaps stay small (2.2–10.7 ms, apart from
  Deno's 36 ms worker start), the end-of-body work does not shrink (Node.js `arrayBuffer()` 430–450 ms at the end, `json()`
  596–960 ms), and the cheap endpoint's worst waits of about 300–400 ms come from the network: they appeared in every
  runtime, also when the main thread was free.
- **No run was BUSY**: all 389 runs (§2) started below the 20 % CPU gate on the first try (before: 4.7–19.9 %).
- **WebKit (§9, 87 more runs, all on the first try at 5.1–18.1 %) sees the page through a 15.6 ms tick, likely Windows'
  default timer resolution (§9.4).** Its heartbeat idled at 16 ms (8 ms on macOS) and read every calibration block 1 to
  31 ms longer than it was, a 20 ms block as 32–47 ms; its
  `setTimeout(0)` chunks took 772–778 ms for 250 ms of work (macOS 599–600). The macOS WebKit verdicts held: a page blocked for 1000 ms
  did not stop its own `fetch` download, a worker's download still waited for the page's main thread, and a busy worker
  left the page's heartbeat at its floor. Not explained: gzip `arrayBuffer()` stalled the page for 12,975–13,450 ms (macOS
  128), `text()` for 1,652–2,445 ms (macOS 413), `blob()` for 234–261 ms (macOS 65), MessageChannel sent 15,444–15,896
  messages per run (macOS 181,317), and rAF ran at about 60 Hz on the 144 Hz display.

## 5. Results per question

Ranges are min–max over the runs (3 runs per case unless the cell says otherwise); trial counts are in brackets where a
case has several trials per run. macOS values are quoted from the deep dives: "deep dive A" is
`measuring-event-loop-blocking-deep-dive.md`, "deep dive B" is `downloads-and-the-main-thread-deep-dive.md`.

### 5.1 Q1: server runtimes natively on Windows

**Heartbeat floor** (p50 of the idle gap, ms; `node/timer-floor.mjs` for the first row, `bun-deno/timer-floor.mjs` for the others):

| Environment | `setTimeout(fn, 1)` chain | `setTimeout(fn, 0)` | `Atomics.wait(1 ms)` | `setTimeout(fn, 10)` | `setImmediate` / `MessageChannel` turn | macOS baseline (deep dive A, floors table) |
|---|---|---|---|---|---|---|
| Node.js 24.22.1, Windows native | 15.514–15.539 (`setTimeout(2)` 15.49–15.572, `(5)` 15.563–15.576) | — | 15.523–15.566 (`Atomics.wait(0.1)` 15.514–15.519, `(10)` 15.501–15.517) | 15.535–15.568 | `setImmediate` 2.7–3.6 µs per iteration | Node.js, macOS: 1.30–1.31 / — / 1.52 / 12.08–12.10 |
| Node.js 24.22.1, Windows native (`bun-deno` script) | 15.467–15.545 | 15.511–15.539 | 15.47–15.519 | 15.509–15.577 | 0.003–0.004 / 0.003–0.007 ms | — |
| Bun 1.4.5, Windows native | 1.556–1.583 | 1.552–1.579 | 1.001–1.002 | 10.997–11.053 | 0.002 / 0.001–0.002 ms | Bun, Linux container: 2.987–2.997 / — / 2.984–2.999 / 13.05–13.39 |
| Deno 2.9.8, Windows native | 15.492–15.548 | 15.463–15.541 | 15.386–15.576 | 15.533–15.569 | 0.003–0.007 / 0.007–0.012 ms | Deno, Linux container: 2.985–3.004 / — / 2.976–2.997 / 13.37–13.56 |

- Node.js and Deno sleep in steps of about 15.5 ms whatever they ask for, including `Atomics.wait`, which involves no event
  loop: the floor is the operating system's sleep granularity on this machine, not the runtimes' loops. The usual Windows
  default timer interval of 15.625 ms would explain it; that figure was not checked against Microsoft documentation here
  (unconfirmed). Bun's process sleeps in about 1 ms steps; why (for example a raised system timer resolution) was not traced
  in Bun's source.
- `monitorEventLoopDelay` default (`api-matrix.mjs`): p50 15.557 / 15.573 / 15.606 ms in Node.js 22.23.4 / 24.22.1 / 25.7.0.
  `samplePerIteration` was accepted by all three and honoured only by 24.22.1 (1 sample in 300 ms against 18).

**Node.js calibration** (block B in ms; values are the per-trial maximum; 15 trials per histogram cell and 9 per heartbeat
cell over 3 runs; Windows native h24 / Windows WSL2 container c24; macOS from deep dive A §4 as container / macOS):

| Meter | Idle p50 | B = 5 | B = 20 | B = 50 | B = 100 | B = 250 |
|---|---|---|---|---|---|---|
| Histogram R = 1, Windows native | 15.48–15.54 | 15.5–21.2 | 20.1–36.1 | 50.1–50.2 | 100.1–115.7 | 250.2–265 |
| Histogram R = 1, WSL2 | 1.1 | 6.1–6.5 | 20.1–21.3 | 50.1–51.3 | 100.1–101.3 | 250.1–251.4 |
| Histogram R = 1, macOS (container / macOS) | 3.0 / 1.29 | 5.1–9.3 / 5.1–7.2 | 20.0–24.4 / 20.0–21.4 | not run | 100.1–103.4 / 100.1–101.4 | 250.1–252.4 / 250.1–251.4 |
| Histogram R = 10, Windows native | 15.5–15.54 | 19.7–24.8 | 35.1–36.2 | 65–66.5 | 115.2–116.7 | 264.8–266.2 |
| Histogram R = 10, WSL2 | 10.15–10.17 | 10.3–11.3 | 20.1–28.3 | 50.1–59.3 | 101.2–108.4 | 250.2–259.3 |
| Histogram R = 10, macOS | 13.4–13.9 / 12.0 | 14.1–16.3 / 12.1–14.8 | 20.1–33.7 / 20.1–31.6 | not run | 100.1–112.1 / 101.5–110.2 | 250.1–262.7 / 252.7–261.5 |
| Histogram R = 20, Windows native | 31.08–31.24 | 31.6–36.4 | 31.3–52.6 | 50.1–81.5 | 100.1–131.3 | 250.2–281.8 |
| Histogram R = 20, WSL2 | 20.17 | 20.2–23.2 | 20.4–35.2 | 50.1–67.2 | 100.1–116.3 | 255.3–268.4 |
| Histogram R = 20, macOS | 26.7–27.6 / 22.1 | 27.3–30.1 / 22.1–25.3 | 29.7–46.6 / 22.1–39.9 | not run | 100.1–123.5 / 100.1–119.3 | 250.2–276.3 / 250.3–269.7 |
| Heartbeat 1 ms, Windows native | 15.4–15.55 | 15.8–20.6 | 20.1–35.2 | 50.1–66 | 100.1–100.2 | 250.1 |
| Heartbeat 1 ms, WSL2 | 1.11 | 6.1–6.5 | 20.1–21.4 | 51.1–51.3 | 100.1–101.3 | 250.1–251.3 |
| Heartbeat 1 ms, macOS | 3.0 / 1.30–1.31 | 5.2–7.3 / 5.2–6.8 | 20.1–20.4 / 20.1–21.5 | not run | 100.0–100.1 / 100.0–101.3 | 250.0–250.1 / 250.0–251.4 |
| Heartbeat 10 ms, Windows native | 15.5–15.58 | 19.9–21.6 | 34.8–36 | 65.3–66.1 | 115.2–116.3 | 264.9–266.7 |
| Heartbeat 10 ms, WSL2 | 10.19 | 10.3–14.5 | 21.2–28.2 | 50.1–56.2 | 100.1–108.2 | 250.1–256.3 |
| Heartbeat 10 ms, macOS | 13.4–14.3 / 12.1 | 13.3–15.9 / 12.1–12.7 | 21.4–33.5 / 20.1–30.3 | not run | 103.9–113.5 / 100.0–109.8 | 254.7–262.0 / 251.3–258.9 |

The macOS rule (result = B + 0 to R + the floor) holds with the floor replaced by Windows' 15.5 ms step: natively R = 1 and
R = 10 behave alike (both wait one step), R = 20 waits two steps (idle 31.1–31.2 ms), and a 5 ms block (15.5–21.2 ms) is
indistinguishable from an idle tick (p50 15.5, p99 16.2–16.6 ms). In WSL2 the calibration is tighter than in OrbStack
because the floor is 1.1 ms. The 1 s block was recorded with `max` 1000.3 (native) and 1001.4–1001.9 ms (WSL2), `exceeds` 0.

**ELU** (`windows/node/elu-calibrate.mjs`, Node.js 24.22.1 native, 3 runs): idle 1 s 0.007–0.008 (heartbeat max 16.6–16.9 ms);
100 ms block in 1 s 0.104; 250 ms block 0.25–0.251; `spawnSync` of a Node.js child sleeping 1 s: ELU 1 with 15 ms of CPU
(a blocked wait counts as busy); a `setImmediate` chain of 0.5 ms steps for 1 s: ELU 1, heartbeat max 15.5–16.1 ms (macOS
container: 4.03–5.27); the same 2000 steps queued at once: ELU 1, heartbeat max 1007.1–1008.6 ms (macOS 1004.8–1007.2);
a worker spinning 500 ms of 1 s: worker ELU 0.495–0.497, main 0.

**Bun and Deno heartbeat calibration** (`calib.mjs mode=hb`, gap covering the block in ms, 3 runs; "other" is the largest
remaining gap of the window; macOS columns from deep dive A §4, which ran Bun and Deno in containers only):

| Block | Bun 1 ms, native | Bun 10 ms, native | Deno 1 ms, native | Deno 10 ms, native | Bun 1 ms, WSL2 | Deno 1 ms, WSL2 | Bun 1 ms, macOS container | Deno 1 ms, macOS container |
|---|---|---|---|---|---|---|---|---|
| idle p50 (15 windows) | 1.55–1.57 | 10.96–11.08 | 15.4–15.63 | 15.43–15.68 | 1.09–1.11 | 2.14–2.18 | — | — |
| 5 | 6.7–6.8 | 10.2–11.1 | 5.4–6.0 | 14.9–20.8 | 5.4–6.7 | 5.2–8.5 | 8.27–8.91 | 8.40–9.04 |
| 20 | 20.1–21.6 | 22.9–25.7 | 20.2–35.2 | 20.2–36.2 | 20.4–21.0 | 20.1–22.3 | 20.23–23.92 | 20.20–23.52 |
| 50 | 50.1–51.6 | 52.7–55.0 | 50.2–50.3 | 50.2–66.0 | 50.7–51.9 | 50.2–52.3 | 50.09–53.01 | 50.15–50.35 |
| 100 | 100.1–101.7 | 104.2–105.4 | 100.2–100.4 | 100.2–100.3 | 101.4–102.0 | 100.2 | 100.06–104.10 | 100.19–100.31 |
| 250 | 251.6–252.6 | 254.1–255.7 | 250.2–250.3 | 250.2–250.3 | 250.4–251.4 | 250.2–252.4 | 250.09–253.08 | 250.13–250.37 |
| largest other gap | 2.0–3.1 | 11.4–13.5 | 16–17 | 16–26.2 | 1.3–4.9 | 2.4–3.7 | 4.17–17.16 | 5.65–6.62 |

With a 10 ms interval in WSL2: idle 10.14–10.18 (Bun) and 10.22–10.28 ms (Deno); a 250 ms block read 256.9–257.4 and
253.3–255.3 ms.

**Bun and Deno delay histograms** (`calib.mjs mode=eld`, `max` in ms for the window holding the block, 3 runs; macOS
container values from deep dive A §4):

| Block | Bun R1 / R10 / R20, native | Bun R1 / R10 / R20, WSL2 | Bun R1 / R10 / R20, macOS | Deno R1 / R10 / R20, native | Deno R1 / R10 / R20, WSL2 | Deno R1 / R10 / R20, macOS |
|---|---|---|---|---|---|---|
| 5 | 5.5–5.7 / 1.5–1.6 / 1.4–1.6 | 4.1–4.2 / 1.9–2.8 / 3.8–4.1 | 4.15–4.34 / 4.82–5.34 / 9.02–10.24 | 5.3 / 0–5.3 / 0–0.1 | 0–0.2 / 0 / 0 | 0.02, 0.47, 7.54 / 0.02–0.34 / 0.49–1.27 |
| 20 | 20.1–21.1 / 11.6–15.5 / 14.6–15.3 | 19.1 / 17.1–17.5 / 18.6–19.0 | 19.18–19.19 / 10.20–17.94 / 10.10–14.44 | 20.2–20.4 / 0–20.2 / 0 | 0–20.2 / 0 / 0 | 0.02–0.03 / 0.01–0.15 / 0.01–0.05 |
| 50 | 50.2–50.7 / 43.2–47.2 / 44.6–45.7 | 49–50 / 46.9–47.5 / 48.4–49.0 | 49.06–49.08 / 45.18–47.30 / 30.05–36.76 | 50.2 / 0 / 0 | 0 / 0 / 0 | 0.01–0.03 / 0.01–0.62 / 0.01–0.03 |
| 100 | 100.2–100.7 / 93.1–95.4 / 92.7–93.8 | 99–100 / 97.2–97.7 / 98.4–99.0 | 99.05–99.10 / 90.07–90.11 / 80.12–84.97 | 100.2 / 0–100.2 / 0 | 0–0.1 / 0 / 0 | 0.02, 100.26, 0.03 / 0.01–0.03 / 0.01 |
| 250 | 249.1–250.6 / 240.1–245.6 / 242.8–245.5 | 249.1–250.1 / 246.8–247.9 / 248.5–248.8 | 249.06–249.09 / 240.08–246.24 / 235.61–247.96 | 250.2 / 0–250.2 / 0 | 0–250.2 / 0 / 0 | 0.02–0.40 / 0.01 / 0.01–0.05 |

- Bun's histogram tracks the block minus up to one resolution everywhere, as on macOS.
- Deno's histogram caught (`max` ≥ 0.8 × block) 16 of 36 blocks of 20 ms or more natively (R1 12 of 12, R10 4 of 12, R20
  0 of 12) and 2 of 36 in WSL2, against 1 of 36 on macOS: native Windows makes it less blind at R = 1, not reliable.
- `api-matrix.mjs` (one 100 ms block, R = 10): `max` 97.4–99.2 ms in Bun (macOS 80.09–91.68), 0–100.2 in Deno (macOS
  0.093–0.153), 115.8–116.2 in Node.js (macOS 100.27–112.72); ELU 0 in Bun and Deno (as on macOS), 0.322–0.326 in Node.js;
  `gc` entries 6, 6 and 8 in Node.js's three runs, 0 in Bun and Deno.

**Downloads, natively** (`windows/download-server/client.mjs` through `windows/tools/run-case.mjs`; server and pinger are
Node.js 24.22.1 processes on `127.0.0.1`; 256 MiB unless noted; "endpoint" is the pinger's wait for `GET /ping` on the
measured process, every 10 ms; CPU from `process.threadCpuUsage()` and `process.cpuUsage()`):

| Runtime, case | MB/s | Largest heartbeat gap (ms) | Heartbeat p50 while streaming (idle p50) | Endpoint p50 / worst (ms) | Main thread / other threads CPU (ms) |
|---|---|---|---|---|---|
| Node.js `node:http`, chunks discarded | 625–637 | 32–33.9 | 23.1–26.3 (13.7–14.0) | 24.8–27.6 / 30.3–32.4 | 328–423 / 77–173 (ELU 0.894–0.968) |
| Node.js `fetch` body reader | 493–527 | 41–49.4 | 24.3–32.4 (3.1–14.3) | 31.3–33.5 / 38–54.1 | 469–516 / 203–282 (ELU 0.948–0.975) |
| Node.js `fetch` + `arrayBuffer()` | 427–446 | 126.7–134.3, ending with the body | 28.9–31.2 | 31.1–33.3 / 118.5–125.3 | 548–624 / 326–407 (RSS 841–848 MB) |
| Node.js `fetch` + `json()`, 100 MB | 97–105 | 745.8–808.3 | 9.8–33.1 | 35–38.4 / 762–819.8 | 921–1016 / 297–483 |
| Node.js worker: `fetch` + `arrayBuffer()`, transferred | 386–414 | 16–16.6 | 14–14.3 | 0.7 / 1.1–1.8 | 0–16 / 828–1016 |
| Bun `node:http` | 239–275 | 5.5–11.8 | 1.61–1.62 | 1.1–1.2 / 2.6–6.1 | 94–282 / 0–78 |
| Bun `fetch` body reader | 251–398 | 3.5–6.8 | 1.6–1.61 | 0.9–1 / 1.9–3.5 | 171–281 / 234–250 |
| Bun `fetch` + `arrayBuffer()` | 1,887–2,466 | 2.2–2.8 | 1.78–1.92 | 0.7–1 / 1.1–1.4 | 0–15 / 78–94 (RSS 294 MB) |
| Bun `fetch` + `json()`, 100 MB | 156–175 | 527.6–584.5 | 1.92 | 0.7–1 / 515.4–583.4 | 515–562 / 266–313 |
| Bun worker, transferred | 1,934–2,182 | 2.6–6.0 | — | 0.6–0.8 / 1–1.3 | 0 / 78–125 |
| Deno `node:http` | 608–682 | 14.3–15.5 | 2.38–2.53 | 3.2–35.2 / **164–174.5** | 297–344 / 110–234 |
| Deno `fetch` body reader | 298–365 | 15.8–16.3 | 1.29–1.3 | 1.3–1.5 / 10–15 | 328–359 / 31–64 |
| Deno `fetch` + `arrayBuffer()` | 404–679 | 57.8–63.4, ending with the body | 2.02–2.04 | 1.1–1.3 / 49–55.5 | 219–234 / 0–16 (RSS 327–329 MB) |
| Deno `fetch` + `json()`, 100 MB | 106–119 | 649.7–677.4 | 2.0–3.2 | 0.9–1.1 / 635.3–671 | 703–734 / 126–188 |
| Deno worker, transferred | 813–873 | 38.5–47.2, at the worker's start | — | 0.8–0.9 / 1.3–2.0 | 0–78 / 250–313 |

**The same cases in WSL2 containers** (`--network none`, loopback; the like-for-like rows for the macOS values, which came
from OrbStack containers; thread names from `/proc`):

| Runtime, case | MB/s | Largest gap (ms) | Endpoint worst (ms) | Main / other threads CPU (ms) | macOS container (deep dive B §4) |
|---|---|---|---|---|---|
| Node.js `node:http` | 941–1,199 | 5–6.9 | 5.5–9.9 | 216–273 / 134–157 (V8Worker 120–140); ELU 0.969–0.972 | 1 GiB: 2,114–2,475 MB/s, gap 6.9–13.1, endpoint 4.0–6.6, V8Worker 160–180, ELU 0.967–0.983 |
| Node.js `fetch` reader | 846–857 | 10.6–10.7 | 7.4–13.5 | 309–312 / 225–250 (V8Worker 190–220); ELU 0.988–0.993 | 1 GiB: 1,838–1,921, gap 15.0–19.6, endpoint 4.1–7.7 |
| Node.js `fetch` + `arrayBuffer()` | 263–297 | **424.5–488.5**, ending with the body | 422.9–487.1 | 898–1,013 / 273–288 (V8Worker 260); RSS 869–875 MB | gap 88.1–107.5 at the end, main 270–300, RSS 870–883 |
| Node.js `fetch` + `json()` | 84–95 | 855.4–944.1 | 850.3–943.6 | 1,048–1,189 / 437–513 | 407.2–452.3, endpoint 413.3–445.7 |
| Node.js worker, transferred | 257–300 | 4.6–6.2 | 1–3.1 | 68–73 / 1,155–1,327 (WorkerThread 860–1,020) | 6.6–13.7, main 10–20 |
| Bun `node:http` | 860–937 | 8.4–9.9 | 15–16.3 | 223–245 / 184–206 (HeapHelper 110–140) | 1 GiB: 3,423–3,970, gap 12.0–15.7 |
| Bun `fetch` reader | 1,241–1,281 | 3.6–3.8 | 2.2–2.8 | 100–107 / 139–155 (HTTP Client 80) | 1 GiB: 2,835–3,606, gap 4.5–4.9, HTTP Client 120–160 |
| Bun `fetch` + `arrayBuffer()` | 952–1,563 | 1.6–1.7 | 1–1.3 | 17–22 / 158–272 (HTTP Client 150–260) | 4.4–4.8, main 0–20 |
| Bun `fetch` + `json()` | 143–153 | 581.4–595.5 | 579–593.5 | 577–593 / 353–434 | 238.7–298.3 |
| Bun worker, transferred | 891–1,338 | 1.6–2.1 | 1–1.2 | 14–19 / 197–300 | 4.5–5.2, main 0–10 |
| Deno `node:http` | 886–1,094 | 5.6–6.6 | 17.9–48.6 | 230–280 / 52–57 | 1 GiB: 2,719–2,876, gap 5.4–5.8, endpoint **39.0–44.0** |
| Deno `fetch` reader | 1,532–1,713 | 7.4–12 | 7.3–13.3 | 150–160 / 60–84 (V8 DefaultWorke 60) | 1 GiB: 3,698–4,510, gap 9.3–11.7 |
| Deno `fetch` + `arrayBuffer()` | 974–1,056 | 16–20.1 | 16.1–21.9 | 240–260 / 4–21 | 8.5–11.6, main 80–100 |
| Deno `fetch` + `json()` | 108–118 | 760.6–835.3 | 759.7–834.9 | 820–910 / 260–294 | 355.6–385.2 |
| Deno worker, transferred | 1,096–1,246 | 34–39.3, at the worker's start | 33.1–36 | 20–30 / 217–255 (worker-1 190–210) | 40.7–45.7 at the start, main 10–20 |

Calibration of the download client's own heartbeat and pinger (`variant=calib`, known blocks; native / WSL2): Node.js 5 ms →
6–6.3 / 6.3–6.4, 250 ms → 250.4–250.5 / 250.5–251.3; Bun 5 → 6.8–6.9 / 5.5–6.3, 250 → 251.7–251.8 / 251.2–251.6; Deno
5 → 5.4–5.5 / 5.2–8.5, 250 → 250.3–250.4 / 250.2–252.4; the pinger's worst wait for the 250 ms block 241.9–250.8 ms
(macOS: block + 0.1–5.4 ms, pinger 241.4–249.5).

**End costs timed alone** (`download-server/end-costs.mjs`, no network, native; ms; probe gaps equal the step within
0.04–23.9 ms over all 54 step runs, the 23.9 ms in Node.js's `structuredClone`, run 1: step 1,459.51 ms, gap 1,483.44 ms):

| Step after the last byte | Node.js | Bun | Deno | macOS container: Node.js / Bun / Deno |
|---|---|---|---|---|
| `Buffer.concat` of 4,096 × 64 KiB | 61.6–69.9 | 53.9–55.5 | 58.2–61.5 | 36.4–41.7 / 23.5–26.3 / 49.0–49.2 |
| `new Uint8Array(joined).buffer` | 45.7–48.0 | 48.2–66.7 | 45.9–48.1 | 65.4–71.3 / 29.5–33.3 / 49.0–51.5 |
| `TextDecoder` of 100 MB ASCII | 25.5–27.8 | 21.7–24.6 | 22.2–25.8 | 25.6–31.6 / 20.3–42.9 / 11.7–23.7 |
| `TextDecoder` of 64 MiB random bytes | 889.0–925.6 | 938.4–952.8 | 911.3–938.7 | 720.7–739.3 / 574.2–590.9 / 688.2–699.5 |
| `JSON.parse` of 100 MB | 718.8–777.0 | 544.8–569.4 | 618.6–638.3 | 365.4–406.5 / 205.8–215.4 / 293.1–336.6 |
| `structuredClone` of the parsed array | 1,459.5–1,478.1 | 1,661.2–1,707.2 | 1,404.5–1,463.2 | 746.3–778.8 / 857.6–872.9 / 757.0–864.9 |

Reading Q1:
- **Which thread does the work.** As on macOS: Bun `fetch` reads on another thread (main-thread CPU 0–15 ms for a 256 MiB
  `arrayBuffer()`, HTTP Client 150–260 ms in WSL2); Deno does the network work on its main thread (main 219–234 ms, other
  threads 0–16 ms for the same case); Node.js delivers every chunk to its main thread (ELU 0.89–0.99 while streaming), with
  V8's worker threads (`V8Worker`) taking 120–260 ms in WSL2 in the `node:http`, body-reader and `arrayBuffer()` cases
  (410–480 ms with `json()`, 250–280 ms in the worker case). Bun's and Node.js's `node:http` keep the work on the main thread.
- **Native Node.js streams in ~25 ms turns** (heartbeat p50 23.1–32.4 ms and endpoint p50 24.8–33.5 ms while streaming;
  the endpoint's worst wait in the same cases was 4.0–7.7 ms in the macOS containers and 5.5–13.5 ms in WSL2). In libuv 1.52.1 (the version Node.js 24.22.1 reports),
  `src/win/core.c` runs, per loop turn, one round of `uv__process_reqs(loop);` before polling, one `uv__poll`
  (`OVERLAPPED_ENTRY overlappeds[128];`), then `for (r = 0; r < 8 && loop->pending_reqs_tail != NULL; r++)` rounds of
  `uv__process_reqs`, and `uv__run_timers` only at the end of the turn, so 8 or 9 rounds can run between two timer runs;
  `src/win/tcp.c` reads after each completion with `count = 32;` iterations of
  `handle->alloc_cb((uv_handle_t*) handle, 65536, &buf);` until a short read, and a zero-byte read that succeeds at once
  (`UV_SUCCEEDED_WITHOUT_IOCP(result == 0)`) is queued with `uv__insert_pending_req` without waiting for the completion
  port. Up to 8 or 9 rounds × 32 × 64 KiB = 16–18 MiB per turn at 625–637 MB/s is about 26–30 ms, which matches; the batching
  itself was not observed (no trace). Source read at
  `https://github.com/libuv/libuv/blob/v1.52.1/src/win/core.c` and `.../src/win/tcp.c` on 2026-12-03.
- **End of body.** `arrayBuffer()`: Node.js 126.7–134.3 ms natively at the end (its two copies alone take 107.3–116.7 ms,
  summed per run),
  macOS 88.1–107.5. Bun shows no end gap (2.2–2.8 ms). Deno shows a 57.8–63.4 ms gap ending with the body natively (16–20.1
  in WSL2, 8.5–11.6 on macOS), close to its 58.2–61.5 ms `Buffer.concat`; whether Deno's Windows build concatenates on
  the main thread was not traced. `json()` of 100 MB: 745.8–808.3 (Node.js), 527.6–584.5 (Bun), 649.7–677.4 ms (Deno)
  natively, 1.8–2.1 times the macOS values (ratio of the range midpoints), in line with `JSON.parse` alone (1.9–2.6).
- **Not explained:** the WSL2 container's Node.js `fetch` + `arrayBuffer()` gap of 424.5–488.5 ms (main-thread CPU 898–1,013
  ms for a 904–1,021 ms download), about 3.5 times the native Windows value and about 4.7 times the macOS value (ratios
  of the range midpoints 456.5, 130.5 and 97.8 ms; the range ends give 3.2–3.9 and 3.9–5.5 times); the shaped runs show the same
  (430–450 ms). Loopback throughput is far below macOS's for the same streaming cases: Node.js `node:http` 625–637 MB/s
  natively and 941–1,199 in WSL2 against 2,114–2,475; Bun `fetch` reader 251–398 / 1,241–1,281 against 2,835–3,606; Deno
  `fetch` reader 298–365 / 1,532–1,713 against 3,698–4,510 (macOS over 1 GiB). Why native loopback is slower still was not examined.

### 5.2 Q2: browsers on Windows (headless)

Chrome, Edge and Firefox. WebKit, in a visible window and headless through Playwright, is in §9.

**Support** (`browser/support.js`, 1 run each): Chrome and Edge list 15 entry types (`element, event, first-input,
interaction-contentful-paint, largest-contentful-paint, layout-shift, long-animation-frame, longtask, mark, measure,
navigation, paint, resource, soft-navigation, visibility-state`) and delivered `longtask` (2) and LoAF (3–5) entries;
Firefox lists 8 (`event, first-input, largest-contentful-paint, mark, measure, navigation, paint, resource`): no
`longtask`, no LoAF, as on macOS. `performance.now()` step: Chrome and Edge 0.1 ms, 0.005 ms with cross-origin isolation;
Firefox 0.02 ms with the lab's prefs (`privacy.reduceTimerPrecision` off), and with its default prefs 1 ms without isolation
and 0.02 ms with it (`input-run.mjs --ff-default-prefs`), the same values as macOS (deep dive A §3).

**Floors** (`calib.js`, 3 runs): timer heartbeat idle p50 4.6 ms (Chrome, Edge) and 4.52 ms (Firefox) against 4.5–4.6 and
4.06 on macOS; heartbeat p99 over a run 11–11.4 / 10.6–10.9 / 9.72–9.76 ms (macOS 9.9–10.2 Chrome and Edge, 9.1–14.8
Firefox). The rAF gap p50 was 7.0 / 6.9–7.0 / 6.94 ms, not 16.7: this laptop's display runs at 144 Hz (Win32_VideoController
`CurrentRefreshRate` 144), and headless frames followed it.

**Calibration** (`calib.js`, 3 runs; longtask: runs with an entry and its value; macOS from deep dive A §4, Chrome headless
unless noted):

| Block | `longtask` Chrome / Edge | LoAF `blockingDuration` Chrome / Edge | rAF max gap Chrome / Edge / Firefox | Timer heartbeat max gap Chrome / Edge / Firefox | macOS: `longtask` (Chrome / Edge / Chrome window); LoAF blocking; rAF Chrome; heartbeat Chrome / Firefox |
|---|---|---|---|---|---|
| 20 ms, timer | none / none | no entry | 20.3–26.4 / 21.3–22.3 / 24.5–25.3 | 20.1–20.3 / 20.2–20.4 / 20.1–21.3 | none; no entry; 24.6–27.5; 20.5–20.7 / 20.02–22.64 |
| 50 ms, timer | 1 of 3 / 3 of 3 (50) | 0–0.1 / 0.1–0.2 (an entry in 3 of 3) | 52–55.5 / 50.4–56.1 / 55.1–56.5 | 50.2–50.3 / 50.3–50.6 / 50.2–54.6 | 1 of 3 in all three; 0–0.1; 57.7–62.8; 50.1–50.7 / 52.92–54.12 |
| 100 ms, timer | 3 of 3, 100 | 50–50.1 / 50–50.2 | 102–105.7 / 100.3–106.4 / 102–103 | 100.2 / 100.3–100.5 / 101.6–103.5 | 3 of 3, 100; 50; 100.2–114.7; 100.1–100.3 / 102.54–103.2 |
| 250 ms, timer | 3 of 3, 250 | 200–200.1 / 200.1–200.2 | 250.2–256.8 / 251.5–256.5 / 250.1–250.3 | 250.2–251.3 / 250.3 / 251.1–252.9 | 3 of 3, 250; 200–200.9; 255.8–258.1; 250.1–251 / 251.02–253.46 |
| 50 ms, rAF | 3 of 3 / 3 of 3 | 0–0.2 / 0.1–0.2 | 50.2 / 50.2 / 50.1–50.2 | 50.3–52.1 / 51.9–53.7 / 50.4–53.9 | 2 of 3 / 3 of 3 / 3 of 3; 0–0.2; 50.1–50.2; 50.3–52.8 / 51.26–53.86 |
| 100 ms, rAF | 3 of 3 | 50.1–50.2 / 50–50.2 | 100.2–100.3 / 100.2–100.3 / 100.1–100.3 | 100.4–104.3 / 101.1–103.1 / 102.1–103.2 | 3 of 3; 50.1–50.3; 100.1–100.2; 100.3–104.2 / 102.1–104.04 |
| 50 ms, microtasks | 2 of 3 / 0 of 3 | 0–0.2 / 0–0.1 | 55.8–56.9 / 53.5–55.4 / 51.6–51.7 | 50.2–50.3 / 50.2–50.3 / 50.2–52.6 | 2 of 3 / 2 of 3 / 1 of 3; 0–0.1; 57–60.6; 50.1–50.3 / 50.16–53.44 |
| 100 ms, microtasks | 3 of 3 | 50–50.1 / 50.1 | 101.8–105.7 / 103.9–106.2 / 104.9–106 | 100.3–100.4 / 100.2–100.3 / 101.7–104.5 | 3 of 3; 50–50.1; 109.2–113.6; 100.1–100.4 / 101.48–103.92 |
| about 100 ms of forced layout (block 102.1–106.7 / 101.2–110.8 / 103.5–104.1) | 3 of 3, 102–106 / 101–111 | 59.9–64.3 / 58.6–68.1 | 106.3–112.6 / 102.1–111.8 / 105.3–110.9 | 111.8–115.9 / 110–119.8 / 106.2–109.8 | 3 of 3, 102–103; 54.8–55.5; 103.3–116.9; 105.6–106.4 / 103.28–114.44 |
| 250 ms of 5 ms chunks with `scheduler.yield()` | none | LoAF 100.1–101.8 (Chrome), blocking 0 | 100.5–101.8 / 101.5–104.6 / 30.1–35 | 250.8–252.5 / 250.8–252.6 / 251–255.4 | no long task; heartbeat 251.4–252.5 (Chrome) |
| 250 ms of 5 ms chunks with `setTimeout(0)` | none | none | 10.2–10.9 / 10.8–12.1 / 9.7–10.7 | 11–11.4 / 10.8–11.5 / 9.8–9.9 (the work took 462.8–470.5 ms) | — |

The macOS reading holds: every detector reports blocks of 100 ms and more within a few milliseconds, 20 ms blocks show only
in the heartbeat and rAF, and an exactly-50 ms block gets a `longtask` entry in some runs only (Chrome 6 of 9 over the three
placements, Edge 6 of 9; macOS Chrome 5 of 9).

**A busy worker** (`worker-main.js`, 3 runs): a worker spinning 250 ms left the page's heartbeat at max 6.4–8.1 (Chrome),
6.4–6.5 (Edge), 5.9–6.9 ms (Firefox) while the worker's own heartbeat showed 250.1 / 250–250.2 / 251.6–253.2 ms; the same
spin on the main thread gave 250.8–250.9 / 250.7–250.8 / 252.3–252.7 ms. `new Worker()` returned in 0.1–0.5 ms.

**Event Timing with trusted input** (`windows/tools/input-run.mjs`: DevTools protocol `Input.dispatchMouseEvent` /
`dispatchKeyEvent` in Chrome and Edge, WebDriver BiDi `input.performActions` in Firefox; headless; 3 runs × 2 clicks per
size; `duration` of the handler's own event entry in ms; macOS: 1 run each, deep dive A §4):

| Handler | Chrome | Edge | Firefox | macOS headless Chrome / Edge | macOS headless Firefox |
|---|---|---|---|---|---|
| click, 0 ms | 16 in 3 of 6 clicks, no entry for the others | 16 in 3 of 6 | no entry (6 of 6) | — | — |
| click, 20 ms | 24 (presentation 3.5–3.9) | 24 (3.8–3.9) | 24 (3.5–3.7) | 24 (presentation 3.7–3.9) | 24 |
| click, 50 ms | 56 (presentation 5.5–5.9) | 56 (5.8–5.9) | 48 (−2.9 to −2.3) | 48 (−2.0 to −2.3) | 48 |
| click, 100 ms | 104–112 | 104 | 104 | 104 | 104 |
| click, 250 ms | 248–256 | 256 | 248 | 248 | 248 |
| keydown, 50 / 150 ms | 56 / 152–160 | 56 / 152–168 | 48–56 / 152 | — / 152 (Edge once 168) | — / 152 |
| 2 script clicks (`el.click()`, `dispatchEvent`), 100 ms each | no entry (6 handled) | no entry | no entry | no entry | no entry |
| INP estimate (12 interactions) | 256–264 | 256 | 248 | 256 / 248 | 248 |
| default-threshold observer: shortest entry | 104 | 104 | 152 | — | — |

Input delay was 0–0.8 ms throughout; `interactionCount` 12 in every run; the script clicks, whose handlers saw
`isTrusted: false`, produced no entry in any browser, as on macOS. Firefox's default observer (threshold 104 ms) reported
nothing shorter than 152 ms, so the 100 ms handler's 104 ms entry did not reach it, consistent with Firefox comparing the raw
duration (deep dive A §3). Chrome and Edge rounded the 50 ms handlers to 56 ms (macOS: 48), with the next paint 5.5–5.9 ms
after the handler at 144 Hz. Visible-window runs were not made (§6), so the macOS finding that a visible Chrome window adds
20 to 48 ms was not tested here.

**Downloads in pages** (`download-browser/page.js` through `windows/tools/browser-run.mjs`, 3 runs per browser; largest
heartbeat gap in ms; macOS from deep dive B §4: Chrome headless 3 runs, Edge 1 run, Firefox 3 runs):

| Case | Chrome | Edge | Firefox | macOS Chrome / Edge / Firefox |
|---|---|---|---|---|
| idle heartbeat p50 / calibration 250 ms block | 4.6–4.8 / 250.2–250.5 | 4.7 / 250.2–250.4 | 4.5 / 250.6–252.3 | 4.5–4.6 / 4.5 / 4.1; 250.1–250.2 / 250.2 / 250.4–252.4 |
| page MB/s (256 MiB `arrayBuffer()`) | 250–325 | 264–285 | 216–236 | a 195–327 ms download (about 820–1,380 MB/s) |
| `blob()` | 6.6–6.8 | 6.6–7.0 | 5.0–5.5 | 5.4–8.9 / 5.5 / 4.4–5.8 |
| `arrayBuffer()` | 85.3–96.3, at the end (long task 81–91) | 89.8–136, at the end (long task 86–131) | 5.1–5.9 | 101–179.9 (long task 94–103) / 81.7 / 4.2 in 2 of 3, 77.3 in 1 |
| body reader, chunks discarded | 16.7–22.9 | 17.4–22.7 | 5.3–6.7 | 18.1–31.8 / 68 / 4.5–7.8 |
| `text()` (ASCII) | 80.2–101.1 | 78.6–89.7 | 242.7–258.7 | 215.2–269.4 / 205.4 / 572.5–1,385.5 |
| `json()`, 64 MiB | 476.4–549.6 | 510.1–578.4 | 389.1–415.2 | 234–250.9 / 238.1 / 233.5–266.6 |
| worker `arrayBuffer()`, transferred: page gap / `deliverMs` | 6.5–7.1 / 0.4–0.5 | 6.4–6.5 / 0.3–0.5 | 5.2–5.8 / 1–1.3 | 5.4–8.3 / 1.3–2.5; 5.4 / 0.3; 4.4–8 / 0.6–0.8 |
| page blocked 1000 ms after the headers: server timeline | `[0,1048576]` then `[1004,6291456]`, rest by 1,704–1,797 ms (3 of 3) | `[1004,6291456]`, rest by 1,650–1,689 ms | `[1004–1005,6291456]`, rest by 1,807–1,887 ms | Chrome `[1003,5242880]`, Edge `[1004,5242880]`, Firefox `[1002–1018,5242880]` |

- The page's `usedJSHeapSize` peak: 256.5–257.3 MiB for `arrayBuffer()` and `text()`, 0.6 MiB for `blob()`, 135.4–153.8 MiB
  for a discarding body reader, 137 MiB for `json()` (macOS 256.5–256.6, 0.6, 165.9–169.6).
- The macOS verdicts hold: Chrome and Edge copy the eagerly buffered body on the page's main thread at the end of
  `arrayBuffer()`, Firefox does not; `blob()` and a transferred worker result keep the page free; a page blocked after the
  headers stops its own `fetch` download until the block ends (about 6 MiB in flight) in all three browsers.
- Loopback page downloads were about 3 to 5 times slower than on macOS (every write of the server met back-pressure in every
  Windows run; whether it did on macOS was not checked), so the Windows streams spread over about a second; `text()` then left a shorter final gap than on macOS, and the 64 MiB
  `json()` parse was about twice as long (CPU speed, as in the servers).

### 5.3 Q3: Linux in Docker Desktop (WSL2)

Container timer floor (p50 of the idle gap, ms, 3 runs; same kernel for all images: 6.18.58.1-microsoft-standard-WSL2,
clocksource `hyperv_clocksource_tsc_page`, 12 vCPUs; timerslack 50,000 ns, read in the Node.js and Bun images only, as
the Deno image got `PermissionDenied`):

| Runtime | `setTimeout(fn, 1)` | `setTimeout(fn, 0)` | `Atomics.wait(1 ms)` | `setTimeout(fn, 10)` | One CPU (`--cpuset-cpus=0`) | One CPU with a spinning worker on it | macOS / OrbStack (deep dive A) |
|---|---|---|---|---|---|---|---|
| Node.js 24.22.1 (`node/timer-floor.mjs`) | 1.108–1.126 | — | 1.084–1.095 | 10.167–10.186 | not run | not run | 2.98–3.00; `Atomics.wait` 2.98–2.99; 13.42–13.65 |
| Node.js 24.22.1 (`bun-deno` script) | 1.125–1.143 | 1.105–1.12 | 1.087–1.107 | 10.176–10.195 | not run | not run | 2.991–2.996 |
| Bun 1.4.5 | 1.086–1.105 | 1.086–1.1 | 1.081–1.094 | 10.139–10.153 | 1.087–1.107 (`Atomics.wait` 1.087–1.101) | 1.059 (`Atomics.wait` 1.058–1.059; `setTimeout(10)` 10.069–10.071) | 2.987–2.997; 2.984–2.999; 13.05–13.39; one CPU 2.984–2.997; spinner 1.053 |
| Deno 2.9.8 | 2.134–2.168 | 2.146–2.164 | 1.091–1.107 | 10.213–10.225 | not run | 2.09–2.112 (`Atomics.wait` 1.061–1.063) | 2.985–3.004; 2.976–2.997; 13.37–13.56; spinner 2.058 (`Atomics.wait` 1.053) |

- **WSL2's floor is about 1.1 ms, a third of OrbStack's 3 ms**, and `setTimeout(fn, 10)` overshoots by 0.14–0.23 ms instead of
  3.05–3.65 ms. Pinning to one CPU with a spinner lowers it only to 1.06 ms: the cost of waking an idle vCPU, which made the
  3 ms on macOS, is small here.
- **Deno's extra millisecond persists**: `setTimeout(fn, 1)` 2.13–2.17 ms while `Atomics.wait` takes 1.09–1.11 ms, and 2.09–2.11
  with the spinner (macOS 2.058). Its cause is still not traced.
- Both are VMs (WSL2 runs under Hyper-V), so neither is bare-metal Linux; the WSL2 containers are also much finer than native
  Windows Node.js and Deno (15.5 ms).

### 5.4 Q4: shaped network (tc netem on loopback inside the containers)

`netem delay 25ms loss 1%` on `lo` of the shared namespace (every packet waits 25 ms, so a request and its reply wait 50 ms);
after the 45 runs the qdisc reported `Sent 10581054262 bytes 226533 pkt (dropped 1579, overlimits 0 requeues 0)` (0.70 % of
packets dropped). The `calib` case was skipped (no network). 3 runs each; the last column repeats the unshaped WSL2 gap.

| Runtime, case | MB/s | Largest heartbeat gap (ms) | Endpoint p50 / worst (ms) | Main / other threads CPU (ms) | Unshaped WSL2 gap (ms) |
|---|---|---|---|---|---|
| Node.js `node:http` | 17–18 | 3.4–6 | 50.7–50.8 / 326.5–332.2 | 763–812 / 130–149; ELU 0.039–0.04 | 5–6.9 |
| Node.js `fetch` reader | 16–32 | 7–9.2 | 50.7–50.8 / 329.9–332.2 | 635–911 / 187–216; ELU 0.042–0.063 | 10.6–10.7 |
| Node.js `fetch` + `arrayBuffer()` | 21–23 | **429.6–450, ending with the body** | 50.7–50.8 / 459.9–687.5 | 1,221–1,355 / 292–352 | 424.5–488.5 |
| Node.js `fetch` + `json()` | 19–27 | 905.2–959.6 | 50.7–50.9 / 949.5–1,252.9 | 1,252–1,257 / 486–513 | 855.4–944.1 |
| Node.js worker, transferred | 20–25 | 2.2–5.9 | 50.7 / 331.2–334.4 | 439–523 / 1,202–1,263 | 4.6–6.2 |
| Bun `node:http` | 18–23 | 5.2–7 | 50.8 / 334.4–404 | 613–718 / 273–298 | 8.4–9.9 |
| Bun `fetch` reader | 24–26 | 3.9–5.4 | 50.8 / 309.2–337.8 | 473–493 / 265–276 (HTTP Client 100) | 3.6–3.8 |
| Bun `fetch` + `arrayBuffer()` | 20–27 | 4.4–4.6 | 50.8 / 305–332.8 | 324–412 / 298–315 (HTTP Client 210–220) | 1.6–1.7 |
| Bun `fetch` + `json()` | 24–28 | 595.9–626.3 | 50.9 / 630.3–666.5 | 695–721 / 382–424 | 581.4–595.5 |
| Bun worker, transferred | 22–26 | 3.9–4.4 | 50.8 / 316–331.1 | 318–372 / 320–389 | 1.6–2.1 |
| Deno `node:http` | 17–20 | 3.4–4.8 | 50.8–50.9 / 51.5–334.3 | 710–830 / 103–150 | 5.6–6.6 |
| Deno `fetch` reader | 22–25 | 8.4–10.7 | 50.8 / 330.2–334 | 580–620 / 39–100 | 7.4–12 |
| Deno `fetch` + `arrayBuffer()` | 21–30 | 8–8.4 | 50.8–50.9 / 313.1–329 | 500–700 / 31–38 | 16–20.1 |
| Deno `fetch` + `json()` | 20–27 | 767.6–779.3 | 50.8–50.9 / 778.4–798.9 | 950–1,000 / 307–327 | 760.6–835.3 |
| Deno worker, transferred | 18–24 | 36.2–36.9, at the worker's start | 50.9 / 333.5–334.2 | 420–520 / 246–304 | 34–39.3 |

- A slow, lossy link spreads the per-chunk work thin (Node.js ELU 0.04–0.06 against 0.97–0.99 unshaped) and the largest
  streaming gaps stay at 2.2–10.7 ms; the work after the last byte does not shrink: Node.js `arrayBuffer()` 429.6–450 ms at
  the end, `json()` 596–960 ms in all runtimes. macOS ran no netem case; its nearest is the 50 MB/s rate case (deep dive B
  §4: Node.js reader gap 16.1–16.9 ms with ELU 0.165–0.168, `arrayBuffer()` 111.2–127.3 ms at the end, `json()` 422.3–473.3).
- The cheap endpoint's median is the round trip (50.7–50.9 ms) and its worst waits of 305–404 ms appear in every runtime,
  including Bun cases whose main thread stayed free and some idle phases (pinger idle worst 309.3–572.3 ms in 7 idle
  phases, 74.2 ms in one more): they come from
  the network (lost packets and their retransmission), not from the event loop. The retransmission timing was not examined.

## 6. CPU load during the runs

Counter: `\Processor(_Total)\% Processor Time`, 2-second average (`Get-Counter -SampleInterval 2 -MaxSamples 1`), sampled
before and after each run; gate below 20 %. 389 runs (126 timing cases × 3, and 11 API-presence and support runs once),
all exit 0, none BUSY, every gate reached on the first try.

| Area | Runs | CPU before (%) | CPU after (%) |
|---|---|---|---|
| node | 24 | 6.3–19.9 | 7.2–23 |
| bun-deno | 96 | 5.8–19.5 | 5.2–31.7 |
| browser (calib, worker, support, input) | 35 | 5.7–16.3 | 6.1–13.6 |
| download-server (native, WSL2, shaped, end costs) | 162 | 5.1–18.4 | 5–43.8 |
| download-browser | 72 | 4.7–15.2 | 5.7–22.2 |
| WebKit, visible window: browser area (§9) | 12 | 6.0–13.4 | 5.2–16.4 |
| WebKit, visible window: page downloads (§9) | 51 | 5.7–18.1 | 4.8–12.5 |
| WebKit, headless through Playwright (§9) | 24 | 5.1–14.4 | 5.7–13.5 |

The three WebKit rows are 87 more runs (18:23–18:47), all exit 0, none BUSY, every gate reached on the first try; the 389
above do not include them. At the start of parts `webkit` and `webkit-pw` total CPU was 17.2 % and 14.8 %, and the top
processes used 0.1–2.5 % each (`pass-conditions.txt`).

- `pass-conditions.txt` lists the top processes at each part's start. During `setup` and `server-native` a `find` process
  used 8.3–8.4 % of all CPUs (its origin was not established; it was gone by `containers`); otherwise the top processes used
  0.2–5 % each (the most: a `node` process at 5 % at the start of `setup`, `Imou_en` at 4.6 % at the start of `input`).
- `pass.log` holds 6 end-cost lines from `dl-native` (`win-endcosts-node-{1,2,3}`, `win-endcosts-bun-{1,2,3}`, 14:45–14:51)
  that never ran: a PowerShell `switch` returned the Node.js and Bun paths as strings, so `$ec[0]` was their first letter and
  no process started, while the stale exit code read 0. The fix is in `pass.ps1` (`Invoke-EndCosts`); the 6 runs were
  repeated in part `endcosts` (15:24–15:25) and only those outputs are kept.

## 7. What did not run, and why

- **WebKit** (every WebKit cell of the macOS tables): Playwright is not installed, and installing it needs a new approval.
  That held for the parts above; after V's approval WebKit ran later the same day (§9), and what it still did not run is in
  §9.6.
- **Visible-window browser runs** (Chrome focused window, visible-window Event Timing, Firefox visible window): this run was
  headless only by instruction; the screen-lock guard of `browser-run.mjs` was therefore not exercised. (Only WebKit later
  ran in a visible window, §9.) On 2026-12-04 Chrome and Edge in a focused window and Firefox in a visible window ran once
  per case, with the screen guard on (§10).
- **Not in `WINDOWS.md` §2, so not run:** HTTPS cases (servers and pages), browser-saved downloads, gzip, the 50 MB/s rate,
  1 GiB streaming, `node:http` to file, hashing per chunk, keep-and-join, XHR, `no-store`, `arrayBuffer-blocked-after-call`,
  worker clone and object-posting cases, Chrome traces (`trace-run.mjs`, `input-run.mjs --trace/--profile`); in `node/`:
  `eld-iteration-edge`, `gc-observe`, `watchdog`, `report-driver`, `--cpu-prof`, `probe-cost`; in `bun-deno/`: `eld-sources`,
  `threads.mjs`, `gc-pause`, CPU profiles, `tokio-metrics`, `watchdog`, OpenTelemetry. Of these, §10 (2026-12-04) ran the
  native server HTTPS, gzip, 50 MB/s, 1 GiB, `node:http` to file and hashing cases, and the page gzip, 50 MB/s, 1 GiB,
  `arrayBuffer-blocked-after-call` and worker clone cases, once each.
- **Not run (shortened plan, V 2026-12-04):** the `pass-t168b.ps1` parts `extra-chromium` and `extra-firefox` (browser-saved
  downloads, HTTPS against HTTP in pages), `traces` (Chrome traces, `input-run.mjs --trace --profile`), `server-container`
  (the §10 server cases in WSL2), `server-gctrace` (garbage-collection logs) and `webkit-trace` (profiles for §9.5), and runs
  2 and 3 of every case in §10. Their commands stay in `pass-t168b.ps1`; the smoke runs of 2026-12-03 (`smoke/`) only showed
  that each mode works and are not measurements.
- **Per named thread natively**: Windows has no `/proc`; natively only main thread versus the rest was measured.
- **Iteration-mode `monitorEventLoopDelay` calibration** (`samplePerIteration`): only its support was checked (`api-matrix`).
- **Bare-metal Linux**: not available (WSL2 is a VM).

## 8. Files

| Path (under `research/javascript/event-loop-blocking/windows/`) | What it is |
|---|---|
| `pass.ps1` | The exact commands of this run, by part (`setup`, `server-native`, `containers`, `browser`, `dl-native`, `dl-container`, `dl-shaped`, `dl-browser`, `cleanup`, `endcosts`, `input`, and for §9 `webkit`, `webkit-pw`) |
| `tools/screen.ps1` | §9: prints the session's lock and display state as one JSON line (read-only); `pass.ps1` writes it before and after each visible WebKit run to `<case>.screen` |
| `tools/wk-run.mjs` | §9: Windows copy of `download-browser/wk-run.mjs`, the headless WebKit runner through Playwright (changes listed in its header) |
| `pass.log`, `pass-conditions.txt` | Every run with its CPU before and after; the machine state at each part's start |
| `tools/quiet.ps1` | The CPU gate and run wrapper (`Invoke-Quiet`): `<case>.out`, `.err`, `.rc`, `.load` |
| `tools/browser-run.mjs`, `tools/input-run.mjs` | Windows copies of the browser runners (changes listed in their headers) |
| `tools/run-case.mjs` | Native download case: temporary folder in `%TEMP%`, server and pinger, the client, cleanup |
| `tools/thread-cpu-check.mjs` | Checks that `process.threadCpuUsage()` is per thread |
| `tools/summarize.mjs` | Prints the ranges used in this file: `node windows/tools/summarize.mjs [cpu node bun-deno browser input download-server download-browser webkit]`; the area `webkit` (§9) reads the WebKit files in `browser/out` and `download-browser/out`, which the other areas leave out |
| `tools/tc.Dockerfile` | The `r1203-t106-tc:local` image (Alpine + `iproute2-tc`) |
| `node/elu-calibrate.mjs`, `download-server/client.mjs` | Windows variants (see §2) |
| `<area>/out.tar.gz` | Raw outputs of `node`, `bun-deno`, `browser`, `download-server`, `download-browser`; extract with `tar -xzf <area>/out.tar.gz -C <area>` (the `out/` folders are git-ignored). Since §9, `browser/out.tar.gz` also holds the 60 WebKit files (`win-w-*-webkit-*`) and `download-browser/out.tar.gz` the 375 (`win-webkit-visible-*`, `win-dl-webkit-*`, `win-tls-webkit-*`), each run with `.out`, `.err`, `.rc`, `.load` and `.screen`; both archives were repacked with owner and group 0 |
| `pass-t168b.ps1`, `pass-t168b.log`, `pass-t168b-conditions.txt`, `pass-t168b-console.log` | §10: the commands of tracker T-168's remaining cases by part (`-Rounds N` sets the runs per case), every run with its CPU before and after, the machine state at each part's start, and the console of the 2026-12-04 pass |
| `tools/trace-run.mjs`, `tools/ff-run.mjs`, `tools/wk-trace-run.mjs`, `tools/thread-sampler.ps1` | §10: Windows copies of the macOS Chrome/Edge and Firefox extra runners, a WebKit runner with Web Inspector instruments, and a per-thread CPU sampler (headers list the changes); prepared and smoke-tested, not used by the shortened pass |
| `tools/compare-t168b.mjs`, `compare-t168b.txt` | §10: puts each Windows run beside the macOS runs of the same case name, from the raw files; `node windows/tools/compare-t168b.mjs --mac=<folder>` with the three macOS archives (`browser/`, `download-browser/`, `download-server/` `out.tar.gz` of the lab) extracted into `<folder>/<area>/` |
| `<area>/out-t168b.tar.gz` | §10 raw outputs of `browser` (60 files), `download-browser` (243) and `download-server` (104): `.out`, `.err`, `.rc`, `.load`, and `.screen` and `.left` for browser runs; extract with `tar -xzf <area>/out-t168b.tar.gz -C <area>` |
| `download-server/deno-https-check/` | §10: why native Deno `fetch` over HTTPS failed (the script, its output, the certificate's facts) |
| `smoke/` | One short run of each new mode on 2026-12-03 (CPU gate skipped; not measurements), raw traces in `smoke/traces.tar.gz` |

Re-running: from the repository root, `pwsh -NoProfile -File research/javascript/event-loop-blocking/windows/pass.ps1 -Part
setup,server-native,containers,browser,dl-native,dl-container,dl-shaped,dl-browser,input,cleanup` (the `endcosts` part only
repeats the end costs). Prerequisites: the builds of §1, the images of §1 (the `tc` image built from `tools/tc.Dockerfile`),
the lab's `download-server/data/` (payloads and `node-bin/`) and `certs/` as described in `../README.md`.

WebKit (§9): with `PLAYWRIGHT_BROWSERS_PATH` set to the folder that holds `webkit-2311\` and `PLAYWRIGHT_CORE` to the
playwright-core 1.61.1 package folder, `pwsh -NoProfile -File research/javascript/event-loop-blocking/windows/pass.ps1 -Part
webkit,webkit-pw`, with the screen unlocked and the display on, and `certs/` made by `tools/make-cert.sh` for the HTTPS cases.

## 9. WebKit (Playwright build 2311), 18:23 to 18:47

The WebKit cases of the macOS lab, on the same PC on 2026-12-03, after V approved installing Playwright (§3): 87 runs, 3 per
case, interleaved as in §2. 63 ran in a visible window (part `webkit`), as on macOS; 24 ran headless through Playwright's
launcher (part `webkit-pw`), as macOS ran the same 8 cases (`download-browser/pass-extra-webkit.sh` and
`pass-extra-webkit2.sh`). macOS values are quoted from the deep dives and from the macOS raw outputs: 1 run per
visible-window case there, except 3 for the timer calibration, and 3 per headless case. The numbers below come from
`node windows/tools/summarize.mjs webkit` and the raw files.

### 9.1 Build, launch and set-up

- **Build:** Playwright's WebKit build 2311, the build number the macOS runs used. playwright-core 1.61.1's `browsers.json`
  lists it as revision 2311 with `browserVersion` 26.5; `Playwright.exe` and the WebKit DLLs (dynamic-link libraries) carry
  no version resource, so the WebKit version (625.1.21 on macOS) could not be read on Windows.
- **User agent:** in the visible window `Mozilla/5.0 (Windows NT 6.2; Win64; x64) AppleWebKit/605.1.15 (KHTML, like
  Gecko)`; headless through Playwright `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like
  Gecko) Version/26.5 Safari/605.1.15`, a macOS string although the run was on Windows.
- **Visible window:** `tools/browser-run.mjs --browser=webkit --mode=visible` starts
  `Playwright.exe --user-data-dir=<run folder>\wkprofile http://127.0.0.1:<port>/<page>` directly, like the macOS runner's
  `pw_run.sh`: the browser's own binary, no Playwright driver, no other flag. `--user-data-dir` puts the profile into the
  run's throwaway folder under `%TEMP%`. The window is shown (spawned without `windowsHide`).
- **Headless through Playwright:** `tools/wk-run.mjs` imports playwright-core from the package folder in `PLAYWRIGHT_CORE`
  and calls `webkit.launch({ headless: true })`, then `newContext({ acceptDownloads: true, ignoreHTTPSErrors })` with
  `ignoreHTTPSErrors` true only for the HTTPS cases. playwright-core 1.61.1's WebKit launch code adds `--inspector-pipe`, on
  Windows `--disable-accelerated-compositing`, then `--headless` and `--no-startup-window` (read in the installed package's
  `lib/coreBundle.js`). The headless and visible runs therefore differ in more than the window: accelerated compositing was
  off only in the headless ones.
- **Environment variables:** `PLAYWRIGHT_BROWSERS_PATH` names the folder that holds `webkit-2311\`; Playwright itself reads
  it, and `browser-run.mjs` and `wk-run.mjs` look for `webkit-2311\Playwright.exe` there, else in Playwright's default
  `%LOCALAPPDATA%\ms-playwright`. `PLAYWRIGHT_CORE` names the playwright-core package folder (the one holding `index.mjs`);
  `wk-run.mjs` stops with exit code 2 without it. The pass set both to the lab folder of §3.
- **Certificate:** the HTTPS cases used the lab's throwaway self-signed certificate for 127.0.0.1, made by
  `tools/make-cert.sh` into the git-ignored `certs/` folder (in Git Bash with `MSYS_NO_PATHCONV=1`, so that `openssl -subj`
  receives its argument unconverted). WebKit ignored certificate errors only inside the throwaway Playwright context; no
  Windows certificate store or trust setting was changed. All 7 requests of each of the 24 headless runs went to the lab's
  127.0.0.1 server (the runner's request log).
- **Shutdown:** `browser-run.mjs` ends `Playwright.exe`'s process tree (`taskkill /T /F`) and removes the run folder, then
  ends any process whose executable lies in the `webkit-2311` folder (`Playwright.exe`, `WebKitWebProcess.exe`,
  `WebKitNetworkProcess.exe`, `WebKitGPUProcess.exe`) and logs `webkit processes swept=N left=M`; `wk-run.mjs` does the same
  after `browser.close()`, and `pass.ps1` counts once more after each run (`<case>.screen`). Left: 0 after all 87 runs, and
  the extra sweep found nothing to end.
- **Runner bug found and fixed (the lab lock).** The first visible smoke run hung past its `--wait`. Before a windowed run
  `browser-run.mjs` takes a lab-wide lock by creating the folder `%TEMP%\perf-reviewer\locks\lab.lock`. The parent folder
  `locks` did not exist on this PC, so `mkdirSync` failed with ENOENT, and the loop took that failure for a lock held by
  another run: it would have waited 20 minutes and then exited with code 5 ("the lab lock was busy"). The headless runs of
  §5.2 never take the lock, so they never met it. Fix: `fs.mkdirSync(path.dirname(LOCK_DIR), { recursive: true })` before
  the loop. The hung smoke run was ended by hand; it produced no kept output.

### 9.2 Conditions

| | Visible window: browser area | Visible window: page downloads | Headless through Playwright |
|---|---|---|---|
| Runs (3 per case) | 12 (`support`, `calib`, `calib-mc`, `worker`) | 51 (17 cases) | 24 (8 cases) |
| Time | 18:23–18:41 (part `webkit`, rounds interleaved) | the same | 18:42–18:47 (part `webkit-pw`) |
| CPU before / after (%) | 6.0–13.4 / 5.2–16.4 | 5.7–18.1 / 4.8–12.5 | 5.1–14.4 / 5.7–13.5 |
| Exit code; gate | 0 in all; first try in all | the same | the same |
| Screen (`tools/screen.ps1`, before and after each run) | unlocked and display on, 12 of 12 before and after | 51 of 51 | not checked (no window) |
| Page state at start and end (`[run]` line) | visible and focused in 12 of 12 | visible and focused in 51 of 51 | — |

- The screen check reads the input desktop (`Default` when unlocked), the session's lock flag, whether `LogonUI.exe` runs,
  and the display's power state. It never had to wait. Nobody used the PC locally: its last keyboard or mouse input was
  19,146 to 20,238 s (5.3 to 5.6 hours) before each check; the front window before each run was the remote-control
  application's window.
- On macOS the WebKit window was visible but not focused; here it was visible and focused.
- The display ran at 144 Hz (§5.2).

### 9.3 Results

**Browser area** (visible window, 3 runs; macOS 3 runs for the timer calibration, 1 for the others; Windows Chrome, Edge
and Firefox headless from §5.2):

| Measure | WebKit, Windows | WebKit, macOS | Chrome / Edge / Firefox, Windows |
|---|---|---|---|
| Entry types listed (`support.js`) | 8: `event, first-input, largest-contentful-paint, mark, measure, navigation, paint, resource`; delivered: `largest-contentful-paint` 1, `mark` 1, `measure` 1, `navigation` 1, `paint` 1, `resource` 3, `event` 0; `PerformanceEventTiming`, `performance.interactionCount` and `performance.eventCounts` present; no `longtask`, no LoAF, no `scheduler` | the same 8, deliveries and features | 15 / 15 / 8 |
| `performance.now()` step | 1 ms | 1 ms | 0.1 / 0.1 / 0.02 ms |
| Timer heartbeat, idle gap p50 | 16 ms | 8 ms | 4.6 / 4.6 / 4.52 ms |
| Timer heartbeat p99 over a calibration run | 124–127 ms | 50–52 ms | 11–11.4 / 10.6–10.9 / 9.72–9.76 ms |
| rAF gap p50 (frames in a calibration run of about 11 s) | 16 ms (654–655) | 17 ms (625–630) | 7.0 / 6.9–7.0 / 6.94 ms |
| MessageChannel heartbeat (`calib-mc.js`): messages per run; idle gap p50; gap p99 over the run | 15,444–15,896; 1 ms; 2 ms | 181,317; 0 ms; 1 ms | — |

**Calibration** (`calib.js`: largest timer-heartbeat gap / largest rAF gap, ms; the block runs inside a timer callback, a
rAF callback or a microtask chain, or is forced layout, whose length varies):

| Block | WebKit, Windows | WebKit, macOS | Chrome, Windows: heartbeat |
|---|---|---|---|
| 20 ms, timer | 46–47 / 47–60 | 20–21 / 35–37 | 20.1–20.3 |
| 50 ms, timer | 76–81 / 76–93 | 50–54 / 51–54 | 50.2–50.3 |
| 100 ms, timer | 123–127 / 123–138 | 102–103 / 101–104 | 100.2 |
| 250 ms, timer | 265–280 / 265–280 | 252–253 / 251–254 | 250.2–251.3 |
| 20 ms, rAF | 32–46 / 30–31 | 21–26 / 20–21 | 21.4–23.3 |
| 50 ms, rAF | 60–79 / 61–63 | 55–56 / 50 | 50.3–52.1 |
| 100 ms, rAF | 125–127 / 110–111 | 100 / 100 | 100.4–104.3 |
| 250 ms, rAF | 251–279 / 251–265 | 250–252 / 250 | 250.3–252.8 |
| 20 ms, microtasks | 45–46 / 45–46 | 24–26 / 21–23 | 20.2–20.9 |
| 50 ms, microtasks | 75–79 / 75–79 | 50–52 / 55–56 | 50.2–50.3 |
| 100 ms, microtasks | 124–127 / 125–142 | 102–104 / 105–106 | 100.3–100.4 |
| 250 ms, microtasks | 278–280 / 278–279 | 252–254 / 255–257 | 250.2 |
| forced layout, about 20 ms (block: Windows 30–31, macOS 32–48, Chrome 23.6–23.7) | 47–62 / 46–62 | 35–49 / 37–54 | 33–33.7 |
| forced layout, about 50 ms (block: 61–71 / 52–63 / 57.2–63.2) | 78–79 / 63–94 | 61–68 / 65–78 | 67.1–75.6 |
| forced layout, about 100 ms (block: 124–133 / 102–104 / 102.1–106.7) | 126–156 / 140–156 | 106–108 / 107–112 | 111.8–115.9 |
| forced layout, about 250 ms (block: 250–267 / 250–258 / 251.6–256.9) | 265–296 / 279–282 | 255–262 / 255–260 | 262.4–266.7 |
| 250 ms of 5 ms chunks, `scheduler.yield()` requested (WebKit has none; the page fell back to `setTimeout(0)`): wall time; heartbeat / rAF | 775–778 ms; 17–20 / 26–29 | 599–600 ms; 13 / 22–23 | Chrome with `scheduler.yield()`: 250.8–251.2 ms; 250.8–252.5 / 100.5–101.8 |
| the same with `setTimeout(0)` | 772–778 ms; 17 / 26 | 600 ms; 12–14 / 22–24 | 464.1–470.2 ms; 11–11.4 / 10.2–10.9 |

- **Every block of 20 ms and more stood out, but the timer heartbeat read it 1 to 31 ms longer than it was** in the
  timer-callback, rAF and microtask placements (B + 1 to B + 31 ms), against B + 0 to B + 6 ms on macOS: one or two
  ticks of 15.6 ms (§9.4). The rAF gap read the same blocks 1 to 43 ms longer (macOS 0 to 17).
- **The `setTimeout(0)` chunks:** 772–778 ms is 15.4 to 15.6 ms per chunk for 50 chunks of 5 ms, so each chunk ended on a
  tick (analysis, ours). 3.1 times the work, against 2.4 times on macOS and 1.85 times in Windows Chrome.
- **The MessageChannel heartbeat** (`calib-mc.js`, 3 runs; macOS 1 run) read the 20, 50, 100 and 250 ms timer blocks as
  31–46, 77–78, 122–125 and 266–279 ms (macOS 20, 50, 100, 250), its rAF p50 was 16 ms (macOS 17), and its two chunked
  cases took 775–778 and 777–789 ms (macOS 600 and 600).

**A busy worker** (`worker-main.js`: a module Worker spins 3 × 250 ms, then the same on the page; 3 runs; macOS 1):

| Measure | WebKit, Windows | WebKit, macOS | Chrome / Edge / Firefox, Windows |
|---|---|---|---|
| Worker's own heartbeat max | 252–254 ms | 255 ms | 250.1 / 250–250.2 / 251.6–253.2 ms |
| Page heartbeat max (p50) while the worker spins | 17 ms (15–16) | 9 ms (8) | 6.4–8.1 / 6.4–6.5 / 5.9–6.9 ms |
| Page rAF max while the worker spins | 26–30 ms | 18 ms | — |
| The same spins on the page: heartbeat max (rAF max) | 279–280 ms (292–293) | 256 ms (265) | 250.8–250.9 / 250.7–250.8 / 252.3–252.7 ms |
| `new Worker()` call | 0–1 ms | not recorded | 0.1–0.5 ms |

**Downloads in pages, visible window** (`download-browser/page.js` through `tools/browser-run.mjs`; 256 MiB over HTTP
unless noted; largest heartbeat gap in ms; WebKit Windows 3 runs, WebKit macOS 1 run, Windows Chrome / Edge / Firefox
headless from §5.2):

| Case | WebKit, Windows | WebKit, macOS | Chrome / Edge / Firefox, Windows |
|---|---|---|---|
| idle heartbeat p50; calibration 250 ms block | 15–16; 263–265 | 8; 256 | 4.6–4.8 / 4.7 / 4.5; 250.2–250.5 / 250.2–250.4 / 250.6–252.3 |
| page MB/s, `arrayBuffer()` | 303–312 | 1,220 | 250–325 / 264–285 / 216–236 |
| `blob()` | 234–261 | 65 | 6.6–6.8 / 6.6–7.0 / 5.0–5.5 |
| `blob()` called late (gap; call made at) | 244–252; 632–906 ms | 76; 71 ms | not run |
| `arrayBuffer()` | 161–169, ending with the body | 59 | 85.3–96.3 / 89.8–136 / 5.1–5.9 |
| body reader, chunks discarded | 27–43 (10–12 chunks, median 17.8–22.3 MB) | 78 (1 chunk) | 16.7–22.9 / 17.4–22.7 / 5.3–6.7 |
| reader keeping chunks, joined at the end | 62–65 (10–14 chunks; join 49–53 ms) | 74 (join 39 ms) | not run |
| XHR `arraybuffer` | 125–138 | 56 | not run |
| `text()`, ASCII | 1,652–2,445 (page 93–102 MB/s) | 413 | 80.2–101.1 / 78.6–89.7 / 242.7–258.7 |
| `json()`, 64 MiB | 556–625 | 282 | 476.4–549.6 / 510.1–578.4 / 389.1–415.2 |
| gzip `arrayBuffer()` (page MB/s, decoded) | 12,975–13,450 (18–19) | 128 (333) | not run |
| worker `arrayBuffer()`, transferred: page gap / `deliverMs` | 17 / 1–8 | 9 / 1 | 6.5–7.1 / 0.4–0.5; 6.4–6.5 / 0.3–0.5; 5.2–5.8 / 1–1.3 |
| the same, cloned | 46–64 / 144–154 | 110 / 222 | not run |
| worker `json()` 64 MiB, the object posted back | 471–483 / 1,602–1,795 | 228 / 864 | not run |

**A page blocked for 1000 ms** (server timeline: `[ms since its first write, bytes sent]` every 50 ms; 268,435,456 bytes):

| Case | WebKit, Windows (3) | WebKit, macOS (1) | Chrome / Edge / Firefox, Windows (3 each) |
|---|---|---|---|
| block right after calling `arrayBuffer()` | everything sent by 464–545 ms, during the block; the body resolved 151–308 ms after it | everything by 51 ms; body 47 ms after the block | not run |
| block right after the headers | everything sent by 422–674 ms, during the block; body 162–172 ms after it | 154 MB by 51 ms, the rest by 174 ms; body 65 ms after | about 6 MiB (`[1004,6291456]`), then nothing until the block ended |
| a worker reads with a body reader; the page blocks after the headers | the server was done by 370–810 ms; the worker's first bytes came at 1,022–1,194 ms and the last at 1,167–1,302 ms, after the block (it ended at 1,022–1,024 ms) | worker timeline `[[1063,268435456]]`; the server was done by 50 ms | not run |
| the page blocks right after the worker asks for `arrayBuffer()` | the worker's headers at 1,002–1,003 ms, then the body in 862–965 ms | headers after 1000 ms, body 231 ms | not run |

**Headless through Playwright** (`tools/wk-run.mjs`, 3 runs each, as macOS; no Windows Chrome, Edge or Firefox equivalent):

| Case | WebKit, Windows | WebKit, macOS |
|---|---|---|
| browser-saved download (`<a download>`), 256 MiB: page's largest gap / file complete at | 17 ms / 581–823 ms | 10–12 ms / 127–145 ms |
| the same, 1 GiB | 17–18 ms / 2,999–3,233 ms | 9–12 ms / 469–886 ms |
| 256 MiB, the page blocks 1000 ms from about 100 ms after the click: file complete at | 514–668 ms, during the block | 112–136 ms, during the block |
| 1 GiB, the same block | 2,630–3,343 ms, after the block; 366–498 MB of 1,074 MB had been sent by the server's 1,100 ms, so it kept flowing during the block | 553–755 ms, during the block |
| `arrayBuffer()`: largest gap, HTTPS / HTTP | 161–166 / 157–171 ms, at the end | 70–76 / 50–67 ms |
| `arrayBuffer()`: page MB/s, HTTPS / HTTP | 92–93 / 216–309 | 593–720 / 1,021–1,667 |
| body reader: largest gap, HTTPS / HTTP (chunks) | 17–23 ms (44–45) / 37–99 ms (3–9) | 22–35 ms (4–5) / 53–82 ms (2) |

- **The macOS WebKit verdicts held.** A browser-saved download left the page at its heartbeat floor and kept flowing while
  the page was blocked; a page blocked for 1000 ms did not stop its own `fetch` download (Chrome, Edge and Firefox stopped
  at about 6 MiB, §5.2); a worker's download waited for the page's main thread; HTTPS added no new stall, the largest
  `arrayBuffer()` gap staying the one at the end of the body.
- **Scale:** this CPU took 1.8 to 2.6 times as long as the M2 for parsing and cloning (§4). `json()` (2.1 times, the ratio of
  the range midpoint to the macOS value) and `arrayBuffer()` (2.8 times) are near that; `blob()` (3.8 times), XHR (2.3),
  `text()` (5.0) and gzip (about 100 times) are not (§9.5).
- **Body reader chunks:** a median chunk of 17.8–22.3 MB at 327–349 MB/s is 51 to 68 ms of data, close to WebKit's 50 ms
  batch timer for `application/octet-stream` bodies over 1 MB (`NetworkResourceLoader.cpp`, `WebLoaderStrategy.h` at
  WebKit-7625.1.29, cited in deep dive B) (analysis, ours); why macOS delivered the same body as one chunk was not examined.

### 9.4 Why the WebKit heartbeat floor is 16 ms here

- **Measured:** every WebKit heartbeat on this PC idled at 15–16 ms, and native Node.js and Deno on the same PC slept
  15.4 to 15.6 ms for any request of 0.1 to 10 ms (§5.1), while Bun slept about 1.6 ms there: so the step is the Windows
  wait granularity a process gets by default, not fixed for every process.
- **Microsoft's documentation** (`timeBeginPeriod`, https://learn.microsoft.com/en-us/windows/win32/api/timeapi/nf-timeapi-timebeginperiod,
  read 2026-12-03): since Windows 10 version 2004, "For processes which have not called this function, Windows does not
  guarantee a higher resolution than the default system resolution." It does not state the default's value; 15.6 ms is this
  lab's measurement. Its Windows 11 rule for fully occluded or minimized windows does not apply here: the windows were
  visible and focused.
- **WebKit's source, read at tag WebKit-7625.1.29** (the macOS lab's source tag; Playwright's patched build 2311 was not
  read): `Source/WTF/wtf/win/RunLoopWin.cpp` waits for its next timer with
  `::MsgWaitForMultipleObjectsEx(0, nullptr, timeout, QS_ALLINPUT, MWMO_INPUTAVAILABLE);` (line 89), where `timeout` comes
  from `RunLoop::msTillNextTimer()`, which returns `timeout.milliseconds()` as a whole-millisecond `DWORD` (lines 93–105).
  The file calls neither `timeBeginPeriod` nor `SetTimer`; it schedules its timers by posting window messages (line 255).
  A 1 ms wait then ends on the next system tick (analysis, ours), which fits the 16 ms floor.
- **Not read:** how WebCore's page timers (`setTimeout`) reach this run loop on Windows, any other WebKit or Playwright file
  that could call `timeBeginPeriod`, and how rAF is scheduled. So "WebKit on Windows never asks for a finer tick" is
  unconfirmed; the measurements are consistent with it.

### 9.5 Not explained

No profile or trace was taken (by instruction: other work shared the PC). Each item gives the evidence; the hypotheses are
marked "analysis, ours" and are unconfirmed.

1. **gzip stalls the page for about 13 s.** The server sent 146,994,452 bytes of gzip at 66–67 MB/s and finished at
   2,189–2,216 ms. The page's heartbeat already had gaps of 58–558 ms between about 0.17 and 0.9 s, then stopped for
   12,975–13,450 ms from 815–894 ms, and rAF stopped with it (largest rAF gap 14,284–14,678 ms); `arrayBuffer()` resolved
   after 14,330–14,738 ms, so the page's main thread worked for about 12 s after the last byte had left the server. macOS:
   a 128 ms gap at 333 MB/s. Analysis, ours: the lab sends this body as `text/plain`, so WebKit's 50 ms batching (only for
   `application/octet-stream` and media bodies over 1 MB) does not apply, and the Windows port's network layer may hand
   the decoded body to the page in many small messages, each a task on the main thread. `Playwright.exe` lists curl options
   (`--curl-proxy=`, `--curl-noproxy=`), which suggests libcurl as that layer; neither point was checked in source.
2. **`text()` of 256 MiB stalls 1,652–2,445 ms** (macOS 413 ms; Windows Chrome 80.2–101.1, Firefox 242.7–258.7), 5.0 times
   macOS against the CPU's 1.8 to 2.6. Its body is `text/plain` too; analysis, ours: the same unbatched delivery as item 1,
   plus decoding on the main thread.
3. **`blob()` stalls 234–261 ms** (macOS 65 ms; Windows Chrome, Edge, Firefox 5.0–7.0 ms), and 244–252 ms when called
   late (macOS 76). Its body is `application/octet-stream` and so batched; item 1's hypothesis does not cover it. Where
   WebKit keeps a `Blob`'s bytes was not read (an open question on macOS too).
4. **MessageChannel delivered about 11 to 12 times fewer messages** than on macOS (15,444–15,896 against 181,317 per run)
   and read a 20 ms block as 31–46 ms (macOS 20), although its idle gap was 1 ms. Not examined.
5. **rAF ran at 16 ms per frame (about 60 Hz) on the 144 Hz display**: rAF gap p50 16 ms in every WebKit case, visible
   and headless (654–655 frames in a calibration run of about 11 s), while headless Chrome, Edge and Firefox followed 144 Hz (6.9–7.0 ms). Analysis, ours:
   the Windows port may pace rendering with its own 60 Hz timer instead of the display; not read.
6. **HTTPS at about 100 MB/s:** the headless HTTPS `arrayBuffer()` reached 92–93 MB/s on the page and 99–100 MB/s at the
   server, against 216–309 / 379–642 MB/s over HTTP; which side set that pace was not examined.

### 9.6 Not run in WebKit

- Event Timing with trusted input (`input-run.mjs`): macOS never ran it in WebKit either.
- Traces or profiles of any kind, so none of §9.5 is explained (by instruction, no profiles now).
- A focused against an unfocused WebKit window: the window was focused here and unfocused on macOS, so whether focus
  changes WebKit's floor was not separated from the platform.
- `performance.now()` with cross-origin isolation, the 50 MB/s rate, `no-store`, the 1 GiB body reader and `blob()` of
  1 GiB, and pages over the delayed-link proxy: none of them ran in WebKit on macOS either.
- Chrome, Edge and Firefox in visible windows (by instruction then; they ran on 2026-12-04, once per case, §10).
- Profiles for §9.5: prepared (`pass-t168b.ps1` part `webkit-trace`) but not run (shortened plan, V 2026-12-04, §7).

## 10. Windowed browsers, page extras and native server extras (2026-12-04, Windows, 1 run)

Tracker T-168, the rest, in the shortened form V approved on 2026-12-04: **one run per case**, parts `w-browser`, `w-dl`,
`dl-extra` and `server-native` of `pass-t168b.ps1` (`-Rounds 1`). Timing runs 00:33:32 to 00:51:02 local time; 78 runs. CPU
before each run (2-second average) 5.3–19.1 %, after 4.7–32.9 %; every run passed the CPU gate (below 20 %) on its first try,
none was BUSY. 77 runs valid; no run was INVALID (the windowed runs' visibility checks all passed). The one failed run is
`win-deno-https-fetch-ab-256m-1` (below). V was not at the machine; the session stayed unlocked and the screen guard
(`tools/screen.ps1`, before and after each windowed run) never had to wait. Builds: Chrome 158.0.8127.89, Edge
158.0.4370.45, Firefox 161.0; Node.js 24.22.1, Bun 1.4.5, Deno 2.9.8 natively (§1). Chrome and Edge ran with
`--mode=focused` (the test tab in front and focused), Firefox with `--mode=visible` (visible, not focused, at the start and
the end of every run).

Every number below is in `compare-t168b.txt`, printed by `tools/compare-t168b.mjs` from `<area>/out-t168b.tar.gz` and the
lab's macOS archives. "Windows" is one run; macOS is the range over its runs, with the count in brackets (macOS ran the
windowed Chrome cases once). The macOS server values come from linux arm64 containers on the Mac (§2), so the server rows
compare platforms, not only operating systems.

### 10.1 Windowed browsers (`browser/`)

| Case (Windows, 1 run) | rAF gap p90 ms, Windows / macOS | rAF gap max ms | LoAF of a 100 ms timer block, ms | Idle timer heartbeat p50 ms |
|---|---|---|---|---|
| `w-calib-chrome-focused` | 7.1 / 17.5–17.6 (3) | 255 / 263.5–264.8 (3) | 104.6 / 100.1–113.5 (3) | 4.6 / 4.5 (3) |
| `w-calib-edge-focused` | 7.3 / no macOS run | 253 | 100.1 | 4.6 |
| `w-calib-firefox-visible` | 7.1 / 17.5 (1) | 255.3 / 260.9 (1) | Firefox has no LoAF (0 entries on both) | 4.5 / 4.1 (1) |

- Trusted input in a visible window: INP (Interaction to Next Paint) estimate 256 ms in Chrome and Edge (macOS Chrome 288),
  248 ms in Firefox (macOS 248); 12 interactions each, as on macOS.
- Worker beside a blocked page (`w-worker`): main heartbeat largest gap 250.7 ms in Chrome, 250.6 ms in Edge (macOS Chrome
  252.1); the worker's heartbeat 250.1 ms in both (macOS 250.1).
- Support matrix: Chrome and Edge in a focused window list the same 15 entry types as macOS Chrome.
- Analysis, ours: the frame interval of about 7 ms is the PC's 144 Hz display (§5.2), against 60 Hz on the Mac, as headless
  Chrome, Edge and Firefox already showed here; blocks were reported the same way on both.

### 10.2 Page downloads in windows and the page extras (`download-browser/`)

| Case (Windows, 1 run) | Page MB/s, Windows / macOS | Largest heartbeat gap ms, Windows / macOS |
|---|---|---|
| Chrome focused `arrayBuffer` 256M | 281 / 1138 (1) | 88.5 / 136.5 (1) |
| Chrome focused `text` 256M | 301 / 947 (1) | 88.2 / 97.6 (1) |
| Chrome focused `json` 64M | 104 / 215 (1) | 418.3 / 242.3 (1) |
| Chrome focused `reader-discard` 256M | 267 / 2324 (1) | 17.4 / 44.5 (1) |
| Chrome focused `worker-json-clone` 64M | 43 / 87 (1) | 531.8 / 241.6 (1) |
| Chrome focused `arrayBuffer-blocked-after-call` 256M | 137 / 230 (1) | 1003.3 / 1002.3 (1) |
| Edge focused `json` 64M / `worker-json-clone` 64M | 102 / 39 (no macOS run) | 450.7 / 641.3 |
| Firefox visible `text` 256M / `json` 64M / `worker-json-clone` 64M | 158 / 70 / 36 (no macOS run) | 460 / 414 / 575.5 |
| Chrome headless `arrayBuffer` 256M at 50 MB/s | 49 / 48 (1) | 105.8 / 254.4 (1) |
| Chrome headless `arrayBuffer` 256M gzip | 231 / 149 (1) | 100.6 / 182 (1) |
| Chrome headless `arrayBuffer` 256M gzip + `RendererSideContentDecoding` | 243 / 273 (1) | 88.5 / 111.2 (1) |
| Chrome headless `blob` 1G | 234 / 798 (1) | 15.6 / 5.5 (1) |
| Chrome headless `reader-discard` 1G | 349 / 1972 (1) | 29.9 / 131.5 (1) |
| Firefox headless `arrayBuffer` 256M at 50 MB/s / gzip / `blob` 1G | 50 / 232 / 325 (macOS 50 / 314 / 645, 1 run each) | 6.5 / 5 / 5.8 (macOS 11.9 / 4.6 / 7.3) |

- The `blob()` and worker-transfer cases kept the page free on both (largest gap 5.1–7.3 ms in the three Windows browsers,
  5.3–5.5 ms in macOS Chrome).
- Analysis, ours: unlimited plain (not gzip) page downloads in Chrome were 2 to 9 times slower on this PC, and the server's
  send time grew the same way (865.4 against 142.4 ms for `arrayBuffer()` 256M); with gzip, Windows was faster (231 against
  149 MB/s), so which side set the pace was not examined. The end-of-body gaps of `arrayBuffer()`, `text()` and the 1 GiB reader were
  smaller than on macOS, while parsing (`json()`, a parsed object posted from a worker) cost about twice as much, as the
  native servers of §5.1 showed. At 50 MB/s the two platforms received at the same rate; Chrome's `arrayBuffer()` still ended
  with a 105.8 ms gap here. One run each: these are single comparison points, not ranges.

### 10.3 Native server extras (`download-server/`, Windows native against macOS containers)

| Case (Windows, 1 run) | MB/s, Windows / macOS | Probe gap max ms | Cheap request (pinger) max ms during the download |
|---|---|---|---|
| Node.js `node:http` discard 1 GiB | 685 / 2114–2475 (3) | 38.3 / 6.9–13.1 (3) | 34.5 / 4–6.6 (3) |
| Node.js `node:http` + SHA-256 per chunk 1 GiB | 271 / 1232–1268 (3) | 80.1 / 4.6–8.3 (3) | 81.3 / 5.7–9.5 (3) |
| Node.js `node:http` to a file 1 GiB | 541 / 867–881 (3) | 15.7 / 5.2–6.1 (3) | 2.6 / 1.8–4.2 (3) |
| Node.js HTTPS `fetch` `arrayBuffer()` 256 MiB | 263 / 632–786 (3) | 197.7 / 60.2–111.2 (3) | 190.7 / 60.2–111.4 (3) |
| Node.js `fetch` `json()` at 50 MB/s | 37 / 40–41 (3) | 696.2 / 422.3–473.3 (3) | 695.4 / 414.3–473.8 (3) |
| Node.js gzip `fetch` reader | 212 / 261–269 (3) | 10.9 / 15.2–16.6 (3) | 5.7 / 6.2–7.7 (3) |
| Bun `fetch` reader 1 GiB | 309 / 2835–3606 (3) | 17.4 / 4.5–4.9 (3) | 9.1 / 0.8–3.4 (3) |
| Bun HTTPS `node:http` discard 1 GiB | 634 / 2211–2335 (3) | 25.9 / 13–21.6 (3) | 14.2 / 6.9–16.1 (3) |
| Deno `node:http` discard 1 GiB | 677 / 2719–2876 (3) | 54.6 / 5.4–5.8 (3) | 223.4 / 39–44 (3) |
| Deno, same, `DENO_TOKIO_EVENT_INTERVAL=1` | 684 / 2561–2711 (3) | 53 / 5.2–8.7 (3) | 54 / 3.6–5.2 (3) |
| Deno HTTPS `node:http` discard 1 GiB | 374 / 1384–1505 (3) | 66.5 / 39.8–44.6 (3) | 364.3 / 74.1–108.5 (3) |
| Deno, same, `DENO_TOKIO_EVENT_INTERVAL=1` | 374 / 1461–1535 (3) | 77.5 / 38–61.4 (3) | 83.9 / 38.8–44.1 (3) |
| Deno gzip `fetch` reader | 84 / 353–371 (3) | 30.7 / 12.3–16.1 (3) | 537.2 / 9.7–17.6 (3) |

- At 50 MB/s the 256 MiB bodies arrived at 49–50 MB/s in every runtime on both platforms; the JSON body at 37 MB/s in Node.js
  (macOS 40–41).
- **Failed:** `win-deno-https-fetch-ab-256m-1`: Deno's `fetch` refused the lab certificate, `invalid peer certificate:
  Other(OtherError(CaUsedAsEndEntity))` (`download-server/deno-https-check/cause.out`; 3 of 3 sizes in a re-check outside the
  pass). `certs/cert.pem` on this PC is a CA (certificate authority) certificate (`ca=true`, `deno-https-check/cert-info.txt`):
  `tools/make-cert.sh` ran `openssl req -x509` with Git Bash's OpenSSL 3.5.9. Node.js and Bun, and Deno's `node:https`, accepted
  it. No Windows value exists for that case.
- Analysis, ours: the native Windows heartbeat and cheap-request numbers include the 15.5 ms timer steps of §5.1, so values
  under about 20 ms do not separate the platforms. Above that, the pattern of §5.1 holds on the extra cases: Deno's other
  sockets waited far longer natively (223.4 ms plain, 364.3 ms over HTTPS, 537.2 ms with gzip) and `DENO_TOKIO_EVENT_INTERVAL=1`
  cut the wait to 54 and 83.9 ms; Node.js's loop was held 80.1 ms in the SHA-256 case (4.6–8.3 ms in the Mac's containers)
  and 197.7 ms at the end of HTTPS `arrayBuffer()` (60.2–111.2 ms).
