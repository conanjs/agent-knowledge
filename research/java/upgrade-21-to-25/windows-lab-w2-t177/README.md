# Lab folder `round-1203\w2-t177`: the files not already in `../out/timing-win/` (T-177)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w2-t177\`, the lab folder of tracker item T-177 (JDK 21 against 25 start-up and heap timing, quiet wave), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `knowledge/java/upgrading-21-to-25.md` §13. Run: 2026-12-03, 06:38 UTC, alone on the machine, Windows 11 x64 native, Git Bash, Temurin 21.0.13.1+2 and 25.0.5.1+2.

| File | What it is |
|---|---|
| `work/build.txt` | The `javac` output of the timing build (two `sun.misc.Unsafe` warnings from `../UpgradeLab.java`) |
| `work/aot-create.txt` | The JDK 25 run that recorded the AOT configuration and created the AOT cache `app.aot` |

Every other output of the lab folder is already in `../out/timing-win/`, byte for byte: `timing.console.txt`, `work/startup-*.txt` and `work/footprint-*.txt`.

How to re-run: `bash research/java/upgrade-21-to-25/timing/timing.sh <temurin-21>/bin <temurin-25>/bin <new-dir> 21` under Git Bash, alone on the machine (the doc's §13 and its reference to `out/timing-win/timing.console.txt`).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `work/app.aot` (13.9 MB) | AOT cache, made from the JDK and `app.jar` | `timing.sh` creates it again |
| `work/app.jar`, `work/classes/` (7 files, 45 KB) | Build output | `timing.sh` builds them again |
