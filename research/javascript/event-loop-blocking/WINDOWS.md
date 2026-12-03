# Windows run of the event-loop-blocking lab (tracker T-106: Windows, x64, Linux in Docker, shaped network)

Brief for a Claude Code session on a Windows x64 PC. Written 2026-12-03 by the session that ran the lab on macOS. Read
`README.md` and `BRIEF.md` in this folder first; this file says only what differs on Windows.

## Goal

Re-run the lab's measurements on Windows x64 so the docs in `knowledge/js-runtime/event-loop-blocking/` can say what holds
there. The macOS run (2026-12-03, Apple M2) is the baseline; the Windows numbers are added beside it, never replacing it.
Questions to answer:
1. **Server runtimes on Windows (libuv on IOCP instead of epoll/kqueue):** the heartbeat floor of `setTimeout(fn, 1)`; the
   calibration of the heartbeat, `monitorEventLoopDelay` (R = 1, 10, 20) and ELU against blocks of 5, 20, 50, 100, 250 ms;
   which thread does the work of a 256 MiB download (Node.js `node:http` and `fetch`, Bun `fetch`, Deno `fetch`), the largest
   gap while streaming, and the end-of-body gaps of `arrayBuffer()` and `json()`.
2. **Browsers on Windows (Chrome, Edge, Firefox):** the support list and calibration of `longtask`, LoAF, Event Timing and
   the heartbeat (the `browser` area), and the download cases `arrayBuffer`, `blob`, `text`, `json`, `reader-discard`, the
   blocked page, and a Worker with transfer (the `download-browser` area).
3. **Linux in Docker Desktop (WSL2):** the container timer floor (macOS/OrbStack gave about 3 ms; is it the same in WSL2?).
   Note in the results that WSL2 is also a virtual machine, so this is a second VM, not bare metal.
4. **Shaped network:** the server download cases with `tc netem` on loopback inside Linux containers (method in §3).

## Rules

- Run only what is already installed. **Ask V in chat before any download or install** (a runtime, a Docker image, a
  browser, Playwright, a network-shaping tool). Record what could not run and why.
- No change to system settings, certificates, the registry or firewall. Throwaway browser profiles only.
- One timing run at a time; nothing else heavy running; 3 runs per timing case; record CPU load before and after each run
  (Windows has no load average: use `Get-Counter '\Processor(_Total)\% Processor Time'` or `typeperf`, and say which).
- Keep outputs as JSON lines, one file per run, in `research/javascript/event-loop-blocking/windows/<area>/out/`.
- Write in English. Do not edit the docs in `knowledge/`; the macOS session merges the results.

## 1. Porting the tools

The scripts in `<area>/` use `lib/probe.mjs` (portable) and are driven by POSIX `sh` scripts. On Windows:
- Use Git Bash for the `.sh` files if present, or write PowerShell equivalents in `windows/`.
- `tools/browser-run.mjs`: change the `BIN` paths to the Windows installs (for example
  `C:\Program Files\Google\Chrome\Application\chrome.exe`, `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`,
  `C:\Program Files\Mozilla Firefox\firefox.exe`); `screenLocked()` uses macOS `ioreg`: replace it with a check that the
  session is unlocked, or drop the guard for headless runs and record that it was dropped. Copy, do not edit, the shared
  tools: put the Windows versions in `windows/tools/`.
- `tools/quiet.sh` uses `uptime` and `bc`: replace the load gate with a CPU-percentage gate (for example wait up to 45 s for
  total CPU below 20 %), and log the value.
- Download-server per-thread CPU reads `/proc` (Linux only): on native Windows, use process-level CPU time
  (`process.cpuUsage()` for Node.js) and say that the per-thread split was not measured; in containers it works as is.

## 2. Which scripts

Start from each area's `pass.sh` (the exact commands of the macOS run) and keep the same case names with a `win-` prefix:
- `node/`: `eld-calibrate.mjs`, `probe-calibrate.mjs`, `timer-floor.mjs`, `elu-calibrate.mjs`, `api-matrix.mjs`.
- `bun-deno/`: `calib.mjs` (modes `hb` and `eld`), `timer-floor.mjs`, `api-matrix.mjs`.
- `browser/`: `support.js`, `calib.js`, `worker-main.js` through `browser-run.mjs` (headless; Firefox too).
- `download-server/`: `server.mjs`, `pinger.mjs`, `client.mjs`, `end-costs.mjs` (cases `http-discard`, `fetch-reader`,
  `fetch-ab`, `fetch-json`, `worker-ab`; 256 MiB and the JSON payload made by `prepare.mjs`).
- `download-browser/`: `case.sh` cases `calib`, `arrayBuffer`, `blob`, `text`, `json`, `reader-discard`,
  `arrayBuffer-main-blocked`, `worker-arrayBuffer-transfer` at 256M (64M for `json`).
- Containers (if Docker Desktop is installed): the same `node/` and `bun-deno/` timer-floor and calibration scripts in
  `node:24.22.1-bookworm-slim`, `oven/bun:1.4.5`, `denoland/deno:alpine-2.9.8` if those images are already present.

## 3. Shaped network (containers)

On the Mac this worked: an image with `tc` (iproute2) joined by the other containers through a shared network namespace.
```sh
docker run -d --name ns --network none --cap-add NET_ADMIN <image with tc> sleep 600
docker exec ns tc qdisc add dev lo root netem delay 25ms loss 1%
docker run --rm --network container:ns … server, pinger and client …
docker rm -f ns
```
If no local image has `tc`, ask V before pulling one.

## 4. Deliverables

- `research/javascript/event-loop-blocking/windows/`: the Windows tools, `pass.ps1` or `pass.sh` with the exact commands,
  `<area>/out/` packed as `<area>/out.tar.gz`, and `RESULTS.md` (builds and versions: Windows edition and build, CPU model,
  core count, Node.js, Bun, Deno, Docker Desktop and WSL2 kernel, browser versions; then per question of §Goal the measured
  values with run counts and CPU load, side by side with the macOS values quoted from the deep dives; and what did not run).
- Commit on the branch `claude/js-event-loop-blocking-125208` (or a branch named after it), push if this machine can, and
  message the macOS session "Event Loop blocking across JavaScript runtimes" with the branch name and a 15-line summary.
