# NestJS 12 review lab (2026-12-02)

Probe sources and raw outputs behind the re-runs that the `knowledge/nestjs/` docs cite as `[^review]`, `[^rerun]`, `[^review-rerun]` and `[^native]`.

**What this is not.** The docs' `[^lab]` claims ran on 2026-12-01 on macOS arm64, and those original probes were not kept (`knowledge/nestjs/lab-setup.md`, References). The probes here were rebuilt from the docs' own descriptions during the Windows review of PR #44 (`research/_audit/windows-review-2026-12-02/`), so they reproduce the behaviour each doc describes, not necessarily the original program line by line.

## Versions

| Item | Version |
|---|---|
| NestJS | `@nestjs/core`, `common`, `platform-express`, `platform-fastify`, `testing` 12.6.3 |
| Libraries | `@nestjs/schedule` 12.0.4 (cron 4.4.0), `@nestjs/typeorm` 12.0.3, TypeORM 1.1.3, `pg` 8.23.1, `nestjs-cls` 7.1.0, `@nestjs-cls/transactional` 4.0.4, `@nestjs-cls/transactional-adapter-typeorm` 2.0.4, `class-validator` 0.15.1, `class-transformer` 0.5.1, `zod` 4.6.7, `async-mutex` 0.5.0, `@nestjs/locks` 0.0.6, `@nestjs/idempotency` 0.0.4, `@nestjs/outbox` 0.1.4 (each group's `package.json` pins its own set) |
| Build | TypeScript 6.0.3 emitting CommonJS (`tsconfig.json`, the options of `knowledge/nestjs/lab-setup.md` Step 2), `@types/node` 24.19.4 |
| Node.js | 24.22.1 |
| PostgreSQL | 17.12, Docker image `postgres:17.12` (sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9), linux/amd64 |
| Machine | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, shared with other agents, Smart App Control off for the native runs |

Two kinds of output:
- `out/linux-amd64/`: the review, fix and verify passes, run in Linux containers on the Windows machine: `node:24.22.1-alpine` (sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53) or `node:24.22.1-bookworm-slim` (sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c). In those runs the PostgreSQL host was a container name (`kbrevw-…-pg`).
- `out/windows-native/`: the follow-up pass, "Windows 11 x64 native, Node 24.22.1": the official Node.js 24.22.1 Windows x64 build, PowerShell 7.6, with PostgreSQL in the container above published on a random loopback port.

The sources here read `PGHOST` (default `127.0.0.1`) and `PGPORT` instead of the container name; nothing else changed between the two kinds of run.

## Layout

| Folder | Probes | Docs they back |
|---|---|---|
| `sync/` | `probe-db-guards`, `probe-races`, `probe-tx-patterns`, `probe-uow-request-scoped`, `probe-cls-transactional`, `probe-version-sql`, `probe-cron-replicas`, `probe-cron-scoped`, `probe-cron-typo` | `nestjs/concurrency/synchronization-deep-dive.md`, `transactions-and-unit-of-work.md`, `replicas-and-scheduled-jobs.md` |
| `concurrency/` | `probe-singleton-races`, `probe-await-kinds`, `probe-two-processes`, `probe-db-guards`, `probe-cron-replicas`, `probe-middleware-root`, `probe-request-context`, `probe-artifact-new`, `emitter-context.cjs`, `socket-close-context.cjs`, compile checks in `check/`; timing: `probe-blocking`, `probe-scope-cost` | `nestjs/concurrency/concurrency-model.md`, `choosing-a-concurrency-guard.md`, `request-context-and-async-local-storage.md` |
| `fundamentals/` | `di/probe-di`, `scopes/probe-scopes`, `lifecycle/probe-lifecycle`, `probe-503`, `probe-extra-listener`, `probe-nohooks`, `pipeline/probe-pipeline-order`, `validation/probe-validation`, `probe-unknown-errors`, `fix/probe-fix-scopes`, `verify/v-*`, type-checked doc artifacts in `art/`; timing: `scopes/probe-cost` | `nestjs/fundamentals/*.md`, `nestjs/request-pipeline/*.md` |
| `overview/` | `probe-smoke` (`lab-setup.md` Step 3), `probe-v12`, `probe-pipeline`, `probe-reply`, `probe-db`, `probe-tdz` | `nestjs/lab-setup.md`, `versions-and-migration.md`, `best-practices.md` |
| `followup/` | `probe-cron-shutdown-order`, `probe-shutdown-signals` with `send-console-ctrl.ps1`, `probe-shutdown-listeners` | `nestjs/concurrency/replicas-and-scheduled-jobs.md`, `nestjs/fundamentals/lifecycle-events.md`, `nestjs/best-practices.md` |

## How to run

```powershell
# PostgreSQL for sync/, concurrency/ and overview/ (loopback only, random port)
docker run -d --name nestlab-pg -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=lab -p 127.0.0.1::5432 postgres:17.12
docker exec nestlab-pg psql -U postgres -d lab -c 'CREATE DATABASE lab_sync' -c 'CREATE DATABASE lab_concurrency'
$env:PGPORT = (docker port nestlab-pg 5432).Split(':')[-1]

cd fundamentals            # or sync, concurrency, overview, followup
npm install --no-audit --no-fund
npx tsc -p tsconfig.json
cd ..
pwsh -File run-probes.ps1 -Group fundamentals      # every non-timing probe; output in fundamentals/out/rerun/
```

`run-probes.ps1` lists the exact command and environment of every run; `pwsh` also runs it on Linux and macOS. Without PowerShell, run the same `node dist/…` commands from the group folder, for example `ONLY=claimed node dist/probe-cron-replicas.js` in `sync/`. The Windows console-event cases run with `pwsh -File followup/send-console-ctrl.ps1 -Node (Get-Command node).Source -Event 0` (Ctrl+C) or `-Event 1` (Ctrl+Break), optionally with `-Signals SIGINT,SIGBREAK,SIGTERM` and `-UseProcessExit`.

## Native Windows results compared with the Linux containers

Same behaviour natively: every `sync/`, `concurrency/`, `overview/` probe and every `fundamentals/` probe except the signal cases below. Counts that depend on how requests interleave or on a fixed time window vary from run to run on both, for example:
- two processes each with its own mutex kept 104, 104 and 110 of 200 increments natively, and 111, 112 and 101 in a container;
- which writes of the field-based unit of work went through the wrong transaction (`sync/…/uow.txt`);
- a throwing cron job ran 2 times in its 2.5 s window natively and 3 in a container, and the slow job 6 against 7 times in 6 s.

`probe-uow-request-scoped` ends with `QueryRunnerAlreadyReleasedError` on both, after its last result line, and `probe-tdz` fails on purpose with `ReferenceError: Cannot access 'BService' before initialization`.

Different on Windows, as Node.js documents for signals there:

| Case (`out/windows-native/`) | Linux container | Windows 11 x64 native |
|---|---|---|
| A process with `enableShutdownHooks()` sends itself `SIGTERM` (`fundamentals/…/lifecycle.txt`) | All shutdown hooks with `(SIGTERM)`; parent sees `code=null signal=SIGTERM` | No hook runs; parent sees `code=1 signal=null` (with and without `useProcessExit`) |
| Same, with one more `SIGTERM` listener and a timer (`extra-listener.txt`) | Hooks run, the process keeps running | No hook runs; `code=1` |
| No `enableShutdownHooks()`, `SIGTERM` to itself (`nohooks.txt`) | `code=null signal=SIGTERM`, shell status 143 | `code=1 signal=null` |
| Parent calls `subprocess.kill('SIGTERM')` or `kill('SIGINT')` (`followup/…/shutdown-signals.txt`) | not run | No hook runs; parent sees `code=null` and the signal name |
| Ctrl+C sent to the child's console (`followup/…/console-ctrl.txt`) | not run | All three shutdown phases with `(SIGINT)`, then exit code 1 (0 with `useProcessExit: true`) |
| Ctrl+Break, default signal list | not run | No hook runs; exit code `0xC000013A` |
| Ctrl+Break with `SIGBREAK` passed to `enableShutdownHooks()` | not run | All three phases with `(SIGBREAK)`, then `ERROR [NestApplicationContext] Error happened during shutdown` and `Error: kill ENOSYS`, exit code 1; with `useProcessExit: true`, exit code 0 |

In `console-ctrl.txt`, `sender-exit=-1073741510` for Ctrl+Break is the sending PowerShell process, which ignores only Ctrl+C and so is ended by the Ctrl+Break it generates; the child's result is the line after it.

## Timing probes

**Quiet run, 2026-12-03.** The three probes below ran natively, alone on a quiet machine, with the official Node.js 24.22.1 build, from a copy of these sources built with `npm install` and `npx tsc -p tsconfig.json`. All three together took 29 s. Output: `timing-windows-native-2026-12-03.txt`.

| Probe | Windows 11 x64 native | macOS arm64 lab of 2026-12-01, as the docs record it |
|---|---|---|
| `probe-blocking`: `GET /fast` alone, 5 runs | 0.9–1.4 ms, median 1.0 | median 1.5 ms |
| `probe-blocking`: `GET /fast` 30 ms after `GET /cpu` | 269.2–271.0 ms, median 269.7 | 271–277 ms, median 274.1 |
| `scopes/probe-cost`: singleton / request-scoped / `AsyncLocalStorage`, server CPU per request, median of 7 | 82.3 / 148.5 / 101.5 µs (ratios 1.81 and 1.23) | 25.4 / 57.6 / 30.2 µs (2.27 and 1.19) |
| `probe-scope-cost`: the same three chains | 97.8 / 164.0 / 109.5 µs (ratios 1.68 and 1.12) | the row above is the only macOS measurement |

**Before that run** the machine was shared while these outputs were made, so no timing probe ran natively; `scopes/probe-cost` ran once as a smoke test with `N=40 ROUNDS=1` (5 s, numbers meaningless). For a quiet machine, after `npm install` and `npx tsc -p tsconfig.json` in each folder:

```powershell
cd concurrency;  node dist/probe-blocking.js      # 300 ms busy loop against an unrelated request; about 30 requests
cd concurrency;  node dist/probe-scope-cost.js    # server CPU per request, 3 chains x 7 rounds x 4,000 requests after 6,000 warm-up
cd fundamentals; node dist/scopes/probe-cost.js   # same measurement, N=4000 ROUNDS=7 by default (env N, ROUNDS)
```

Before the quiet run, run times were estimated from the request counts as a few seconds for `probe-blocking` and under two minutes for each CPU probe; the three took 29 s together.

## Reading the output

Each `out/windows-native/*.txt` starts with a `#` line: machine, Node.js version, UTC time, environment variables and the command. The last line is `exit=<code>`. Lines `[Nest] <pid> - <local time> …` come from Nest's logger. Local lab paths in stack traces are shortened to `<lab>`.
