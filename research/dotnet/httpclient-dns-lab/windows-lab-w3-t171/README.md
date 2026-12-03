# Lab folder `round-1203\w3-t171`: the files not already in `..` (T-193, which ran as T-171)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w3-t171\`, the lab folder of tracker item T-193 (HttpClient behind a slow DNS server on Windows), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. The work ran as T-171 before the round's tracker items were renumbered (T-168 to T-171 became T-190 to T-193), so the folder name and the logs say `t171`.

Backs: `knowledge/dotnet/app-model/httpclient-and-ihttpclientfactory.md`, How it works 13 to 15. Runs: 2026-12-03, Windows 11 x64 native with an NRPT rule sending one name to `dnsd` at 127.203.21.53 (`run-native-elevated.ps1`, elevated), and the Linux container run (`linux/`).

`out.tar.gz` (33 files, 60 KB unpacked, paths as in the lab folder):

| Path | What it is |
|---|---|
| `run-native-20261203-095934.log` | Log of the first elevated run, whose DNS server stopped partway (`../README.md` describes it; its probe outputs are `../out/windows-run1-*`) |
| `out-run1/` | That run's other outputs: the `dns-direct` and `pending-infinite` passes and the empty `web1`/`web2`/`dnsd` error and output files |
| `run-native-20261203-103328-dryrun.log`, `out-dryrun/` | The dry run before the final run |
| `out/*.err`, `out/web*.log` | The final run's empty error files and web server logs (its probe outputs are in `../out/`) |
| `linux/out/dnsd-linux.log` | The DNS server's log of the Linux container run |
| `test/` | A smoke test of starting `dnsd` and the two web servers (`dnsd.out`, `pids.txt`, empty `.err`/`.out` files) |

How to re-run: `../run-native-elevated.ps1` from an elevated PowerShell (it adds and removes the NRPT rule), see `../README.md`.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `bin/` (24 files, 846 KB), `linux/bin/` (18 files, 382 KB) | Build output | `run-native-elevated.ps1` and the Linux steps build them |
