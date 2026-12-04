# T-202 re-run: was exit 137 the kernel's out-of-memory killer? (2026-12-04)

**What.** The m03 case of `../run-oom-container.sh` again (and m02, see Why), in named containers without `--rm`, so that `docker inspect` can read `State.OOMKilled` after the process exits.

**Why.** T-202 (tracker item, follow-up of T-200). The original run recorded only `exit: 137`. The text "(137 = SIGKILL from the kernel OOM killer)" on that line of `../out/linux-24.22.1-mem128m/results.txt` is the script's own `echo`, not a measurement. Six places in the docs read exit 137 as a kernel OOM kill:
- `knowledge/js-runtime/node-diagnostics-channel-and-reports-deep-dive.md` :17, :133 (⚠️) and :161;
- `knowledge/js-runtime/node-diagnostics-channel-and-reports.md` :17, :49 and :71.

The coordinator named m03 (`--max-old-space-size=512`). m02 (no heap flag, so the default 259 MiB heap limit) was added because :17 and :49 of the how-to and :17 of the deep dive describe that default case. It uses the same local image, so nothing is downloaded.

**How.** `run-oom.sh` runs each case as `run-oom-container.sh` does: `--network none --memory=128m --memory-swap=128m`, the original lab folder mounted at `/lab`, working directory `/lab/cases`, and `oom.js` with `--report-on-fatalerror --report-exclude-env --report-exclude-network`. Only the report directory differs: `/lab/t200-rerun/out/reports-<case>`. Two other changes: the containers are named (`t202-m03`, `t202-m02`) and have no `--rm`. The node output is kept unfiltered (the original dropped the native stack lines with `grep -v`). After each run the script saves `docker inspect` output: `{{.State.OOMKilled}} {{.State.ExitCode}}`, the full `{{json .State}}`, and the memory, swap, network and auto-remove settings. It also lists the report folder. `rm-containers.sh` removes the containers once the outputs are committed.

**Versions.**
- Image: `node:24.22.1-bookworm-slim`, local, ID `sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c` (`node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`). This is the original lab's digest. Node.js v24.22.1.
- Docker Desktop: server and client 29.9.2, linux/amd64, WSL 2 kernel 6.18.58.1-microsoft-standard-WSL2, cgroup v2.
- Host: Windows 11 Pro 10.0.26300 x64, Git Bash.

**Estimate.** The smoke step took seconds. Each OOM case should end within a minute: the original m02 and m03 ran inside one short script. Total under 5 minutes.

**Commands.**

```bash
./smoke.sh > out/smoke.txt 2>&1   # named container, limits applied, AutoRemove false; removed at the end
./run-oom.sh                      # out/m03.*, out/m02.*; containers kept
./rm-containers.sh                # after the outputs are committed
```

## Results

_Filled in after the run._

## Files

| File | Content |
|---|---|
| `smoke.sh`, `out/smoke.txt` | Smoke step: versions, `v24.22.1`, exit 0, `OOMKilled false`, limits `134217728 134217728 none false` |
| `run-oom.sh` | The m03 and m02 runs and their `docker inspect` captures |
| `rm-containers.sh` | Removes `t202-m03` and `t202-m02` |
