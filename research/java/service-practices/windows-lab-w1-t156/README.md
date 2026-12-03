# Lab folder `round-1203\w1-java-pg\t156`: the Git Bash runs of `run.sh` and `bench.sh` (T-156)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w1-java-pg\t156\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. The other half of that lab folder, `t157\`, is in `research/postgresql/concurrency-lab/windows-reset/windows-lab-w1-t157/`.

Backs: `knowledge/java/service-lab.md` (the Git Bash run of 2026-12-03) and tracker item T-156 (make `run.sh` and `bench.sh` work under Git Bash on Windows). Runs: 2026-12-03 from 01:53 UTC, Windows 11 x64, Git Bash (bash 5.3.15), Temurin 21.0.13.1+2.

| File | What it is |
|---|---|
| `gitbash-all-1.txt` | `bash research/java/service-practices/run.sh all`: exit 0, 45 PASS |
| `gitbash-bench-1.txt` | `bash research/java/service-practices/bench.sh -f 1 -wi 0 -i 1 -r 100ms`: exit 0; a functional check, not a timing |

How to re-run: the two commands above from the repository root under Git Bash, with Docker running and `curl` on the `PATH`.

Left out: nothing.
