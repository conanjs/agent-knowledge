# Lab folder `round-1203\w2-t31`: the two warm-up runs not already in `../out/` (T-31)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w2-t31\`, the lab folder of tracker item T-31 (static-route speed of `Bun.serve` with a real load generator), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `knowledge/bun/http-and-networking/bun-serve.md` (the session of 2026-12-03, 13:33:36 to 13:37:01 UTC+7). The doc's numbers come from the seven measured runs in `../out/`.

| File | What it is |
|---|---|
| `out/warmup_s.json`, `out/warmup_h.json` | oha's JSON report of the one 3 s warm-up per route (`/s` static, `/h` handler) that `../run.ps1` runs first and discards |

Every other file of the lab folder is already in `..`, byte for byte: `run.ps1`, `server.ts`, `out/run1..7_{s,h}.json` and `out/runlog.txt` (`run.console.txt` is the same text).

How to re-run: `../run.ps1`, alone on a quiet machine.

Left out: nothing.
