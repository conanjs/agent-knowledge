# Lab folder `round-1203\w1-java-pg\t157`: the server logs not already in `../out/` (T-157)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w1-java-pg\t157\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. The other half of that lab folder, `t156\`, is in `research/java/service-practices/windows-lab-w1-t156/`.

Backs: `knowledge/postgresql/transactions-and-isolation-deep-dive.md` section 3.7 and tracker item T-157 (node-postgres reports `ECONNRESET` after server-side timeouts on Windows). Runs: 2026-12-03, 01:28 to 01:51 UTC (file times), Windows 11 x64 native, PostgreSQL 16.13, 17.12, 18.3, 18.7 and 19.0 from EDB's Windows x64 binary zips, started by `../servers.ps1`.

| Path in `out.tar.gz` (11 files, 59 KB unpacked) | What it is |
|---|---|
| `t157/logs/pg<version>-initdb.log`, `t157/logs/pg<version>-pg_ctl.log` | `initdb` and `pg_ctl start` output of each server |
| `t157/lab/package-lock.json` | The lock file of the lab's copy of `..` (`node-postgres` and its dependencies) |

Already in the repository, byte for byte: the lab's copy of `..` (`t157/lab/windows-reset/`: `close_modes.py`, `linux-compare.sh`, `probe.mjs`, `servers.ps1`, `out/`), `t157/lab/package.json` as `../../package.json`, and the server logs `t157/logs/pg<version>.log` as `../out/win-serverlog-<version>.txt`.

How to re-run: `../servers.ps1` with `-PgRoot` set to a folder of the EDB zips unpacked as `<version>\pgsql\bin`, then `node ../probe.mjs` (see `../../README.md` and the deep dive's section 3.7).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `t157/data/` (5 PostgreSQL clusters, 4,872 files, 210 MB) | Database data directories | `../servers.ps1` runs `initdb` again |
| `t157/lab/node_modules/` (5,008 files, 28 MB) | Package cache | `npm ci` in the lab's copy of `..` |
