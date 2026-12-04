# T-200 re-run, lab L7 case E1: a throwing CQRS event handler with `rethrowUnhandled: true` (NestJS 12, 2026-12-04)

## What and why

T-200 lab L7 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L7 NestJS 12"), case E1, which settles T-200 item 12. The original lab (`../src/cqrs.ts`, `../out/cqrs.txt`) ran a throwing CQRS event handler only with the default `CqrsModule.forRoot()`. Two docs speak about the `rethrowUnhandled: true` case without a run behind it:

- `knowledge/nestjs/application/application-techniques-deep-dive.md` §5: "With the default in-memory publisher and without `rethrowUnhandled`, CQRS event handler errors do not reach the command's caller" (what happens *with* it was left open);
- `knowledge/nestjs/application/events-cqrs-and-queues.md` How it works step 6: "an unhandled error is logged and pushed to `UnhandledExceptionBus` (or rethrown with `rethrowUnhandled: true`)" (rethrown where, to whom?).

Question: with `rethrowUnhandled: true`, does `commandBus.execute()` reject, or does the error become an unhandled rejection or an uncaught exception, and does the process exit?

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Git Bash (MSYS), Docker Desktop, Docker Engine 29.9.2 linux/amd64 (`out/prep.txt`) |
| Image | `node:24.22.1-bookworm-slim`, `node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c` (the original lab's digest), 330,369,663 bytes; every container `--network none` |
| Node.js, npm | v24.22.1, 11.19.1 (`out/install-offline.txt` lines 2–3) |
| Packages | the original lab's `package.json` and `package-lock.json`, copied unchanged (equal sha256, `out/prep.txt` lines 3–13): `@nestjs/cqrs` 12.1.3, `@nestjs/core` and `@nestjs/common` 12.6.3, `rxjs` 7.8.2, TypeScript 6.0.3; all 109 lock entries installed at the locked version (`out/verify-install.txt` line 2) |
| Install | `npm ci --offline` with the Docker volume `e1-npm-cache` (the original lab's npm cache, 107,992 KiB before) as `/root/.npm`, `--network none`: `added 109 packages`, exit 0 (`out/install-offline.txt` lines 6–7). The original reported `added 119 packages` because it also installed, then removed, `@types/multer` and 9 type packages (10 in all, `../README.md` Downloads) |
| Downloads | None: the offline install succeeded, so the approved registry fallback (`install-online`) was not run |

## Run-time estimate (written before the main run)

About 5 minutes of run time: one `npm ci` (offline first), one `tsc` build, the original smoke probe, then a handful of one-process runs of the E1 probe. Durations are not findings here.

## How to run

From this folder, in Git Bash:

```bash
bash run.sh prep             # copies ../package.json, ../package-lock.json, ../tsconfig.json, ../src/util.ts, ../src/smoke.ts; out/prep.txt
bash run.sh install-offline  # out/install-offline.txt
bash run.sh verify-install   # out/verify-install.txt
bash run.sh build            # out/build.txt (before the E1 probe existed)
bash run.sh smoke            # out/smoke.txt
bash run.sh build e1         # out/build-e1.txt
for m in control sync-observe async-observe sync-default async-default; do bash run.sh probe e1-cqrs-rethrow $m; done
bash run.sh excerpts         # out/excerpts.txt
```

`run.sh` bind-mounts this folder at `/rerun` and runs one `docker run --rm --name t200-l7-app-<stage> --network none … node:24.22.1-bookworm-slim sh -c '<command>'` per stage (with `MSYS_NO_PATHCONV=1`). Each output starts with the image digest, the UTC time and the exact command, and ends with `exit=<code>` of the container. The copied files and `node_modules/`, `dist/` are not committed (`.gitignore`); the hashes in `out/prep.txt` tie the copies to the originals.

## The E1 probe (`src/e1-cqrs-rethrow.ts`)

`FailPaymentCommand`'s handler merges a `Payment` aggregate with `EventPublisher`, applies `PaymentFailedEvent` and calls `commit()`. Two event handlers listen to `PaymentFailedEvent`, registered in this order: `FailingHandler` (throws) and `HealthyHandler` (counts calls). The probe subscribes to `UnhandledExceptionBus`, then runs three steps, waiting 200 ms after each: (1) `commandBus.execute(FailPaymentCommand('p-1'))`, (2) the same with `p-2`, (3) `eventBus.publish(new PaymentFailedEvent('p-3'))`. Each line is printed at once with a sequence number.

| Mode | `rethrowUnhandled` | `FailingHandler` | `process.on('uncaughtException' / 'unhandledRejection')` |
|---|---|---|---|
| `control` | not set (`CqrsModule.forRoot()`, as the original) | sync `throw` | installed |
| `sync-observe` | `true` | sync `throw` | installed |
| `async-observe` | `true` | returns a promise that rejects after 10 ms | installed |
| `sync-default` | `true` | sync `throw` | none (a default Node.js process) |
| `async-default` | `true` | async rejection | none |

## Results (one run per mode)

| Mode | `execute()` p-1 | Where the error went | Process | Steps 2 and 3 (`FailingHandler` / `HealthyHandler` calls) | Lines |
|---|---|---|---|---|---|
| `control` | resolved `{"paymentId":"p-1","status":"failed-recorded"}` | `UnhandledExceptionBus` (`handler failed for p-1`, cause `PaymentFailedEvent`) and `[logger.error] "FailingHandler" has thrown an unhandled exception.`, both before `commit()` returned | alive, exit 0 | 3 / 3: the failing handler kept receiving events | `out/e1-cqrs-rethrow-control.txt` 6–32 |
| `sync-observe` | resolved, same value | no `UnhandledExceptionBus` line, no logger line; `process 'uncaughtException' (origin=uncaughtException): Error: handler failed for p-1`, printed after `execute()` resolved | alive (listener installed), exit 0 | 1 / 3: `FailingHandler` received nothing after its first error; `HealthyHandler` received all three | `out/e1-cqrs-rethrow-sync-observe.txt` 6–26 |
| `async-observe` | resolved | the same `uncaughtException` (not `unhandledRejection`), after `execute()` resolved | alive, exit 0 | 1 / 3 | `out/e1-cqrs-rethrow-async-observe.txt` 6–26 |
| `sync-default` | resolved | Node.js printed the error thrown at `rxjs/dist/cjs/internal/util/reportUnhandledError.js:13` | **exited with code 1** right after `execute()` resolved; steps 2 and 3 never ran | — | `out/e1-cqrs-rethrow-sync-default.txt` 5–28 |
| `async-default` | resolved | same, `reportUnhandledError.js:13` | **exit 1**; steps 2 and 3 never ran | — | `out/e1-cqrs-rethrow-async-default.txt` 5–19 |

In every mode the event handlers ran inside `commit()` (lines `FailingHandler call #1` and `HealthyHandler call #1` come before `commit() returned`), and `HealthyHandler` was not affected by the sibling's error.

**Why (installed source, `out/excerpts.txt`; line numbers below are the source files' own, as the excerpt prints them: `event-bus.js` line N is line N − 111 of the output file, `reportUnhandledError.js` line N is line N + 48).** `EventBus.bind()` subscribes each handler to the event stream with its own `subject$.pipe(eventOperator).subscribe()` and no error callback (`event-bus.js` line 137). The handler's call is wrapped in `defer(...)` and `catchError`, which with `rethrowUnhandled` set does `throw error` (lines 127–129) instead of publishing to `UnhandledExceptionBus` and logging (lines 131–134). The error therefore ends that handler's subscription, and RxJS, having no error callback to give it to, calls `reportUnhandledError`, which throws it from a `setTimeout` callback (`reportUnhandledError.js` lines 6–15): a later macrotask, after `commit()`, `publish()` and `execute()` have returned. So the caller never sees the error, the process sees an `uncaughtException`, and the handler is unsubscribed for the rest of the process's life. `DefaultPubSub.publish()` is only `this.subject$.next(event)` (`default-pubsub.js` lines 5–7). The option's own doc comment says only "Whether to rethrow unhandled exceptions", default `false` (`cqrs-module-options.interface.d.ts` lines 37–41).

**Not shown.** A custom `eventPublisher`; request-scoped event handlers (the other branch of `bind()`, lines 119–126); sagas with `rethrowUnhandled` (the same `throw` exists in `registerSaga`, not run); an RxJS `config.onUnhandledError` hook; the HTTP context (a NestJS HTTP app was not started). One run per mode, Linux container only.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper, one stage per call; refuses to overwrite an existing output |
| `verify-install.js` | Compares every `package-lock.json` entry with the installed `package.json` version |
| `src/e1-cqrs-rethrow.ts` | The E1 probe (five modes) |
| `.gitignore` | Keeps out `node_modules/`, `dist/` and the five files `prep` copies |
| `out/prep.txt` | Host, sha256 of the copied files against the originals, Docker versions, image ID and digest, `e1-npm-cache` volume size |
| `out/install-offline.txt` | `npm ci --offline`: `added 109 packages`, exit 0 |
| `out/verify-install.txt` | 109 of 109 lock entries match; `npm ls --depth=0` |
| `out/build.txt`, `out/build-e1.txt` | `tsc` exit 0, before and after adding the E1 probe |
| `out/smoke.txt` | The original smoke probe: `node v24.22.1 nest 12.6.3 200 {"msg":"hello"}` |
| `out/e1-cqrs-rethrow-<mode>.txt` | The five E1 runs |
| `out/excerpts.txt` | `@nestjs/cqrs` 12.1.3 `event-bus.js` 114–139, `default-pubsub.js` 1–11, the option's typings 36–41; `rxjs` 7.8.2 `reportUnhandledError.js` 1–18 |

## Cleanup

Every container ran with `--rm` and a name starting `t200-l7-app-`; `docker ps -a --filter name=t200-l7-` was empty afterwards. The image and the `e1-npm-cache` volume were kept.
