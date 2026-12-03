# Lab: event-loop blocking in Node.js, Bun, Deno and browsers

The lab behind `knowledge/js-runtime/event-loop-blocking/` (two deep dives and four typed docs). It measured how to detect and
time event-loop blocking in each runtime and browser, and whether downloading a file blocks or occupies the main JavaScript
thread. Run on 2026-12-03 on an Apple M2 laptop (macOS 26.1, 8 cores); containers in the OrbStack Linux VM (8 vCPUs, 8 GB).

## Layout

| Path | What it holds |
|---|---|
| `BRIEF.md` | The research brief all agents shared: questions per area, lab rules, runtimes and images, network isolation |
| `WRITING.md`, `SYNTHESIS.md` | How the deep-dive parts, the two deep dives and the four typed docs were written |
| `lib/probe.mjs` | The portable heartbeat probe (`startHeartbeat`, `busyWait`, `runtimeInfo`) used by every area |
| `tools/` | `browser-run.mjs` (a script in a real browser page, throwaway profile), `quiet.sh` (one timing run: lab lock, load gate, `uptime` before and after), `timed.sh`, `run-pass.sh`, `resume-list.sh`, `run-list.sh`, `make-cert.sh` (throwaway local TLS certificate, git-ignored), `check-urls.mjs`, `delay-proxy.mjs` and `delay-proxy-check.mjs` (a user-level TCP proxy that delays every chunk, and its round-trip and integrity check; tracker T-169, run by `download-browser/dly-pass.sh`) |
| `<area>/` | One folder per area: `node`, `bun-deno`, `browser`, `download-server`, `download-browser`. Each holds its scripts, `pass.sh` (the Phase 2 commands), `findings.md` (Phase 1 notes: sources with quotes, preliminary results), `dd-part.md` (its part of a deep dive, from Phase 2), and `snippets/` where present |
| `<area>/out.tar.gz` | Phase 2 raw outputs: per run `<case>.out` (JSON lines), `.err`, `.rc` (exit code) and `.load` (load gate, `uptime` before and after) |
| `<area>/prelim.tar.gz` | Phase 1 (preliminary) raw outputs, run while other agents shared the machine |
| `pass.log`, `pass-conditions.txt` | When each part of the Phase 2 pass ran, and the machine state (load, battery, screen) at each start |
| `url-check.txt` | HTTP status of every URL the docs cite, checked on 2026-12-03 |

Extract the outputs in place to get the paths the docs name (for example `download-server/out/bun-fetch-ab-256m-1.out`):

```sh
cd research/javascript/event-loop-blocking
for a in node bun-deno browser download-server download-browser; do tar -xzf $a/out.tar.gz -C $a; tar -xzf $a/prelim.tar.gz -C $a; done
```

## The two phases

- **Phase 1** (2026-12-02 23:58 to 2026-12-03 00:45): five agents built the labs and ran each case once, with the machine
  shared (one-minute load 2.2 to 12.3). These numbers are preliminary; they stay in `findings.md` and `prelim.tar.gz`.
- **Phase 2** (2026-12-03): every `pass.sh` ran with nothing else of this lab running, one run at a time through `quiet.sh`
  (load gate: one-minute load below 3.0, waited for up to 45 s, then run anyway and logged). Server areas ran 00:46 to 01:29;
  headless Chrome and Edge from 03:42 to 09:59 (paused while the screen was locked); windowed Chrome and WebKit 09:41 to 09:51
  with the owner at the keyboard; Firefox 09:59 to 10:34 on Firefox 161.0.1 (the first attempt hung on Firefox's own updater,
  see `pass.log`). The docs quote Phase 2; where Phase 1 differed notably, the deep dives' Verification status says so.

## Re-running

From this folder: `sh tools/run-pass.sh node bun-deno download-server` (containers; no screen needed) and
`sh tools/run-pass.sh browser download-browser` (browsers; the screen must stay unlocked), then
`sh tools/run-pass.sh --windowed browser download-browser` with someone at the keyboard. Nothing is downloaded: the
containers run with `--network none`, the pages talk only to the runner's `127.0.0.1` server. Images and builds:
`node:24.22.1-bookworm-slim`, `oven/bun:1.4.5`, `denoland/deno:alpine-2.9.8`, Node.js 22.23.4/24.22.1/25.7.0 on macOS,
Chrome 158.0.8127.108, Edge 158.0.4370.45, Firefox 161.0.1, Playwright WebKit build 2311.
`download-server/pass.sh` first builds its git-ignored `data/` folder (payloads, and a Node.js binary copied from the local
image) if it is missing.
