---
schema: knowledge-doc/v1
type: concept
topic: nestjs/fundamentals
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/core, @nestjs/common, @nestjs/platform-express)", "Node.js 24.22.1 on macOS 26.1 (POSIX signals)", "Node.js 24.22.1 on Linux (node:24.22.1-alpine, linux/amd64; re-run 2026-12-02)", "Node.js 24.22.1 on Windows 11 x64 native (re-run 2026-12-02)", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [nestjs, lifecycle, onModuleInit, onApplicationBootstrap, shutdown, enableShutdownHooks, sigterm, graceful-shutdown]
ranked-sources: true
---

# NestJS lifecycle events and shutdown

## Summary
**TL;DR:** NestJS 12 calls `onModuleInit()` and then `onApplicationBootstrap()` module by module, most deeply imported module first, and inside a module by dependency level: a provider's dependencies are initialized before it, instances on the same level run in parallel, and the module class goes last ✅[^docs-lifecycle][^migration][^src-init][^lab]. Shutdown runs `onModuleDestroy()`, `beforeApplicationShutdown(signal)` and `onApplicationShutdown(signal)` in the reverse order, on `app.close()` or, after `enableShutdownHooks()`, on a signal such as `SIGTERM` ✅[^docs-lifecycle][^lab].
**Use this when:** a provider must be ready before another starts work, you open or close connections, pools or timers, or you need the application to finish cleanly when a container platform stops it.
**Not this doc:** the module graph itself → `nestjs/fundamentals/modules-and-dependency-injection.md`; scheduled jobs that keep running during shutdown → `nestjs/concurrency/replicas-and-scheduled-jobs.md`.

## Problem
Startup and shutdown work is ordered work: a repository must not run a query before its pool is connected, and a pool must not close while a request still uses it. Code that relies on an order NestJS does not promise breaks when modules are rearranged. NestJS 12 changed the order to follow the dependency hierarchy ✅[^migration], so tests and hooks written against v11 can see a different order. And without `enableShutdownHooks()`, a `SIGTERM` from a container platform stops the process without running any shutdown hook ✅[^docs-lifecycle].

## Mental model
**Analogy:** opening a shopping mall. The power plant opens before the shops, and each shop's back office before its front desk; shops on the same floor open at the same time; the mall's main entrance opens last. Closing reverses it: the main entrance closes first, then each shop's front desk, then its back office, and the power plant last.

**Artifact:** the hooks are methods on any provider, controller or module class:
```ts
@Injectable()
class DbPool implements OnModuleInit, OnApplicationShutdown {
  private readonly pool = new Pool();                                  // for example pg's Pool
  async onModuleInit() { await this.pool.query('SELECT 1'); }         // awaited before dependents init
  async onApplicationShutdown(signal?: string) { await this.pool.end(); } // after the HTTP server closed
}
// main.ts
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();   // without this, SIGTERM runs no hook
  await app.listen(3000);
}
bootstrap();
```

## How it works
Three actors take part:
- **The application context** — its job: run the hooks in order, via `init()` (called by `listen()` or `createApplicationContext()`) and `close()`.
- **Your classes** — their job: acquire and release resources, via the hook methods.
- **The Node.js process** — its job: deliver termination signals, via `process.on(signal)` listeners that `enableShutdownHooks()` installs.

1. **Order of modules.** Nest calls `onModuleInit()` and `onApplicationBootstrap()` module by module, ordered by distance from the root module in the import graph: the most deeply imported modules (and global modules) first, the root module last; each module's hooks are awaited before the next module, and shutdown hooks run in reverse ✅[^docs-lifecycle].
2. **Order inside a module (v12).** Hooks are called by component hierarchy level ✅[^migration]. The injector gives each instance a level one higher than its deepest constructor or property dependency ✅[^src-injector]; `onModuleInit` runs level by level in ascending order with `Promise.all` inside a level, then the module class itself ✅[^src-init]. `onModuleDestroy` runs the levels in descending order with `Promise.allSettled` and logs rejected hooks instead of stopping ✅[^src-destroy].
3. **Init then bootstrap.** All `onModuleInit()` hooks of all modules finish before the first `onApplicationBootstrap()` runs ✅[^src-context][^lab].
4. **Shutdown sequence.** On `close()` or a signal, the context waits for a still-running initialization, calls the HTTP adapter's `beforeClose()`, then runs `onModuleDestroy()` for all modules, `beforeApplicationShutdown(signal)`, closes the servers (`dispose()`), and runs `onApplicationShutdown(signal)` ✅[^src-context][^src-app]. With the application option `return503OnClosing: true`, new requests get `503 Service Unavailable` from `beforeClose()` on while requests in flight finish; without it (the default) the server keeps answering new requests normally during `onModuleDestroy()` and `beforeApplicationShutdown()` ✅[^src-options][^src-express][^src-context][^rerun]. A second signal during a signal-triggered shutdown is ignored, and a signal that arrives during an explicit `close()` (or a `close()` during a signal shutdown) awaits the same sequence instead of starting another ✅[^src-context]. In an HTTP application `dispose()` closes the WebSocket, microservice and HTTP servers ✅[^src-app].
5. **Signals.** `enableShutdownHooks()` listens to the signals you pass, or to all values of `ShutdownSignal` when you pass none ✅[^src-context]. After the sequence, Nest removes its own listeners and re-sends the same signal to its own process (`process.kill(process.pid, signal)`), or calls `process.exit(0)` when you pass `{ useProcessExit: true }` ✅[^src-context]. When no other listener for that signal is left, the re-sent signal ends the process through Node.js's default handling; installing a listener removes that default ✅[^node-signals]. So if another library still listens to the signal and something keeps the event loop alive, the process keeps running after the hooks ✅[^node-signals][^rerun]. Node.js documents the default for `SIGTERM` and `SIGINT` on non-Windows platforms as exiting with code 128 + signal number ✅[^node-signals]; a parent process sees exit code `null` and signal `SIGTERM` (ended by the signal), and a shell reports 143, which is 128 + 15 ✅[^lab][^rerun].
6. **What is excluded.** Request-scoped classes get no lifecycle hooks ✅[^docs-lifecycle]. On Windows, `SIGTERM` never works, `SIGINT` does ✅[^docs-lifecycle]. Windows has no POSIX signals: Node.js emulates `process.kill()` and `subprocess.kill()` there, and `SIGINT`, `SIGTERM` and `SIGKILL` end the target process unconditionally ✅[^node-signals]. In a native Windows run, a child ended that way with `SIGTERM` or `SIGINT` ran no hook, and neither did a process that sent `SIGTERM` to itself after `enableShutdownHooks()` (exit code 1); Ctrl+C in the application's console ran all three shutdown phases with `SIGINT` ✅[^native]. Ctrl+Break (`SIGBREAK`) runs them only when you pass `SIGBREAK` to `enableShutdownHooks()`, because the default list (`ShutdownSignal`) does not contain it ✅[^src-signals][^native]; Nest then re-sends `SIGBREAK`, which fails with `Error: kill ENOSYS`, logged as `Error happened during shutdown`, and the process exits with code 1; under `useProcessExit: true` Nest calls `process.exit(0)` instead of re-sending, and the process exits with code 0 ✅[^src-context][^native].

## Worked example
Three modules: `CoreModule` (providers `DbPool`, `Clock`), `OrdersModule` (imports `CoreModule`; `OrderRepo(DbPool)`, `OrderService(OrderRepo, Clock)`, `OrderController(OrderService)`), and `AppModule` (imports `OrdersModule`). Every `onModuleInit()` waits 20 ms; every hook logs the time since start ✅[^lab]:

| Time | Event | Why |
|---|---|---|
| 155 ms | `DbPool.onModuleInit start`, `Clock.onModuleInit start` | Deepest module first; both on level 1, run together |
| 176 ms | both end; `CoreModule(class).onModuleInit` starts | Module class after its providers |
| 198 → 261 ms | `OrderRepo`, then `OrderService`, then `OrderController`, 21 ms apart | Levels 2, 3, 4, one after another: a level counts dependencies in any module, and `OrderRepo` sits one above `DbPool` (level 1) ✅[^src-injector][^rerun] |
| 261 → 304 ms | `OrdersModule(class)`, then `AppModule(class)` | Root module last |
| 304 ms | eight `onApplicationBootstrap` calls, same module and level order | Bootstrap starts only after every init finished |
| 308 ms | `app.close()`: `onModuleDestroy` on `AppModule(class)`, `OrderController`, `OrderService`, `OrderRepo`, `OrdersModule(class)`, `DbPool`, `Clock`, `CoreModule(class)` | Modules reversed; levels descending; module class last |
| 308–309 ms | `beforeApplicationShutdown(undefined)`, then `onApplicationShutdown(undefined)`, same order | No signal for an explicit `close()` |

The same application with `enableShutdownHooks()` and `process.kill(process.pid, 'SIGTERM')` ran the same three shutdown phases with `(SIGTERM)` as the argument, and the child process ended with exit code `null` and signal `SIGTERM`: the re-sent signal ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `SIGTERM` without `enableShutdownHooks()` | The process ends with no shutdown hook ✅[^docs-lifecycle] | Node.js's default `SIGTERM` handling exits ✅[^node-signals] |
| An `onModuleDestroy()` hook rejects | The error is logged; the other hooks still run ✅[^src-destroy] | `Promise.allSettled` per level ✅[^src-destroy] |
| An `onModuleInit()` hook rejects | Startup fails ✅[^src-init] | `Promise.all` per level rejects with the first error ✅[^src-init] |
| Two providers on one level, one needs the other to be initialized first | Not guaranteed: same-level hooks run in parallel ✅[^lab] | Only a constructor or property dependency raises the level ✅[^src-injector] |
| Several Nest applications in one process (tests) with `enableShutdownHooks()` | Node.js may warn about too many listeners ✅[^docs-lifecycle]: with the default signal list, the 11th application in one process produced one `MaxListenersExceededWarning` for each of the 11 signals, and `close()` removed every listener (12 `SIGTERM` listeners before it, 0 after) ✅[^src-context][^native] | Each call installs listeners ✅[^docs-lifecycle] |
| An async logger must flush before exit | Use `enableShutdownHooks([], { useProcessExit: true })`, which calls `process.exit(0)` so the `exit` event fires ✅[^src-context] | Re-sending the signal ends the process without an `exit` event for such loggers to hook ✅[^src-context]; in the lab an `exit` listener did not run after `SIGTERM` ✅[^lab] |
| Code written against v11's hook order | May observe a different order in v12 ✅[^migration] | Hooks now follow hierarchy level ✅[^migration] |

## Takeaways
- Call `app.enableShutdownHooks()` in every service that runs under a process manager or container platform. [rule-candidate]
- Express a start order as a constructor dependency; never rely on registration order inside a module. [rule-candidate]
- Release resources in `onApplicationShutdown()`, which runs after the HTTP server is closed; stop accepting other work (queue consumers, timers) in `beforeApplicationShutdown()`. The HTTP server keeps answering new requests during the earlier hooks unless the app is created with `return503OnClosing: true`.
- Keep hooks idempotent and bounded in time: a hook that never resolves stops the sequence.

## Verification status
- Verified: 45 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64) where every behaviour marked with this note ran on 2026-12-01; probe `probe-lifecycle`. [^lab]
- `nestjs/lab-setup.md` — re-run on 2026-12-02 of `probe-lifecycle` plus three new probes, NestJS 12.6.3 in `node:24.22.1-alpine` (digest `sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53`) on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H. The container reported levels `DbPool=L1 Clock=L1` and `OrderRepo=L2 OrderService=L3 OrderController=L4`. A request sent 100 ms into `close()`, during a 500 ms `onModuleDestroy()`, got `200 {"ok":true}` by default and `503 Service Unavailable` with `return503OnClosing: true`. A child with one more `SIGTERM` listener and a `setInterval` ran its shutdown hooks and was still running 3 s after `SIGTERM`. A child without `enableShutdownHooks()` that sent itself `SIGTERM`: its parent saw exit code `null` and signal `SIGTERM`, and run from `sh` its exit status was 143. Timings not compared (shared machine). Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- `research/nestjs/review-lab-2026-12-02/` — native re-run on 2026-12-02, Windows 11 x64 native, Node 24.22.1 (official Windows x64 build), NestJS 12.6.3, Smart App Control off. `followup/probe-shutdown-signals`: an HTTP application with `enableShutdownHooks()` ended by its parent's `subprocess.kill('SIGTERM')` or `kill('SIGINT')` logged no hook, and the parent saw exit code `null` with that signal. `followup/send-console-ctrl.ps1` sent a console control event to the application's own console with `GenerateConsoleCtrlEvent`: Ctrl+C ran `onModuleDestroy`, `beforeApplicationShutdown(SIGINT)` and `onApplicationShutdown(SIGINT)`, exit code 1 (0 with `useProcessExit: true`); Ctrl+Break with the default list ran no hook, exit code `0xC000013A`; Ctrl+Break with `['SIGINT', 'SIGBREAK', 'SIGTERM']` ran the three phases with `(SIGBREAK)`, then logged `ERROR [NestApplicationContext] Error happened during shutdown` and `Error: kill ENOSYS`, exit code 1, and exit code 0 with `useProcessExit: true`. `fundamentals/lifecycle/probe-lifecycle`: a child that sent itself `SIGTERM` after `enableShutdownHooks()` ran no shutdown hook and its parent saw exit code 1 and no signal, with and without `useProcessExit`; the hook order of `close()` matched the Linux re-run. `followup/probe-shutdown-listeners`: 12 application contexts with `enableShutdownHooks()`; after the 11th, 11 `MaxListenersExceededWarning` lines (`11 SIGHUP listeners added to [process]. MaxListeners is 10`, then `SIGINT` … `SIGTERM`); 12 `SIGTERM` listeners before `close()`, 0 after. [^native]
- [Lifecycle Events](https://docs.nestjs.com/fundamentals/lifecycle-events) — NestJS, living. Rank 1. Backs: module order by distance, awaited hooks, reverse shutdown, `enableShutdownHooks()`, request-scoped exclusion, Windows signals, listener warning. [^docs-lifecycle]
- [Migration guide](https://docs.nestjs.com/migration-guide) — NestJS, living. Rank 1. Backs: hooks called by component hierarchy level in v12. [^migration]
- [on-module-init.hook.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/hooks/on-module-init.hook.ts) — NestJS, 2026. Rank 1. Backs: ascending levels, `Promise.all` per level, module class last. [^src-init]
- [on-module-destroy.hook.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/hooks/on-module-destroy.hook.ts) — NestJS, 2026. Rank 1. Backs: descending levels, `Promise.allSettled`, logged errors. [^src-destroy]
- [injector.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/injector/injector.ts) — NestJS, 2026. Rank 1. Backs: hierarchy level = deepest dependency + 1. [^src-injector]
- [nest-application-context.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/nest-application-context.ts) — NestJS, 2026. Rank 1. Backs: init before bootstrap, the shutdown sequence (the wait for a running initialization, then `prepareClose()` before the destroy hooks), a second signal ignored, `close()` and a signal sharing one sequence, signal listeners and their removal, re-sent signal, `useProcessExit`. [^src-context]
- [nest-application.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/nest-application.ts) — NestJS, 2026. Rank 1. Backs: `prepareClose()` calls the HTTP adapter's `beforeClose()`; `dispose()` closes the socket, microservice and HTTP servers. [^src-app]
- [nest-application-options.interface.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/common/interfaces/nest-application-options.interface.ts) — NestJS, 2026. Rank 1. Backs: `return503OnClosing` answers new requests with `503` during shutdown while in-flight requests complete; default `false`. [^src-options]
- [express-adapter.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/platform-express/adapters/express-adapter.ts) — NestJS, 2026. Rank 1. Backs: `beforeClose()` sets the adapter's shutting-down flag, and with `return503OnClosing` a middleware answers `503 Service Unavailable` once that flag is set. [^src-express]
- [shutdown-signal.enum.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/common/enums/shutdown-signal.enum.ts) — NestJS, 2026. Rank 1. Backs: the default signal list (`SIGHUP`, `SIGINT`, `SIGQUIT`, `SIGILL`, `SIGTRAP`, `SIGABRT`, `SIGBUS`, `SIGFPE`, `SIGSEGV`, `SIGUSR2`, `SIGTERM`), without `SIGBREAK`. [^src-signals]
- [Process: signal events (Node.js v24)](https://nodejs.org/docs/latest-v24.x/api/process.html#signal-events) — Node.js project, living. Rank 1. Backs: default `SIGTERM`/`SIGINT` handling and its removal by a listener; on Windows, `process.kill()` and `subprocess.kill()` with `SIGINT`, `SIGTERM` or `SIGKILL` end the target unconditionally. [^node-signals]

## Related
- `nestjs/fundamentals/modules-and-dependency-injection.md` — the graph whose order these hooks follow.
- `nestjs/fundamentals/injection-scopes.md` — classes that get no hooks.
- `kubernetes/` — how a container platform sends `SIGTERM` and waits before killing a pod.
