# T-200 plan: the unverified claims left in the PR #61 docs (agent-knowledge `main` at 3db1bd7)

V asked on 2026-12-04 for a careful plan before any lab re-run for T-200, since these are important knowledge docs. This folder holds that plan. The triage below was read-only: nothing in `knowledge/` was edited and no lab was run while it was written. The runs came afterwards; see "Results" below.

## Results of the runs (added 2026-12-04, after V chose option (a))

V chose to run the 11 local labs (L1–L10, L12) and approved the L4 apt downloads. Each lab ran in its own worktree (`kb/t200-l<n>`). The coordinator re-read the cited raw-output lines before merging each lab into `kb/t200-plan`, and checked that the docs commit carries a "Reviewed with review-knowledge-doc" line. The raw outputs are in a `t200-rerun/` folder inside each original lab folder.

| Lab | T-200 items | Result | Corrections to the docs |
|---|---|---|---|
| L1 Rust 1.100.1 | #1, #2 | All ✅. Overflow inside a `const fn` follows `-C overflow-checks`, not `-O` (MIR shown) | The Reference rule is limited to `const`/`static` initializers |
| L2 Linux, WSL glibc 2.39 | #3 | 4 ✅, 2 corrected | `ps -L` prints the TGID under PID, not thread IDs. Ubuntu's TLS 1.2 floor comes from OpenSSL security level 2, not the config file |
| L3 Python 3.15.2 | #4, #5 | All ✅, plus case P5 | PyREPL ended with `exit()` drops the oldest history-file entry |
| L4 PostgreSQL 18.7 | #6, #7 | 5 ✅, 1 corrected | A failed pipeline block is ended by `ROLLBACK` or by `COMMIT` (tag `ROLLBACK`). Q6 measured a Sync after each of 10,000 inserts: median 8.136 s, against 0.166 s for one Sync |
| L5 Deno 2.9.8 (local part) | #10 (part) | ✅ except the "why exit 0" of offline `deno ci`, which stays ⚠️ | — |
| L6 Node 24.22.1 | #11 | ✅ `ERR_DLOPEN_DISABLED` in audit mode | — |
| L7 NestJS 12.6.3 | #12 | All ✅ | `rethrowUnhandled: true` turns a handler error into an `uncaughtException` (exit 1), so the old advice was unsafe |
| L8 .NET 10.0.12 | — | All ✅ | — |
| L9 Go 1.27.4 | — | ✅; run 4 of G4 stays partly ⚠️ | "67 standard-library packages" corrected to 72 |
| L10 k3s v1.36.7 | — | All ✅ | ConfigMap delays of 68.0–87.5 s in 5 runs, so "about a minute" understated the wait |
| L12 Bun 1.4.5 | — | All ✅ | The step-8 re-subscribe ran each handler twice; `unsubscribe()` first fixes it |

### Wave 2 (added 2026-12-04, after V said "Chạy phần khuyên", which means "run the recommended part", and approved the downloads)

V approved the recommended set: T-200 #8 and #10, L8-dl, the B list (T-201), and the "(analysis, ours)" pass (T-202). T-200 #9 (the Deno 2.8.x images) and L11 (Go modules) were left out as not worth the downloads. The coordinator re-checked each cited line and the review line before every merge.

| Run | Branch | Result | Corrections to the docs |
|---|---|---|---|
| L5-dl D6, D8, D9 (Deno 2.9.8) | `kb/t200-deno` | #8 ✅: the Debian image runs as uid 1993; the distroless image builds with `USER deno`, but `docker run` exits 125. The compiled image (style c) builds offline once the `denort` zip is in `DENO_DIR`. `lodash-es` 4.18.1 runs offline after one `deno install` | The style-c image needs `LD_LIBRARY_PATH` (`libdl.so.2` missing) |
| #10 from the Deno v2.9.8 source | `kb/t200-deno` | ✅: `deno ci` forces `--frozen`, which fails only when the lockfile changes. The `jsr:` entry with no version found is skipped, and an empty lockfile gaining the workspace section is not counted as a change, so the exit is 0. The non-empty-lockfile case stays ⚠️ (not run) | `loader-hooks-deep-dive.md` §2 diagram: the `--import` files run before the graph is built |
| L8-dl .NET OpenAPI | `kb/t200-oapi` | All 4 ✅: `openapi` is `3.1.1`; Production gives 404; an `IResult` handler gets a 200 with no content; build-time generation is on by default once the package is referenced | — |
| T-201 js, dotnet, sys, cloud, deno | `kb/t201-*` | 4 + 10 + 11 + 10 + 4 claims settled from pinned source (excerpts in `research/_audit/t201-sources-2026-12-04/<group>/`) | sys: the `http.client` proxy claim. cloud: the proxy/xDS row |
| T-202 "(analysis, ours)" pass | `kb/t202` | 68 lines classified: 8 reasoning-only claims and 17 claims a short lab could settle got ⚠️, 17 already backed by a cited source kept no ⚠️, 26 advice or framing lines kept their label. 28 ⚠️ and 16 ✅ added; 6 typed docs and 5 deep dives moved from `verified` to `draft` (KD-2). Follow-up: the exit 137 claim, ✅ in 6 places on the script's own echo, now rests on `docker inspect` `OOMKilled=true` for m02 and m03 (`research/js-runtime/node-diagnostics-channel-2026-12-04/t200-rerun/`); 2 lines of `applying-migrations.md` corrected. Record: `research/_audit/t202-markers-2026-12-04/` | — |

**Rule breaks in wave 2:**
- **t201-cloud made shallow clones of the source repositories** (about 11 MB) into the session scratchpad. The download approval did not name them; they were disclosed to V.
- **The permission check refused `pnpm install --frozen-lockfile` again** (OpenAPI and Deno runs). The agents used `--offline`, with 0 packages downloaded.

**Left open (the wave 1 list below, before wave 2):**
- T-200 #8 and #9 (Deno Debian and distroless images; 2.8.x `register()`) need the L5-dl downloads. Sizes looked up on 2026-12-04 from the registry manifests, without pulling:

  | Download | Size |
  |---|---|
  | `denoland/deno:debian-2.9.8` | 69.6 MiB compressed |
  | `distroless-2.9.8` | 51.3 MiB |
  | `alpine-2.8.1` | 51.2 MiB |
  | `alpine-2.8.3` | 49.0 MiB |
  | `denort` | size unknown (chunked response) |
  | `lodash-es` 4.18.1 | 634,630 bytes unpacked |

- L8-dl, the .NET OpenAPI packages:

  | Package | Size |
  |---|---|
  | `Microsoft.AspNetCore.OpenApi` 10.0.12 | 173,718 bytes |
  | `Microsoft.Extensions.ApiDescription.Server` 10.0.12 | 5,292,504 bytes |
  | `Microsoft.OpenApi` 2.12.0 | 710,582 bytes |

- L11, the gRPC run: 22,297,399 bytes of Go modules.
- The 38 claims in the B list (§4).
- The 3 claims in the D list (§5).
- The "(analysis, ours)" lines without ⚠️ (flag 2).

**Rule breaks during the runs:**
- **L10 pulled two images from Docker Hub without approval:** `rancher/mirrored-pause:3.10.2` (331,827 bytes) and `rancher/mirrored-coredns-coredns:1.15.0` (24,874,896 bytes).
  - The local image files exported from the old cluster volume were truncated, so containerd pulled them. The digests are the original lab's.
  - Evidence: `research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/out/03-image-import-failure.txt`.
- **L3 and L2 replaced raw outputs instead of keeping them.** L3 deleted its first P5 run (same results, four cases). L2 kept only the second full run (06:09:44Z), not the first (06:05Z, same results). After L3, the brief gained a rule to keep superseded runs in `out/superseded/`, and the later labs did.
- **`pnpm install --frozen-lockfile` was refused by the permission check in L4 and L10.** Both agents used `--offline` from the local store instead (0 packages downloaded).

- **Who:** a Claude Code subagent (Opus 5.5) did the triage on Windows 11 on 2026-12-04. The coordinating session then spot-checked it, and all of these matched:
  - `js-runtime/node-permission-model.md:42`;
  - `rust/project-structure/cargo-config-build-cache-deep-dive.md:101`;
  - `nestjs/application/application-techniques-deep-dive.md:87`;
  - the `docker images` and `docker volume ls` lists (`d1-gomod` is gone);
  - the missing README in `research/linux/threads-and-futexes-2026-12-04/`.
- **Raw lists (`out/`):**
  - `pr61-files.txt`: the 168 files PR #61 changed under `knowledge/` (`git diff --name-only f3be722 3db1bd7 -- knowledge`).
  - `all.txt`: every `⚠️` line in those files.
  - `live.txt` / `items.txt`: the live markers, and the items plus the T-200 lines that carry no marker.
  - `footers.txt` / `f2.txt` / `marks.txt`: per-file footer counts and marker counts.
  - `files.txt`: the files searched.
  - `paths.txt`: every `research/` path the 168 files cite, used to check that each one exists.
- **Times** are estimates, not measurements. The "write + review" column in §3 (40 min to 1 h 30 per lab) came from the triage agent and is too high; see "Time estimate, corrected" below.
- **Method:** normal subagents (one per lab), each given a brief, running the lab, editing its docs and running the `review-knowledge-doc` skill; not the `research-orchestrator` agent, which is for new research runs.

### Time estimate, corrected on 2026-12-04 (from measured agent times)

Measured from the subagent transcripts of this session (`out/review-agent-times.txt`; wall time, first to last entry):

- **Review only (`review-knowledge-doc`, PR #61):** each of the 7 group reviewers took 701–1,412 s, which is 12–24 min per group of 17–33 files:

  | Group | Topic | Files | Wall time |
  |---|---|---|---|
  | A | NestJS | 33 | 922 s |
  | B | Python | 22 | 1,335 s |
  | C | Java, Kubernetes | 23 | 1,412 s |
  | D | .NET, EF Core | 18 | 979 s |
  | E | PostgreSQL | 17 | 1,145 s |
  | F | Go, Rust, Linux | 24 | 975 s |
  | G | JS, Deno, Bun, gRPC | 29 | 701 s |

  A and F/G used sub-reviewers of 386–634 s each. That is about 0.5–1.4 min of wall time per file.
- **Lab plus docs, whole item (2026-12-04 rounds, without the review):** T-184 14 min, T-140 21 min, T-97 22 min, T-65 41 min (`research/_audit/agent-time-and-checks-2026-12-04/out/per-agent-2026-12-04-rounds.txt`).
- **So per T-200 lab** (2–5 docs touched): run 1–12 min, plus writing about 10–25 min, plus review about 5–10 min, which is roughly **20–45 min per lab**, not 1 h+.
  - The 11 local labs run 3–4 at a time take about **1.5–2.5 h** of wall time.
  - Cases that measure time (L4 Q6 pipelining, L10 K2 ConfigMap delays) run alone, with no other heavy job.
- These are still estimates. The measured agents did similar but not identical work.
- **Run rules for T-200:**
  - one lab per stage, smoke step first, commit raw output per stage;
  - the same image digests and toolchains as the original labs;
  - downloads (the -dl rows) only after V approves each one;
  - `review-knowledge-doc` on every changed doc before its commit;
  - old text kept in "Corrected on <date>" notes.

Paths below are relative to `knowledge/` unless they start with `research/`. "dd" = the file's `-deep-dive.md`.

## 1. Counts

**How counted.** `grep -n '⚠️'` over the 168 files: 208 lines. 78 are the footer line "Verified: N claims (✅) · Unverified: M claims (⚠️)". The other 130 lines hold 132 ⚠️ (two lines hold two: `postgresql/pipelining-deep-dive.md:92`, `python/python-versions-and-support-deep-dive.md:84`). 7 of those 132 are **not live markers** (a correction note quoting the old marker, or an index line describing the deep dive):

| Not a live marker | Why |
|---|---|
| `bun/system-apis/s3-and-redis-deep-dive.md:184` | "Corrected… this cell ended 'not tried with POST ⚠️ unverified'" |
| `dotnet/app-model/web-security-deep-dive.md:126` | "Corrected… this was marked ⚠️ unverified"; now ✅ |
| `grpc/reliability/deadlines-cancellation-retries-deep-dive.md:67` | "Upgraded… from ⚠️ unverified (analysis, ours)"; now ✅ |
| `grpc/reliability/deadlines-cancellation-retries-deep-dive.md:180` | "Upgraded… from ⚠️ unverified"; now ✅ |
| `nestjs/application/index.md:15`, `nestjs/fundamentals/index.md:19`, `nestjs/microservices/index.md:15` | Index rows saying "two/three claims of our own analysis are marked ⚠️"; counts match the deep dives (2, 3, 2) |

**Live markers: 125** on 123 lines in 47 files. 82 of the 123 lines contain "analysis, ours" (76 with the phrase inside the ⚠️ parenthesis or next to it), not 51.

**Footer cross-check.** 15 files carry a non-zero footer (all 10 typed docs with markers + 5 Python deep dives); the footer's Unverified number equals the ⚠️ count in every one (sum 32). The other 93 markers sit in deep dives with no footer (the deep-dive schema has none), so nothing cross-checks them. All 78 footers pass the validator's KD-9 count check (`validate-knowledge.mjs`: PASS, 5 warnings, none KD-9).

Classes: **A** = a run settles it, no download; **A-dl** = a run settles it but needs a download (named in §3); **B** = a doc, spec or source file settles it; **C** = our own analysis or advice, fine to keep labelled; **D** = needs something outside this machine.

| Topic | A | A-dl | B | C | D | Live markers |
|---|---|---|---|---|---|---|
| Bun | 4 | 0 | 3 | 0 | 1 | 8 |
| Deno | 5 | 4 | 4 | 1 | 1 | 15 |
| .NET | 4 | 4 | 10 | 5 | 0 | 23 |
| Go | 4 | 0 | 1 | 2 | 0 | 7 |
| gRPC | 0 | 1 | 5 | 4 | 0 | 10 |
| Kubernetes | 3 | 0 | 3 | 4 | 0 | 10 |
| Linux | 2 | 0 | 3 | 0 | 0 | 5 |
| NestJS | 2 | 0 | 1 | 5 | 0 | 8 |
| PostgreSQL | 3 | 4 | 3 | 7 | 1 | 18 |
| Python | 8 | 0 | 3 | 4 | 0 | 15 |
| Rust | 2 | 2 | 2 | 0 | 0 | 6 |
| **Total** | **37** | **15** | **38** | **32** | **3** | **125** |

Plus **5 T-200 items with no ⚠️ marker at all** (§2), all A or A-dl.

## 2. T-200 `next:` items → rows

| # | T-200 item | Where (file:line) | Marker? | Class | Lab (§3) |
|---|---|---|---|---|---|
| 1 | Rust: Cargo fingerprint with the default `target/` dir | `rust/project-structure/cargo-config-build-cache-deep-dive.md:101` | ⚠️ | A | L1 R1 |
| 2 | Rust: `const X: u8 = 255 + 1` under `-O` | `rust/traits-and-generics/const-evaluation-deep-dive.md:100` | ⚠️ | A | L1 R2 |
| 3 | Linux: robust mutex whose owner dies while another task is blocked | `linux/processes/threads-and-futexes-deep-dive.md:212`, `linux/processes/threads-and-futexes.md:76` | **none** (scope note "was not run") | A | L2 X1 |
| 4 | Python: multi-phase module without `Py_mod_multiple_interpreters` in an own-GIL interpreter | `python/concurrency/subinterpreters-deep-dive.md:135` | ⚠️ | A | L3 P1 |
| 5 | Python: `-i` with PyREPL and `PYTHONSTARTUP` | `python/tooling/interactive-shell-deep-dive.md:47` (also typed `python/tooling/interactive-shell.md:55–56`, no ⚠️) | ⚠️ | A | L3 P2 |
| 6 | PostgreSQL: `pg_prove` one session per file | `postgresql/testing-database-code-deep-dive.md:61` | ⚠️ | A (B alt: `pg_prove` source) | L4 Q1 |
| 7 | PostgreSQL: DDL rolled back inside the pgTAP transaction | `postgresql/testing-database-code-deep-dive.md:112` | ⚠️ | A | L4 Q2 |
| 8 | Deno: Debian and distroless images | `deno/advanced/docker-and-ci-deep-dive.md:62, 133, 157, 165`; `deno/advanced/docker-and-ci.md:41` | **none** (✅ from Dockerfiles, "not run") | A-dl | L5 D6 |
| 9 | Deno: 2.8.x `register()` | `deno/advanced/loader-hooks-deep-dive.md:91` | **none** ("was not tested") | A-dl (+A for `--experimental-loader` on 2.9.8) | L5 D7, D5 |
| 10 | Deno: why offline `jsr:` `deno ci` exits 0 | `deno/modules/supply-chain-trust-policy-deep-dive.md:172` | ⚠️ | A (B alt: Deno source) | L5 D4 |
| 11 | Node: native addons in permission audit mode on 24.22.1 | `js-runtime/node-permission-model-deep-dive.md:40, 87, 91`; `js-runtime/node-permission-model.md:42` | **none** ("probably fails… (analysis, ours…; not run)"; typed footer says Unverified 0) | A | L6 N2 |
| 12 | NestJS: CQRS `rethrowUnhandled` | `nestjs/application/application-techniques-deep-dive.md:87`; `nestjs/application/events-cqrs-and-queues.md:41` | **none** (only the "without `rethrowUnhandled`" case is ✅) | A | L7 E1 |

Every T-200 item is covered. T-200 lists 12 items; the review left ~40 more A items it did not list (§3).

## 3. Labs (A and A-dl items)

Machine check, 2026-12-04: `rustc 1.100.1`, `cargo 1.100.1`, host Python 3.12.7 (pyenv-win; 3.13.0 also installed), node v24.22.1 (nvm; also 25.7.0, 22.23.4), `dotnet` SDK 10.0.401 with runtimes 10.0.12, `bun` 1.4.5, `kubectl` v1.36.1 (Docker Desktop's), Docker Engine 29.9.2. **Not on the host:** `deno`, `go`, `kind`, `psql`, `pg_prove`, `gcc` (each lab used containers). WSL `Ubuntu-24.04`: kernel 6.18.58.1-microsoft-standard-WSL2, glibc 2.39-0ubuntu8.8, Python 3.12.3, OpenSSL 3.0.13, `perf` present, **no `strace`, no `gcc`**.

Local images and digests (`docker images --digests`), each equal to the digest its lab README records where one is recorded: `python:3.15` 9a432b7f… (3.15.2), `postgres:18` 64c8b0d3… (18.7), `golang:1.27.4` 6c84d962…, `rancher/k3s:v1.36.7-k3s1` 554a0067…, `node:24.22.1-bookworm-slim` be8204d4…, `oven/bun:1.4.5` 3aa040e5…, `redis:8` 56a17377…, `chrislusf/seaweedfs:4.56` 01e431db…, `denoland/deno:alpine-2.9.8` 75749604…, also `postgres:17`, `nats:2.15.3`, `eclipse-temurin:21/25-jdk`, an untagged `mcr.microsoft.com/dotnet/sdk`. Docker volumes: `c2-gomodcache` (20 MB, has `golang.org/x/tools` etc., **no grpc, no client-go**), `e1-npm-cache` (106 MB, has `@nestjs/cqrs` 12.1.3 and `class-transformer` entries), `e2-npm-cache`. **`d1-gomod` is gone** (the gRPC and CRD labs' Go modules). NuGet: no global `~/.nuget/packages`; the gRPC/SignalR packages are in `D:\Company\labs-windows\round-1204\docs-d2\nuget` (113 MB).

Times: "run" is wall time of the cases once prerequisites are in place; "write + review" covers editing the docs, committing raw output, and the `review-knowledge-doc` pass. Both are estimates; the lab READMEs give the original run times quoted.

| Lab | Cases (smoke first) | Prerequisites / downloads | Run | Write + review | Docs touched | Claims settled |
|---|---|---|---|---|---|---|
| **L1 Rust** (host, match rustc/cargo 1.100.1, `x86_64-pc-windows-msvc`, private `CARGO_HOME`, `CARGO_NET_OFFLINE=true` as `research/rust/cargo-config-2026-12-04/run.sh`) | Smoke: `rustc -vV; cargo -V` = 1.100.1. **R1** copy `ws/` to `build/ws-default`, drop `build.target-dir` from its `.cargo/config.toml` and use a `CARGO_HOME` config without `target-dir`; `cargo metadata` shows `<pkg>/target`; `cargo build --offline -v` twice → record `Fresh`/`Dirty`. **R1b** same with `--config 'build.target-dir="target"'` (separates "named target" from "default"). **R2** new `src/c18`: `const X: u8 = 255 + 1;` debug and `-O` (record whether the `arithmetic_overflow` lint or E0080 stops it); `c19` the same as `static`; `c20` `add_one(255)` const with `-O -C overflow-checks=on` and debug `-C overflow-checks=off` (tests the "crate's overflow-check setting" reading) | All present. No download | ~2 min (README: cargo lab ~20 s) | 45 min | `rust/project-structure/cargo-config-build-cache-deep-dive.md` §3.7 table; `rust/project-structure/cargo-config-and-cross-compilation.md:126` (maybe a row); `rust/traits-and-generics/const-evaluation-deep-dive.md` §3.4; `rust/traits-and-generics/const-evaluation-and-const-generics.md:46` | `cargo-config-build-cache-deep-dive.md:101`; `const-evaluation-deep-dive.md:100` (T-200 #1, #2) |
| L1 optional (A-dl) | `rustup target add wasm32-unknown-unknown`, build `c05b_wasm_lib.rs`; `rustup target add x86_64-unknown-linux-musl aarch64-unknown-linux-musl`, link with `rust-lld`, `file` the binaries | rust-std for those 3 targets: size **unknown**; V's approval | ~3 min after download | 30 min | same two deep dives §3.5 / "Not run" | `const-evaluation-deep-dive.md:106`; `cargo-config-build-cache-deep-dive.md:142` |
| **L2 Linux/WSL** (`Ubuntu-24.04`, kernel 6.18.58.1, glibc 2.39, Python 3.12.3: same as `research/linux/threads-and-futexes-2026-12-04/run-all.out.txt`) | Smoke: `sh smoke.sh` (versions). **X1** extend `futex_lab.py` section E: child locks a process-shared robust mutex; a parent thread blocks in `pthread_mutex_lock` (confirm via `/proc/<pid>/task/<tid>/syscall` as A4 does); child exits; record the waiter's return (130?), the word as the waiter sees it (`FUTEX_WAITERS` kept or not), then `consistent`/`unlock`. **X2** `command -v strace gcc` into the output (pre-check today: both absent). **X3** `ps -L -o pid,lwp,comm` and `top -H -b -n1` on a 2-thread Python process. **X4** `zcat /usr/share/doc/python3.12/changelog.Debian.gz \| head -60` (file exists). **X5** `python3 -c` print `ssl.create_default_context().minimum_version`, `.security_level`, `ssl.OPENSSL_VERSION`; save `/etc/ssl/openssl.cnf` protocol lines (none today); handshake of the default client context against a local server limited to TLS 1.1 with `@SECLEVEL=0` | All present. No download | ~5 min (smoke ~1 min) | 1 h 15 | `linux/processes/threads-and-futexes-deep-dive.md` §4 E and §5 rows 180/220; `linux/processes/threads-and-futexes.md:76`; `python/python-versions-and-support-deep-dive.md` §4.1, §6; `python/standard-library/network-clients-and-pickle-deep-dive.md:116`; `python/standard-library/sockets-and-network-clients.md:77` | `threads-and-futexes-deep-dive.md:212` + `threads-and-futexes.md:76` (T-200 #3); `threads-and-futexes-deep-dive.md:180, 220`; `python-versions-and-support-deep-dive.md:84` (2nd marker), `:112`; `network-clients-and-pickle-deep-dive.md:116`; `sockets-and-network-clients.md:77` |
| **L3 Python 3.15.2** (`python:3.15` digest 9a432b7f…, gcc 14.2.0 in image, as `research/python/subinterpreters-2026-12-04/` and `interactive-shell-2026-12-04/`) | Smoke: `python -VV`. **P1** `multiphase_noslot.c` (multi-phase init, no `Py_mod_multiple_interpreters` slot), gcc in image; import in the main interpreter, then in `concurrent.interpreters.create()` (own GIL) → record ImportError text or success. **P2** `drive_repl.py`: `python -i` with `PYTHONSTARTUP` setting `sys.ps1='py> '` → which prompt appears; contrast `PYTHON_BASIC_REPL=1 python -i`. **P3** type the paste-mode function line by line in normal mode (blank line inside). **P4** after a colon, type 4 spaces yourself → count spaces | All present. No download | ~3 min | 1 h | `python/concurrency/subinterpreters-deep-dive.md` §4; maybe `python/concurrency/subinterpreters.md:49`; `python/tooling/interactive-shell-deep-dive.md` §3, §4, §6; `python/tooling/interactive-shell.md:55–56` | `subinterpreters-deep-dive.md:135` (T-200 #4); `interactive-shell-deep-dive.md:47` (T-200 #5), `:120`, `:150` |
| **L4 PostgreSQL 18.7** (`postgres:18` digest 64c8b0d3…, as `research/postgresql/*-2026-12-04/`) | Smoke: `SELECT version()`. **Q1** two pgTAP files each `diag(pg_backend_pid())`, `pg_prove -v` → distinct PIDs? **Q2** pgTAP file: `CREATE TABLE`, `ALTER TABLE accounts ADD COLUMN`, `has_table`/`has_column`, `finish()`+`ROLLBACK`; then `psql` `\d` → gone? **Q3** role with SCRAM password; `SET password_encryption='md5'`; `rolpassword` prefix unchanged; `ALTER ROLE … PASSWORD` → new prefix. **Q4** rows `{"a":1}`, `{"b":1}`; `count(*) WHERE NOT (doc @? 'strict $.b')` vs `WHERE (doc @? 'strict $.b') IS NOT TRUE`. **Q5** psycopg pipeline: failing segment, then `ROLLBACK`, then a statement → succeeds. **Q6** 10,000 inserts, Sync after each vs one Sync, 3 runs, wall time | Image present. **Downloads (apt, inside the container):** `postgresql-18-pgtap` 1.3.4 + `libtap-parser-sourcehandler-pgtap-perl` 3.37 = 98.6 kB (from `testing-db-code` README); `python3-psycopg`, `python3-psycopg-c` 3.2.6 (735 KiB + 1,297 KiB installed) + deps "about 10 MiB installed" (`pipelining` README; download size unknown) | ~5 min, most of it apt (READMEs: 1 min each) | 1 h 30 | `postgresql/testing-database-code-deep-dive.md` §3, §4 table; `postgresql/client-authentication-deep-dive.md` §3; `postgresql/jsonb-querying-and-indexing.md` §3, §5; `postgresql/pipelining-deep-dive.md` §3, §5 | Q1 `testing-database-code-deep-dive.md:61` (T-200 #6); Q2 `:112` (T-200 #7); Q3 `client-authentication-deep-dive.md:72`; Q4 `jsonb-querying-and-indexing.md:73, 136`; Q5 `pipelining-deep-dive.md:80`; Q6 `pipelining-deep-dive.md:152` |
| **L5 Deno 2.9.8, local** (`denoland/deno:alpine-2.9.8` digest 75749604…, `--network none`, as `research/deno/*-2026-12-04/run*.sh`) | Smoke: `deno --version` = 2.9.8 / V8 15.0.245.2-rusty / TS 6.0.3. **D1** `cat /etc/alpine-release`; `stat -c %s /bin/deno`. **D2** lab app with `/health` returning 500 + the docs' `HEALTHCHECK` → `docker inspect` health status. **D3** `deno test --coverage=cov/`, then `deno fmt --check` with `"fmt": {"exclude": ["cov/"]}` → exit code. **D4** in a copy of `research/deno/trust-policy-2026-12-04/t3` (lockfile missing the `jsr:` entry): `deno ci -L debug` and `deno install --frozen -L debug` offline → where resolution fails and why exit 0; diff the lockfile. **D5** `--experimental-loader` with an async `register()` hook on 2.9.8 | Image present. No download | ~5 min | (shared with L5-dl) | `deno/advanced/docker-and-ci-deep-dive.md` §3, §4, §5; `deno/modules/supply-chain-trust-policy-deep-dive.md` §5 table; `deno/advanced/loader-hooks-deep-dive.md` §3.5 | D1 `docker-and-ci-deep-dive.md:90, 123`; D2 `:78`; D3 `:126`; D4 `supply-chain-trust-policy-deep-dive.md:172` (T-200 #10); D5 `loader-hooks-deep-dive.md:91` (2nd half) |
| **L5-dl Deno downloads** (approval needed) | **D6** Debian and distroless 2.9.8 images: `id deno` on Debian (uid 1993?); a `USER deno` build on distroless → fails? numeric `USER` works. **D7** a 2.8.x image (2.8.1, and the newest 2.8.x): `module.register()` async hook runs? (`virtual:async` case from `loader-hooks` lab). **D8** `denort-x86_64-unknown-linux-gnu.zip` → build `Dockerfile.compile`. **D9** with network, `deno install` then the c4b case offline | Downloads: Deno Debian and distroless 2.9.8 images, one or two 2.8.x images (exact tag names to confirm on Docker Hub; sizes **unknown**); `denort` zip from dl.deno.land (size unknown); `lodash-es@4` from npm (size unknown) | ~10 min after pulls | 1 h 30 (L5 total) | `deno/advanced/docker-and-ci-deep-dive.md` §3, §5 "Not run"; `deno/advanced/docker-and-ci.md:41`; `deno/advanced/loader-hooks-deep-dive.md` §3.5, §3.6; `deno/advanced/loader-hooks.md:50, 69` | D6 `docker-and-ci-deep-dive.md:62, 133, 157, 165`, `docker-and-ci.md:41` (T-200 #8); D7 `loader-hooks-deep-dive.md:91` (T-200 #9); D8 `docker-and-ci-deep-dive.md:70, 163`; D9 `loader-hooks.md:50, 69` |
| **L6 Node 24.22.1** (`node:24.22.1-bookworm-slim` digest be8204d4…, `--network none`, as `research/js-runtime/node-permission-model-2026-12-04/run-lab.mjs`) | Smoke: `node -v`. **N2** no compiler needed: `process.dlopen({exports:{}}, '/usr/lib/x86_64-linux-gnu/libc.so.6')` under (a) no flags, (b) `--permission`, (c) `--permission-audit` with a subscriber on `node:permission-model:addon`, (d) `--permission-audit --allow-addons` → record error code (`ERR_DLOPEN_DISABLED` vs a dlopen error such as "did not self-register") and messages. Caveat: a real addon was never loaded; the gate is checked before `dlopen`, per the cited `env.cc` | Present. No download. Optional contrast on 26.14.0: needs a 26.14.0 image or install (size unknown) | ~1 min | 40 min | `js-runtime/node-permission-model-deep-dive.md` §2 table, §3 Audit mode step 5; `js-runtime/node-permission-model.md:42` | `node-permission-model-deep-dive.md:40, 87, 91`; `node-permission-model.md:42` (T-200 #11) |
| **L7 NestJS 12** (`node:24.22.1-bookworm-slim` + volume `e1-npm-cache`, `package-lock.json` of `research/nestjs/application-techniques-2026-12-04/` and `fundamentals-pipeline-2026-12-04/`) | Smoke: `npm ci --offline` + existing smoke probe. **E1** CQRS event handler that throws, with `CqrsModule.forRoot({ rethrowUnhandled: true })`: does `commandBus.execute()` reject, or is it an unhandled rejection / process exit? **E2** `ClassSerializerInterceptor` on `{ items: [new UserEntity()] }`, `{ a: { b: new UserEntity() } }`, and a mixed array → `@Exclude()` field present? **E3** request-scoped provider found through `DiscoveryService`: compare `wrapper.instance` with the instance injected in a request (identity) | Image + cache present; whether `npm ci --offline` succeeds from `e1-npm-cache` is **unconfirmed** (if not, a registry install like the original: "added 119 packages", "added 158 packages") | ~5 min | 1 h | `nestjs/application/application-techniques-deep-dive.md` §4 row 87; `nestjs/application/events-cqrs-and-queues.md:41`; `nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md` §6 | E1 `application-techniques-deep-dive.md:87`, `events-cqrs-and-queues.md:41` (T-200 #12); E2 `fundamentals-and-pipeline-deep-dive.md:113`; E3 `:116` |
| **L8 .NET 10, local** (host SDK 10.0.401, runtime 10.0.12, as `research/dotnet/*-2026-12-04/run-windows.ps1`) | Smoke: `dotnet --info` matches `dotnet-info-windows.txt`. **N1** list `%LOCALAPPDATA%\Microsoft\dotnet\packs` into the output (pre-check today: only `Microsoft.NETCore.App.Host.win-x64` among host packs). **N2** SecLab: get antiforgery cookie + token, replace the key-ring folder (`dp`), restart, post the form → 400? **N3** SignalR: join a group, force a reconnect, send to the group → received? then rejoin in `Reconnected` → received? | All present (packages in `D:\Company\labs-windows\round-1204\docs-d2\nuget`). No download | ~5 min (README: ~1 min per lab) | 1 h 30 (with L8-dl) | `dotnet/app-model/health-checks-deep-dive.md` §4; `dotnet/app-model/web-security-deep-dive.md` §6; `dotnet/app-model/web-security-middleware.md:49`; `dotnet/app-model/grpc-and-signalr-deep-dive.md` §4 | N1 `health-checks-deep-dive.md:125`; N2 `web-security-deep-dive.md:179`, `web-security-middleware.md:49`; N3 `grpc-and-signalr-deep-dive.md:111` |
| L8-dl .NET OpenAPI (approval) | **N4** `dotnet new webapi` restore online; `curl /openapi/v1.json` → `openapi` value; same with `ASPNETCORE_ENVIRONMENT=Production` → 404?; an `IResult` handler's `Void` 200 in the JSON; build-time generation with and without `OpenApiGenerateDocumentsOnBuild` | `Microsoft.AspNetCore.OpenApi` 10.0.12 + its dependencies, `Microsoft.Extensions.ApiDescription.Server` (version to match): sizes **unknown** | ~3 min after restore | (in L8) | `dotnet/app-model/openapi.md` Verify table; `dotnet/app-model/openapi-deep-dive.md` §3, §5 | `openapi.md:94, 95`; `openapi-deep-dive.md:91, 161` |
| **L9 Go 1.27.4** (`golang:1.27.4` digest 6c84d962…, volume `c2-gomodcache`, as `research/go/*-2026-12-04/run.sh`) | Smoke: `go version`. **G1** `GOCOVERDIR=/tmp/missing` (not created) → files written? warning? **G2** `main` catches `SIGTERM` with `signal.NotifyContext` and returns → `covcounters` written? **G3** FIPS: `VmRSS` from `/proc/self/status` at start and after one TLS handshake, `GODEBUG=fips140=on` vs off (Linux only). **G4** rerun analyzer runs 3 and 4 with `go vet -x` (or `-debug-actiongraph`) to see which units actually ran | Present; analyzers lab's `golang.org/x/tools` is in `c2-gomodcache` (other three labs use the standard library only). No download | ~3 min | 1 h | `go/tooling/integration-test-coverage-deep-dive.md` §3, §6; `go/standard-library/fips-140-3-mode-deep-dive.md` §6; `go/tooling/custom-analyzers-with-go-analysis-deep-dive.md` §4 | G1 `integration-test-coverage-deep-dive.md:130`; G2 `:67`; G3 `fips-140-3-mode-deep-dive.md:156` (Linux half only: "depends on the OS" stays partly open); G4 `custom-analyzers-with-go-analysis-deep-dive.md:94` |
| **L10 Kubernetes** (`rancher/k3s:v1.36.7-k3s1` digest 554a0067…, `d1-busybox:lab` rebuilt from the k3s image as `research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/image/`) | Smoke: `bash run.sh smoke`. **K1** a VAP that denies and a validating webhook with `failurePolicy: Fail` pointing at a missing Service, both matching one create → which message comes back (no operator or Go build needed). **K2** case 11 (ConfigMap update) 5 times → spread of delays. **K3** case 42 with a PID 1 that reaps (busybox `sh` loop with `wait`) → zombie count, `kubectl exec` works? | Present. No download | ~12 min (README: ~3 min for the full lab) | 1 h | `kubernetes/architecture/custom-resources-operators-and-webhooks-deep-dive.md` §3; `kubernetes/configuration/configmaps-quotas-and-limitranges-deep-dive.md` §3, §4 | K1 `custom-resources-operators-and-webhooks-deep-dive.md:41`; K2 `configmaps-quotas-and-limitranges-deep-dive.md:64`; K3 `:139` |
| L11 gRPC on k3s (A-dl, low priority) | **K4** rerun `research/grpc/load-balancing-on-kubernetes-2026-12-04` case 23 with 1-s windows and grpc-go resolver logging (`GRPC_GO_LOG_SEVERITY_LEVEL=info`, `GRPC_GO_LOG_VERBOSITY_LEVEL=99`) to timestamp re-resolutions | Go modules (grpc v1.85.0 set) 22,297,399 bytes from proxy.golang.org (README of `grpc/deadlines-cancellation-retries-2026-12-04`); `d1-gomod` volume no longer exists | ~10 min + build | 45 min | `grpc/operations/load-balancing-on-kubernetes-deep-dive.md` §3 | `load-balancing-on-kubernetes-deep-dive.md:77` |
| **L12 Bun 1.4.5** (`oven/bun:1.4.5`, `redis:8`, `chrislusf/seaweedfs:4.56`, network `d2-net`, as `research/bun/s3-redis-2026-12-04/run.sh` and `s3-server/`) | Smoke: `bun --version` = `1.4.5+a7733435c`. **B1** subscriber whose `onconnect` re-subscribes; `docker restart` redis; `PUBSUB NUMSUB news` and a publish → `["news",1]` and delivered? **B2** SeaweedFS: `stat()` then `slice(size-4)` → last 4 bytes. Optional **B3** upload with the presigned `POST` URL (the cell at `s3-and-redis-deep-dive.md:184` says not run) | All present. No download | ~3 min (README: ~1 min) | 45 min | `bun/system-apis/s3-and-redis-clients.md` §3, Verify table; `bun/system-apis/s3-and-redis-deep-dive.md` §3, §4.2 | B1 `s3-and-redis-clients.md:59, 74`, `s3-and-redis-deep-dive.md:140`; B2 `s3-and-redis-deep-dive.md:101` |

**Totals.** Local labs (L1–L10, L12 without their optional parts): about 50 minutes of run time, about 11 h of writing and review. Downloads only in L1-optional, L4 (apt, small), L5-dl, L8-dl, L11, and the Node 26 contrast. Suggested order: the T-200 labs first (L1, L2 X1, L3, L4 Q1–Q2, L5 D4 then D6–D7, L6, L7 E1), then the rest.

**Version matching.** Run every lab on the image digests and toolchains above; all match the original labs today. Exceptions to note in the outputs: L2 runs on whatever WSL kernel/glibc is current (today the same 6.18.58.1 / 2.39); L5-dl and L8-dl and L11 add new versions by nature; L7's packages must come from the committed `package-lock.json`.

## 4. B list (no run needed), grouped by source

| Source that would settle it | Claims |
|---|---|
| Bun 1.4.5 source: Redis (valkey) client close/reconnect callbacks | `bun/system-apis/s3-and-redis-deep-dive.md:85` |
| Bun 1.4.5 source: S3 endpoint parsing when no scheme is given | `bun/system-apis/s3-and-redis-deep-dive.md:108` |
| AWS Signature Version 4 docs, presigned URLs and signed headers | `bun/system-apis/s3-and-redis-deep-dive.md:149` |
| Deno 2.9.8 source, module-graph build vs loader hooks (exact file unknown) | `deno/advanced/loader-hooks-deep-dive.md:83, 208, 212`; `deno/advanced/loader-hooks.md:67` |
| ASP.NET Core SignalR source (server `Context.Abort()`, client close handling / `AllowReconnect`) and the "Handle lost connection" docs | `dotnet/app-model/grpc-and-signalr-deep-dive.md:88`; `dotnet/app-model/grpc-and-signalr.md:75` |
| Kubernetes docs "Configure Liveness, Readiness and Startup Probes" and "Pod Lifecycle: container probes" | `dotnet/app-model/health-checks-and-containers.md:62, 98`; `dotnet/app-model/health-checks-deep-dive.md:106, 203` |
| Microsoft .NET container images docs (chiseled images) | `dotnet/app-model/health-checks-deep-dive.md:37` |
| dotnet-docker Dockerfiles / the ".NET 8 default port 8080" breaking-change doc and `APP_UID` | `dotnet/app-model/health-checks-deep-dive.md:120` |
| WHATWG Fetch standard, CORS-preflight check (a real browser would be the D alternative) | `dotnet/app-model/web-security-deep-dive.md:136` |
| ASP.NET Core source, `RequireCors(Action<CorsPolicyBuilder>)` | `dotnet/app-model/web-security-middleware.md:70` |
| Go 1.27.4 source, `cmd/go/internal/load/pkg.go` `SelectCoverPackages` and the coverage runtime start | `go/tooling/integration-test-coverage-deep-dive.md:61` |
| grpc-go v1.85.0 source: DNS resolver and who calls `ResolveNow` | `grpc/operations/load-balancing-on-kubernetes-deep-dive.md:68` |
| grpc-go `keepalive.ServerParameters` doc comments (`MaxConnectionAgeGrace`) | `grpc/operations/load-balancing-on-kubernetes-deep-dive.md:101` |
| Kubernetes "Virtual IPs and Service Proxies" (backend chosen per connection) | `grpc/operations/load-balancing-on-kubernetes-deep-dive.md:81` |
| Gateway API `GRPCRoute` docs; gRPC xDS / proxyless docs | `grpc/operations/load-balancing-on-kubernetes-deep-dive.md:91` |
| grpc.io Deadlines guide (no default deadline) and Wait-for-Ready guide | `grpc/reliability/deadlines-cancellation-retries-deep-dive.md:155` |
| Kubernetes API conventions (`observedGeneration`) | `kubernetes/architecture/custom-resources-operators-and-webhooks-deep-dive.md:83` |
| Kubernetes "Garbage Collection" / "Owners and Dependents" | `kubernetes/architecture/custom-resources-operators-and-webhooks-deep-dive.md:85` |
| Kubernetes source: Pod defaulting (limits copied to requests) and where defaulting runs relative to admission | `kubernetes/configuration/configmaps-quotas-and-limitranges-deep-dive.md:98` |
| glibc 2.39 NPTL source (`pthread_join`, `CLONE_CHILD_CLEARTID` word) | `linux/processes/threads-and-futexes-deep-dive.md:61` |
| CPython 3.12.3 `Python/thread_pthread.h` (lock acquire path) | `linux/processes/threads-and-futexes-deep-dive.md:104` |
| Linux kernel `kernel/futex/core.c` (`get_futex_key`, private vs shared keys) | `linux/processes/threads-and-futexes-deep-dive.md:208` |
| Kafka / RabbitMQ consumer-group docs, NestJS per-transport pages | `nestjs/microservices/microservices-deep-dive.md:92` |
| PostgreSQL 18 docs: nondeterministic collations, `LIKE` and index use | `postgresql/collations-deep-dive.md:78` |
| PostgreSQL 18 docs §8.14.4 jsonb indexing (`jsonb_path_ops` hashes) | `postgresql/jsonb-querying-and-indexing.md:113` |
| PostgreSQL 18 protocol docs: pipelining, implicit transaction blocks and `BEGIN` | `postgresql/pipelining-deep-dive.md:81` |
| System V AMD64 psABI, return registers | `python/extending/c-extensions-and-ctypes-deep-dive.md:124` |
| Python `http.client` docs (no redirects; `set_tunnel`) | `python/standard-library/sockets-and-network-clients.md:85` |
| xterm Control Sequences (bracketed paste, mode 2004) | `python/tooling/interactive-shell-deep-dive.md:132` |
| `async-trait` crate README / docs.rs (expansion shown there) | `rust/async/async-traits-and-closures-deep-dive.md:121` |
| Cargo Book "Build Scripts" (rerun when no `rerun-if` is printed) and Cargo source (which dirs the package file scan skips) | `rust/project-structure/cargo-config-build-cache-deep-dive.md:103` |

38 claims.

## 5. D list

| Claim | Needs |
|---|---|
| `bun/system-apis/s3-and-redis-deep-dive.md:63` MinIO's answer to a wrong region | A MinIO server: `minio/minio` is gone from Docker Hub (404) and `quay.io/minio/minio` answered 401 (`research/bun/s3-redis-2026-12-04/out-versions.txt:4–6`) |
| `deno/advanced/docker-and-ci.md:71` the GitHub Actions workflow | A push to a GitHub repository and an Actions run (V's OK, as T-29) |
| `postgresql/collations-deep-dive.md:87` a real glibc or ICU upgrade changing sort order | Older/newer OS-based PostgreSQL images whose collation order differs, and a constructed case: large downloads, not approved for the original lab |

## 6. C count per file (32)

| File | C |
|---|---|
| `deno/advanced/docker-and-ci-deep-dive.md` | 1 |
| `dotnet/app-model/grpc-and-signalr.md` | 2 |
| `dotnet/app-model/health-checks-deep-dive.md` | 1 |
| `dotnet/app-model/web-security-deep-dive.md` | 1 |
| `dotnet/app-model/web-security-middleware.md` | 1 |
| `go/standard-library/containers-hashing-and-compression-deep-dive.md` | 1 |
| `go/standard-library/csrf-and-cross-origin-protection-deep-dive.md` | 1 |
| `grpc/reliability/deadlines-cancellation-retries-deep-dive.md` | 4 |
| `kubernetes/architecture/custom-resources-operators-and-webhooks-deep-dive.md` | 2 |
| `kubernetes/configuration/configmaps-quotas-and-limitranges-deep-dive.md` | 2 |
| `nestjs/application/application-techniques-deep-dive.md` | 2 |
| `nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md` | 1 |
| `nestjs/microservices/microservices-deep-dive.md` | 1 |
| `nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md` | 1 |
| `postgresql/pipelining-deep-dive.md` | 2 (both markers of line 92) |
| `postgresql/testing-database-code-deep-dive.md` | 5 |
| `python/extending/c-extensions-and-ctypes-deep-dive.md` | 1 |
| `python/python-versions-and-support-deep-dive.md` | 2 |
| `python/python-versions-and-support.md` | 1 |

Borderline C that a run could support but not settle: `go/standard-library/containers-hashing-and-compression-deep-dive.md:127` ("a slice is usually faster", a benchmark), `postgresql/testing-database-code-deep-dive.md:128` (rollback vs cloning vs containers, not timed).

## 7. Flags (listed, not fixed)

1. **5 of the 12 T-200 items carry no ⚠️** (§2 rows 3, 8, 9, 11, 12), so a `⚠️` grep misses them. Row 11 is a tool-behaviour prediction ("probably fails with `ERR_DLOPEN_DISABLED`… (analysis, ours…; not run)") in `js-runtime/node-permission-model.md:42`, a typed doc whose footer says Unverified: 0.
2. **"(analysis, ours)" without ⚠️**: 78 lines in the 168 files (a few are correction notes). Most are advice, but some are runnable behaviour claims, for example `js-runtime/require-esm-and-cjs-interop.md:64` (warning text "not updated"), `js-runtime/node-diagnostics-channel-and-reports-deep-dive.md:133` (exit 137 = OOM killer before V8's limit), `dotnet/data/ado-net-deep-dive.md:64` (`OpenAsync` blocks with a sync-only provider), `dotnet/app-model/localization-deep-dive.md:145` (invariant globalization cannot serve translations), `rust/async/async-traits-and-async-closures.md:67` (one allocation per call). The validator does not require ⚠️ there; the marking is inconsistent with the 76 lines that do carry it.
3. **The "51 analysis, ours" figure does not match**: 82 of the 123 live marker lines contain the phrase. "About 200 ⚠️" matches 208 grep lines only when the 78 footer lines are counted; live markers are 125.
4. **7 ⚠️ are not markers** (§1 table): correction notes and index descriptions. A counting script must skip them.
5. **`bun/system-apis/s3-and-redis-deep-dive.md:184`**: after the correction removed the ⚠️, the cell still says "an upload with that URL was not run" with no marker; the ✅ covers only "returned a URL".
6. **Lab prerequisites gone**: the `d1-gomod` Docker volume, which the gRPC (deadlines, load balancing) and CRD lab READMEs name, no longer exists; reruns of those labs re-download 22,297,399 bytes (+30,742,968 for the CRD lab's client-go). `c2-gomodcache` has neither set.
7. **`deno/advanced/docker-and-ci-deep-dive.md:90`**: Alpine 3.24.2 is not in this lab's raw output (confirmed), but `deno/advanced/compile-and-distribution.md:175` and two other Deno docs record Alpine 3.24.2 for the same tag from 2026-11-24 aarch64 labs; the x86_64 image check is one command (L5 D1). `:123` binary size 96,086,065 is also absent from the raw output (confirmed).
8. **`research/linux/threads-and-futexes-2026-12-04/` has no README** (every other 2026-12-04 lab folder has one); versions live only at the top of `run-all.out.txt`.
9. **Footer convention**: the 5 Python deep dives carry the knowledge-doc footer; no other deep dive does (the deep-dive schema defines none). Harmless, but uneven.
10. **Pre-checks already observed today, not yet recorded in committed output**: WSL has no `strace` and no `gcc` (`linux/processes/threads-and-futexes-deep-dive.md:180`); the .NET host `packs` folder holds only `Microsoft.NETCore.App.Host.win-x64` among app-host packs (`dotnet/app-model/health-checks-deep-dive.md:125`). Both still need a committed output to become ✅.
11. **Spot checks of ✅ lab citations found no problem**: all 660 `research/...` paths cited in the 168 files exist (one apparent miss is the brace pattern `r{1,2,3}-zgc` in `java/g1-vs-zgc-pauses.md:223`); values checked against raw output: `EOWNERDEAD` 130 and word `0x40000000` (`run-all.out.txt:72–75`), windows 197 and 14 + 181 (`out/23-clusterip-pick-first-max-age.txt:4–5`), `t+84s`/`t+89s` (`out/11-configmap-update.txt:21–22`), offline `deno ci` `Download …meta.json` + exit 0 (`trust-policy output-2026-12-04.txt:56–58`; `deno install --frozen` did the same, `:60–63`), sequence 7 → 9 (`out-fixtures.txt:4, 12`), image delta 14,635,872 bytes (161,028,648 − 146,392,776). Not exhaustive.
