# Lab folder `jvm-go`: x86-64 container re-runs of Java, Go and PostgreSQL labs (2026-12-02)

Copied on 2026-12-03 from `D:\Company\labs-windows\jvm-go\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. The folder serves four topics, so it stays whole here instead of being split across their research folders.

All runs: 2026-12-02, 08:03 to 10:22 UTC (file times), on the Windows 11 x64 laptop in Docker Desktop linux/amd64 containers, the shell scripts started in `runner/` (`docker:29-cli` with Bash, `curl` and coreutils, talking to the host's Docker socket).

## What ran, and what it backs

| Folder | What ran | Research folder with the committed outputs | Backs | Tracker |
|---|---|---|---|---|
| `t99/` | `research/postgresql/concurrency-lab` on PostgreSQL 16.13, 17.12, 18.3 and 19.0 (`run-lab.ps1`), then `compare.mjs` against the macOS arm64 outputs | `research/postgresql/concurrency-lab/out-amd64/` (the outputs and `compare-with-arm64.txt`) | `knowledge/postgresql/locking-deep-dive.md`, `transactions-and-isolation-deep-dive.md`, `advisory-locks.md` (their x86-64 run, `out-amd64/`) | T-99 |
| `t98/` | `research/java/service-practices/run.sh core` and `jdbc` (twice) with pgJDBC 42.7.8 and PostgreSQL 18.7 | none: the doc quotes the values | `knowledge/java/jdbc-transactions-and-paging.md`, `service-lab.md`, `decision-map.md` | T-98 |
| `t64/` | `research/java/service-practices/bench.sh` (JMH 1.37 `LookupBench`), a tiny functional run and the quiet runs with the current and the earlier settings | `research/java/service-practices/out/jmh-amd64-2026-12-02*.txt` | `knowledge/java/measuring-java-work.md` | T-64 |
| `t82/` | `research/go/api-compat-lab` in `golang:1.27.4` (staticcheck SA1019 and apidiff) | `research/go/api-compat-lab/out/run-amd64.txt` (`t82/run-1.txt`) | `knowledge/go/best-practices/package-and-api-design.md` | T-82 |
| `verify-1.txt`, `verify-2.txt` | The repository checks (`pnpm run validate-docs && pnpm run test-tools`) before the commits | | | |

## Files

- Plain files: `runner/Dockerfile`, `t99/run-lab.ps1`, `t99/compare.mjs`.
- `out.tar.gz` (18 files, 538 KB unpacked): `t64/tiny-1.txt`, `t82/run-2.txt` (the second Go run), `t98/run-*.txt`, `t98/download/postgresql-42.7.8.jar.{asc,md5,sha1}` (the signature and checksums published with the pgJDBC jar), `t99/compare-1.txt` and `compare-2.txt`, `t99/run-lab.log`, `t99/lab/out/serverlog-full-*.txt` (the full server logs; the repository has the excerpts), `t99/lab/package-lock.json`, `verify-*.txt`; paths as in the lab folder.

Already in the repository, byte for byte, so not copied again: `gotools/Dockerfile` (`research/go/api-compat-lab/Dockerfile`), `t64/LookupBench.java`, `t64/quiet-*.txt`, `t82/run-1.txt`, `t99/compare-3.txt` and `compare-4.txt`, and the lab's copy of the concurrency lab in `t99/lab/` with its `out/`.

`t64/bench.sh` is kept here as a plain file: it is the version that ran (commit 916ce03 on `main`, the T-64 quiet run), while `research/java/service-practices/bench.sh` on this branch is a different version, with the Git Bash path handling of T-156 (`cygpath -m`, `MSYS_NO_PATHCONV`).

## How to re-run

Build the runner with `docker build -t runner runner/`, then start each script inside it with the Docker socket mounted, as the docs' lab notes say; `t99/run-lab.ps1` runs the concurrency lab from PowerShell 7 against Docker Desktop.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `t98/download/postgresql-42.7.8.jar` (1.1 MB) | Third-party binary (pgJDBC) | `run.sh` downloads it from Maven Central and checks its SHA-256; the `.sha1`, `.md5` and `.asc` files kept here are the ones Maven Central publishes with it |
| `t99/lab/node_modules/` (5,008 files, 28 MB) | Package cache | `npm ci` in the lab's copy of `research/postgresql/concurrency-lab` |
