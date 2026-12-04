# Lab folder `round-1203\r1-t116`: the full outputs behind `../out/` (T-116)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\r1-t116\`, the lab folder of tracker item T-116 (diagnosing memory leaks, hangs and OutOfMemoryError with JDK tools), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `knowledge/java/troubleshooting-leaks-and-hangs.md`. Runs: 2026-12-03, 01:27 to 01:58 UTC (file times); the final pass 01:49:22 to 01:51:01 UTC (`out/final-window.txt`): `../diagnose.sh` natively on Windows 11 x64 with Temurin 21.0.13.1+2 (42 PASS) and in the `eclipse-temurin:21` and `:25` containers, and `../container.sh` (28 PASS).

`../out/` holds the console logs and the excerpts the doc quotes, cut from these outputs by `src/excerpts.sh`. This folder holds the outputs as the lab wrote them.

| Path | What it is |
|---|---|
| `src/excerpts.sh` | Builds the committed excerpt files in `../out/` from the full outputs |
| `src/html2txt.mjs` | Turned the saved documentation pages into text for reading |
| `out.tar.gz` (671 files, 13.2 MB unpacked): `out/win64-jdk21/`, `out/linux-jdk21-mnt/`, `out/linux-jdk25-mnt/`, `out/ctr-jdk21/` | The final pass: every step's output (class histograms, `jcmd` and `jstack` thread dumps, NMT (native memory tracking) reports, JFR recordings `*.jfr`, the files written on `OutOfMemoryError`, container limits and `dmesg`) |
| `out/old/` to `out/old4/` | The earlier passes of the same scripts, kept by the lab when a script changed |
| `out/final-window.txt`, `out/verify.log` | The start and end of the final pass; the repository checks run before the commit |
| `explore/` | The hand-run commands that came before `diagnose.sh`: deadlock, leak, native memory, virtual-thread dumps, and the out-of-memory cases `oom-a` to `oom-f` |

Already in the repository: `out/*.log` are `../out/container-jdk21.log` and `../out/diagnose-*.log`. Heap dumps were not kept by the lab, so none is here.

How to re-run: `bash research/java/troubleshooting/diagnose.sh` (native, any JDK) and `bash research/java/troubleshooting/container.sh` (needs Docker), as the doc's lab section says; then `src/excerpts.sh` with its two paths set.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `pages/` (52 files, 4.2 MB) | Saved third-party pages (JDK 21 and 25 documentation pages, among them the `java` and `jcmd` manuals and the troubleshooting guide, and two Docker Engine API files) and their text copies; the repository keeps no saved pages (`/research/**/cache/` is ignored) | The doc's References give each URL; `src/html2txt.mjs` turns a saved page into text |
| `classes/` and the `.class` files under `out/` (96 files, 239 KB) | Build output | `diagnose.sh` compiles `../*.java` again |
