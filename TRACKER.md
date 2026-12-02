# Tracker

Work this repo still owes, carried from one session to the next. Format and tool: tracker/v1 (agent-config, home/hooks/tracker/runtime/).

## Open

### T-3 Keep the agent message-error notes and turn them into lessons
- status: open
- next: Add each new misreading to research/_notes/agent-message-errors.md after every run (words, read as, expected, fix); after Phase 4, move the tested ones into instruction-wording-findings.md as IW rows and settle the open entries E8, E19, E20
- from: 2026-11-22

### T-19 dotnet: run the Windows-only checks
- status: open
- priority: low
- next: On a Windows machine, run the WPF WeakEventManager example (delegates-and-events/events.md), Microsoft Fakes, Microsoft.Testing.Platform on .NET Framework and VSTest with a non-.NET adapter (tooling/testing.md); switch their ✅ from docs-only to a Windows lab note
- from: 2026-11-24
- note: Requires: Windows 11 (machine or VM), .NET SDK 10, .NET Framework 4.8 developer pack, Visual Studio Enterprise 17.11 or later for Fakes; a Windows section in dotnet/lab-setup.md; V's OK for those installs. Not possible on the macOS lab.

### T-20 dotnet: Native AOT test runs and dotnet watch
- status: open
- priority: low
- next: Publish an MTP test project and a TUnit project with PublishAot=true, run the native test executables, and run dotnet watch test; record results in knowledge/dotnet/tooling/testing.md
- from: 2026-11-24
- updated: 2026-11-24
- note: Requires: the pinned test packages re-restored into a lab NUGET_PACKAGES folder (the 2026-11-24 lab folder is in a session scratchpad and will not persist: MSTest/MSTest.Sdk 4.5.3, TUnit 1.87.12, xunit.v3 4.0.3); the ILCompiler runtime pack, which the Homebrew SDK ships under packs/runtime.osx-arm64.Microsoft.DotNet.ILCompiler/10.0.12 (check before downloading); LIBRARY_PATH=/opt/homebrew/opt/openssl@3/lib:/opt/homebrew/lib for the native link; V's OK for any new download.

### T-21 dotnet: HttpClient behind a slow DNS server, and the resilience rate limiter under load
- status: open
- priority: low
- next: Run a local DNS server that delays answers, resolve a test host through it from a probe in a container, and measure the documented DNS caveats in knowledge/dotnet/app-model/httpclient-and-ihttpclientfactory.md; then load the standard resilience pipeline until its rate limiter rejects and record where it sits in the order
- from: 2026-11-24
- note: Requires: a DNS server image that can add latency (for example CoreDNS or dnsmasq, a new Docker image download, V's OK), run on a private Docker network so the macOS resolver is untouched; Microsoft.Extensions.Http.Resilience 11.0.1 re-restored into a lab NUGET_PACKAGES folder.

### T-22 dotnet: C# 15 static interface members on an older runtime
- status: open
- priority: low
- next: Compile a C# 15 interface with non-virtual static members against net9.0 or net8.0 in the sdk:11.0 container and run it on that runtime; add the result to knowledge/dotnet/platform/csharp-and-dotnet-versions.md (the seventh C# 15 feature) and the generics docs
- from: 2026-11-24
- note: Requires: an older runtime and its targeting pack inside the container (for example net8.0 via dotnet-install or the sdk:8.0 image; a download, V's OK). The sdk:11.0 image (digest sha256:2794448a…) is already pulled.

### T-23 dotnet: measure DATAS on Linux
- status: open
- priority: low
- next: Rerun the Server GC probes from knowledge/dotnet/runtime/garbage-collection.md with DATAS on and off (DOTNET_GCDynamicAdaptationMode=1/0) in a Linux container, where GC regions are enabled, and add the heap-count and memory numbers next to the macOS result (DATAS has no effect on macOS because regions are off there)
- from: 2026-11-24
- note: Requires: the already-pulled mcr.microsoft.com/dotnet/sdk:11.0 image for .NET 11 (offline); for .NET 10 numbers, the sdk:10.0 image (about 900 MB download, V's OK). Give the container several CPUs (docker run --cpus 8).

### T-24 dotnet: measure Microsoft's headline performance figures
- status: open
- priority: low
- next: With BenchmarkDotNet, measure the Dynamic PGO gain (default versus DOTNET_TieredPGO=0) on a few realistic benchmarks and check BenchmarkDotNet's MemoryDiagnoser accuracy claim; update knowledge/dotnet/runtime/jit-tiering-and-aot.md and performance/measuring-and-reducing-allocations.md, which cite those figures from Microsoft and BenchmarkDotNet only
- from: 2026-11-24
- updated: 2026-11-24
- note: Requires: BenchmarkDotNet 0.15.8 re-restored into a lab NUGET_PACKAGES folder (the 2026-11-24 copy is in a session scratchpad and will not persist); a project, not a file-based app (BenchmarkDotNet 0.15.8 cannot run from a file-based app); a quiet machine.

### T-27 Bun docs: run the Windows-only checks
- status: open
- priority: low
- next: On a Windows machine with Bun 1.4.5: install with Scoop (scoop install bun, scoop update bun) and the PowerShell script; run Bun.secrets with Credential Manager (persist local vs enterprise), Bun.cron with Task Scheduler (schtasks, the 48-trigger cap), Bun.WebView (Chrome or Edge), Bun.Image through WIC, the bundled SQLite, Bun Shell builtins and the default shell of bun run, bun:ffi dlopen of a .dll, --fetch-preconnect, the DNS default backend, the cross-compiled .exe files and the --windows-* metadata flags; turn each docs-only row in knowledge/bun/ (what-bun-is, running-code-and-transpilation, builtin-utilities-reference, processes-and-shell, workers-ffi-and-native-code, sqlite-and-sql, networking-apis-reference, single-file-executables) into a Windows lab result
- from: 2026-11-25

### T-28 Bun docs: sign and notarize a compiled executable with V's Developer ID
- status: open
- priority: low
- next: With V's own Developer ID Application certificate (security find-identity -v -p codesigning): sign a bun build --compile binary with the entitlements of the Bun codesign guide, notarize it with xcrun notarytool, then check spctl --assess --type open --context context:primary-signature (expect 'Notarized Developer ID', as the Homebrew bun binary shows) and a quarantined download; record it in knowledge/bun/bundler/single-file-executables.md
- from: 2026-11-25

### T-29 Bun docs: GitHub Actions annotations on a real runner
- status: open
- priority: low
- next: With V's OK to push, run a one-off workflow on a throwaway branch (oven-sh/setup-bun, bun test with one failing test and one load error) and record how the ::error lines Bun prints under GITHUB_ACTIONS=true render as annotations; update knowledge/bun/testing/test-config-coverage-reporters.md, then delete the branch
- from: 2026-11-25

### T-30 Bun docs: version-history checks that need more Bun images
- status: open
- priority: low
- next: With V's OK to pull oven/bun:1.3.0, 1.3.2, 1.3.5, 1.3.10 and 1.3.11 (about 87 MB each), check the claims still cited only to release notes: the isolated-linker default by configVersion (1.3.0, 1.3.2), default trust only for npm packages and YAML 1.2 (1.3.5), the emitDecoratorMetadata change (1.3.11); files: knowledge/bun/package-manager/linkers-hoisted-and-isolated.md, lifecycle-scripts-and-supply-chain.md, fundamentals/module-resolution-and-loaders.md, running-code-and-transpilation.md
- from: 2026-11-25

### T-31 Bun docs: static-route speed with a real load generator
- status: open
- priority: low
- next: With V's OK to pull a load generator image (oha or wrk), rerun the 'static routes are at least 15% faster' check in knowledge/bun/http-and-networking/bun-serve.md with the client in its own container on its own CPUs (docker --cpuset-cpus), median of 5 or more; the in-container fetch client was the bottleneck (ratios 1.06 and 0.89)
- from: 2026-11-25

### T-32 Bun docs: canary DOM test environment with happy-dom and jsdom
- status: open
- priority: low
- next: In oven/bun:canary (1.4.6-canary.1 or later), bun add -d happy-dom jsdom, then check that [test] environment, --environment and the @vitest-environment comment give tests a document; update knowledge/bun/testing/bun-test-runner.md and test-config-coverage-reporters.md (only 'the key is read' is verified now)
- from: 2026-11-25

### T-33 Bun docs: checks that need a person at the screen
- status: open
- priority: low
- next: Open a Bun heap snapshot (Bun.generateHeapSnapshot and v8.writeHeapSnapshot) in Safari Web Inspector and Chrome DevTools (knowledge/bun/internals/javascriptcore-engine.md), and debug a script with the Bun VS Code extension (fundamentals/watch-hot-and-debugging.md); both need someone at the window, so V or a session with screen control
- from: 2026-11-25

### T-34 Bun docs: checks that need special hardware or system settings
- status: open
- priority: low
- next: Run Bun 1.4.5 x64 on a CPU without SSE4.2 (fundamentals/what-bun-is.md); trace clonefile/fcopyfile and kevent64 on macOS with dtruss, which needs System Integrity Protection off (system-apis/file-io.md, internals/event-loop-and-scheduling.md); observe DO_NOT_TRACK on macOS and Windows crash reporting (fundamentals/configuration-and-environment.md). Leave 'natively implemented dlopen' and 'you free native memory' docs-only: they describe internals with no switch to compare
- from: 2026-11-25

### T-35 Bun docs: the 24-hour default of Bun.CSRF
- status: open
- priority: low
- next: Generate a Bun.CSRF token, keep it, and verify it again after 24 hours and 1 minute without maxAge (the system clock cannot be faked for it); record the result in knowledge/bun/system-apis/builtin-utilities-reference.md
- from: 2026-11-25

### T-50 perf-patterns skill: one index per kind of repository, measured
- status: open
- next: V's plan (2026-11-26): when a perf-reviewer agent is set up per kind of repo (client, server, data), give each an index with only its rows. Build the split from skills/perf-patterns/SKILL.md (its domain groups), run arm S with each smaller index on the samples of its domains, and compare class ids, trap results and USD per review with round 3 (0.084 USD with 135 rows; calibration doc 6.5). Calibration runs cost money: get V's go-ahead with an estimate first
- from: 2026-11-26

### T-53 V8, Node.js and Chrome labs: run the matrix on Windows
- status: open
- next: On a Windows machine (x64, and arm64 if one is at hand) with Node.js 22, 24 and 25 installed: re-run the embedded scripts of knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md, v8-object-and-value-representation-deep-dive.md, v8-memory-and-startup-deep-dive.md and of knowledge/performance/code-review/problem-classes-javascript-engine.md, problem-classes-javascript-language.md and problem-classes-nodejs-runtime.md, as their sections 'Other builds and versions' describe; add a Windows column to each matrix table. Windows-specific points to check: process.memoryUsage() fields, the libuv thread pool script, startup timings, and an Electron app run with ELECTRON_RUN_AS_NODE=1 for the pointer-compression case. ALSO (moved here from T-60 on 2026-11-29 by V's decision): Chrome background tabs on Windows. With Chrome installed there, run the cases of section 6.2 of the compiler deep dive: the probe in a front tab, a hidden tab, a minimized window and a covered window; a front tab that is then hidden; a visible window without the focus; a hidden tab with --disable-renderer-backgrounding and with --disable-background-timer-throttling; default headless and headless with --disable-renderer-backgrounding. Purpose: lowering a hidden renderer's priority is operating-system code (on macOS base/process/process_mac.cc), so 'a hidden tab stays in Maglev code and runs slower' may differ on Windows. The runner browser-run.mjs (modes visible, hidden-tab, minimized, occluded, visible-then-hidden, unfocused, focused) and the probes are in the doc's details blocks; its screen-lock check and window placement are macOS code and need a Windows equivalent. V will say when a Windows machine is available
- from: 2026-11-27
- updated: 2026-11-29

### T-55 V8 and Node.js labs: timings on real x64 hardware
- status: open
- next: This Mac is arm64 (Apple M2): x64 Node.js runs only under emulation, where V8 starts with --no-turbofan and timings mean nothing. On an Intel or AMD machine (Linux, an Intel Mac, or the Windows x64 machine of T-53): (1) confirm the top compiler is on by default (node --v8-options | grep turbofan); (2) run the timing scripts marked 'not run' in the E2 and E9 columns of the 'Other builds and versions' parts of knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md, v8-object-and-value-representation-deep-dive.md, v8-memory-and-startup-deep-dive.md and of the three JavaScript and Node.js catalogs under knowledge/performance/code-review/; (3) on Linux x64 also run them on the unofficial build node-v24.22.3-linux-x64-pointer-compression (same V8 13.6) to get the compute cost of pointer compression, which the emulated runs could not measure; record per doc as the E9 pass did.
- from: 2026-11-27

### T-59 Cross-engine checks: Safari itself, and bytes on SpiderMonkey
- status: open
- next: DONE on 2026-11-28: bytes, closures and slices on SpiderMonkey, measured in the SpiderMonkey shell of Firefox 161.0 (downloaded from Mozilla's archive with V's OK, checksum checked, run in a container): part 4.34 of knowledge/js-runtime/v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md. LEFT: Safari itself. One attempt on 2026-11-28 with V's permission (open -a Safari on a local test page): Safari did not start on V's work Mac, and it does not exist for Linux, so no container can run it. On a Mac where Safari opens: serve each check's script from 127.0.0.1 as the doc's section 2.3 describes, open it in Safari, and compare with the JSC-mac and JSC-page columns.
- from: 2026-11-28
- updated: 2026-11-28
- note: Safari's CFBundleVersion on this Mac is 21622.2.11.11.9, the same number as the JavaScriptCore framework that the jsc shell runs.

### T-61 JavaScript best practices: build a compact skill index from the knowledge-base docs (only if V asks)
- status: open
- priority: low
- next: V, 2026-11-28: the best practices live in knowledge/javascript/best-practices/ as documents and are not installed as skills or a plugin. If V later wants them as agent skills, build a separate, compact Markdown index from those docs: only the rules and a short explanation a person or an AI can follow, no evidence tables. Do nothing until V asks. Starting material from the first attempt (four SKILL.md wrappers with a 'How to apply' list for an agent, and 17 reference files): commit 03e5d51 of conanjs/agent-config-next, kept by GitHub as refs/pull/1/head of the closed pull request 1 after the branch skills/js-practices was deleted (git fetch origin pull/1/head). The knowledge-base docs are newer and more complete than those files: take rules and numbers from the docs, only the agent-facing wording from the old wrappers.
- from: 2026-11-28
- updated: 2026-11-28

### T-64 java: tighten the JMH lookup benchmark
- status: open
- next: Re-run research/java/service-practices/bench.sh with longer warm-up/measurement (e.g. 5x1s, 3 forks), add a miss-rate parameter, and replace the table in knowledge/java/measuring-java-work.md if the error bars shrink
- from: 2026-12-01

### T-65 java: cover the lookup-only Java branches with labs
- status: open
- next: Add lab-backed deep dives for java.net.http.HttpClient timeouts, System.Logger/JUL, modules and jlink, reflection limits, and a G1 vs ZGC pause comparison; then move those rows in knowledge/java/decision-map.md from lookup-only to lab
- from: 2026-12-01

### T-67 PostgreSQL topic: translate the Vietnamese docs to English
- status: waiting
- next: Translate field-map, data-model-and-sql, pagination, query-performance, transactions-and-locks, queues-and-events, replication-and-recovery, operations-and-migrations, specialist-sql, statement-transition-tables, reproduce-lab and the postgresql/index.md intro to English without dropping any unit (KB-13); then drop the '(in Vietnamese)' notes in advisory-locks.md and the two deep dives
- waiting-on: V: which session does it (session db752705 wrote them and is stopped)
- from: 2026-12-01 · 2026-12-01 · V asked that KB docs be written in English

### T-68 ORM and migration problem classes: update the queued ACCESS EXCLUSIVE note
- status: open
- next: knowledge/performance/code-review/problem-classes-orm-and-migrations.md Lookup notes says no PostgreSQL 19 page states that a waiting ACCESS EXCLUSIVE request blocks later readers; functions-info (pg_blocking_pids soft block) and src/backend/storage/lmgr/README do, and knowledge/postgresql/locking-deep-dive.md §3.4 and §4.1 measured it on 16.13–19.0. Rewrite that note with those sources and a link, then run review-knowledge-doc
- from: 2026-12-01 · 2026-12-01 · locking-deep-dive review

### T-69 NestJS docs: remaining fundamentals and pipeline pages
- status: open
- priority: normal
- next: Cover dynamic modules, async providers, module reference and lazy loading, discovery, execution context, controllers and routing (v12 route conflicts), custom decorators, interceptors in depth and serialization
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-70 NestJS docs: application techniques
- status: open
- priority: normal
- next: Cover configuration (@nestjs/config 12 Standard Schema), logging (v12 structured params), events and CQRS, queues (@nestjs/bullmq), HTTP client, file upload and storage, mail and i18n
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-71 NestJS docs: data integrations and caching
- status: open
- priority: normal
- next: Cover the TypeORM module in depth, Prisma, Drizzle, MikroORM, Mongoose, Sequelize side by side, and @nestjs/cache-manager
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-72 NestJS docs: microservices and gRPC
- status: open
- priority: normal
- next: Cover transports, ClientProxy, hybrid apps, gRPC (v12 GrpcExceptionFilter), message brokers (NATS v3, Kafka regex) and the microservice pipeline with pre-request hooks
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-73 NestJS docs: run @nestjs/locks, @nestjs/idempotency and @nestjs/outbox in the lab
- status: open
- priority: normal
- next: Run two app instances against PostgreSQL and Redis for each package; replace the docs-only rows in nestjs/concurrency/choosing-a-concurrency-guard.md and replicas-and-scheduled-jobs.md with lab results
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-74 NestJS docs: security, reliability and observability
- status: open
- priority: low
- next: Cover authentication and authorization, helmet, CORS, CSRF, rate limiting, encryption; resilience, durable workflows, health checks (Terminus v12), @nestjs/observe and OpenTelemetry
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-75 NestJS docs: testing, API styles, AI/MCP and tooling
- status: open
- priority: low
- next: Cover unit and e2e testing (Jest on Node 24.9+, Vitest), OpenAPI, GraphQL, WebSockets, the AI and MCP modules, the CLI and monorepos, devtools, deployment and serverless, and coming from other frameworks
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-76 Rust best practices: allocation limits under other overcommit modes
- status: open
- next: In a Linux VM where vm.overcommit_memory can be set, run sec/s1c_alloc_limits.rs and run_sec3.sh (knowledge/rust/best-practices/best-practices-lab-deep-dive.md §4.3) with modes 0 and 2; add the results to S1/S2 there and to RB-S1/RB-S2 in untrusted-input-and-secrets.md
- from: 2026-12-01

### T-77 Rust best practices: crash test of the atomic-replace recipe
- status: open
- next: Write the temp-file + sync_all + rename + directory sync recipe of RB-I7 (knowledge/rust/best-practices/io-files-and-processes.md) into a program, kill the VM (not the container) during writes, and check the file after reboot; record it in best-practices-lab-deep-dive.md §4.2
- from: 2026-12-01

### T-78 Rust best practices: run RB-D5 to RB-D7 in the lab
- status: open
- next: In rustlab-bp:1 (knowledge/rust/best-practices/best-practices-lab-deep-dive.md §2): cargo install a crate with and without --locked and compare the versions; cargo +nightly update -Z direct-minimal-versions on a sample crate; cargo-semver-checks on a struct field addition; add rows to §4.5 and replace 'Not run in the lab' in dependencies-and-releases.md
- from: 2026-12-01

### T-79 Rust best practices: re-run the synchronization timings on a quiet machine
- status: open
- next: Run sync/run_sync_time.sh and run_sync_repeat.sh (knowledge/rust/best-practices/synchronization-patterns-deep-dive.md §4.2) with each pass started below load average 3.0, rerun aggregate.py and paired_wins.py, and update §4.2, threads-and-locks.md and async-tasks-and-coordination.md where a verdict changes
- from: 2026-12-01

### T-80 Go best practices: re-run the timing labs on a quiet machine
- status: open
- priority: low
- next: Re-run the timed benchmarks of knowledge/go/concurrency/synchronization-deep-dive.md §4 (counters, read-mostly map, RWMutex crossover, config swap, broadcast queue, tiny tasks, channel buffers, defer) and GB-P15 (encoding/json, one run only) with -count 10 while the one-minute load average is below 3; update the ratios in the deep dive, concurrency-and-synchronization.md and performance-and-memory.md if any order changes
- from: 2026-12-01 · 2026-12-01 Go best-practices session; the first runs had load averages of 4.7 to 15.7
- note: Lab programs are in the session folder go-lab/sync-deep-dive and go-lab/performance (copy them into the repo lab before the session folder is gone)

### T-81 Go standard library: containers, hashing and compression reference
- status: open
- priority: low
- next: Write knowledge/go/standard-library/containers-hashing-and-compression.md (container/heap, list, ring; hash/maphash, fnv, crc32/crc64; math/big and math/bits; compress/gzip Close and footer, multistream; archive basics linking GB-X9) with each row run in golang:1.27.4
- from: 2026-12-01 · 2026-12-01 Go best-practices session: planned with regexp, only the regexp part had lab evidence

### T-82 Go API design: check staticcheck SA1019 and apidiff across modules
- status: open
- priority: low
- next: In two modules (library and importer) mark a function Deprecated: and confirm staticcheck 2026.2.2 reports SA1019 in the importer; run golang.org/x/exp/cmd/apidiff on the GB-A2/GB-A3 breaking changes; add the results to knowledge/go/best-practices/package-and-api-design.md
- from: 2026-12-01 · 2026-12-01: SA1019 did not fire within one module; apidiff not run

### T-83 Python KB: interactive shell (PyREPL) doc
- status: open
- priority: low
- next: Probe PyREPL on CPython 3.15.2 through a pty, write python/tooling/interactive-shell.md, then map Tutorial chapters 14 and 16 in python/learning-path.md
- done-when: exists knowledge/python/tooling/interactive-shell.md
- from: 2026-12-01

### T-84 Python KB: sqlite3 databases doc
- status: open
- priority: low
- next: Run sqlite3 probes on 3.15.2 (autocommit, transactions, placeholders, adapters, row factories) and write python/standard-library/sqlite3-databases.md
- done-when: exists knowledge/python/standard-library/sqlite3-databases.md
- from: 2026-12-01

### T-85 Python KB: C extensions and ctypes subtopic
- status: open
- priority: low
- next: Build a minimal C extension for python3.15 and python3.15t (Py_mod_gil, abi3) and probe ctypes; write a python/extending/ subtopic
- done-when: exists knowledge/python/extending/index.md
- from: 2026-12-01

### T-86 Python KB: sockets, network clients and pickle docs
- status: open
- priority: low
- next: Write python/standard-library docs for socket/ssl/urllib clients and for pickle protocols and __reduce__, each with lab probes
- done-when: exists knowledge/python/standard-library/sockets-and-network-clients.md
- from: 2026-12-01

### T-87 Python KB: versions and support-status doc
- status: open
- priority: low
- next: From the devguide versions page and PEP 602, write python/python-versions-and-support.md with a feature-by-version table checked in the lab
- done-when: exists knowledge/python/python-versions-and-support.md
- from: 2026-12-01

### T-88 Python best practices: Windows and x86-64 checks
- status: open
- priority: low
- next: Run probe_security.py (shell=True, file modes) on Windows and bench_perf.py on x86-64 Linux; add the results as ranges to security.md and performance.md
- from: 2026-12-01

### T-90 dotnet SIMD: measure x64 (AVX2, AVX-512)
- status: open
- priority: low
- next: Run the SIMD probes (simd.cs, count.cs, pnse.cs as described in performance/simd-and-vectorization.md) on an x64 machine, also with DOTNET_EnableAVX2=0 and DOTNET_EnableHWIntrinsic=0; add the x64 results to that doc
- from: 2026-12-01 · 2026-12-01 · f4a6c0b

### T-91 dotnet: re-run timing claims on a quiet machine
- status: open
- priority: low
- next: Re-run the BenchmarkDotNet suite of best-practices/performance-strings-and-collections.md and the timing probes of the signaling, expression-trees and SIMD docs at a load average below 2; update the ranges
- from: 2026-12-01 · 2026-12-01 · f4a6c0b

### T-92 dotnet KB: ADO.NET and data access doc
- status: open
- priority: normal
- next: Start a dotnet/data/ subtopic: DbConnection, DbCommand, parameters, pooling and transactions, run with Microsoft.Data.Sqlite in a lab folder
- from: 2026-12-01 · 2026-12-01 · learning-path not-yet-covered

### T-93 dotnet KB: gRPC and SignalR doc
- status: open
- priority: low
- next: Write app-model docs for gRPC services and clients and for SignalR hubs, each run in the .NET 10 lab
- from: 2026-12-01 · 2026-12-01 · learning-path not-yet-covered

### T-94 dotnet KB: localization and resources doc
- status: open
- priority: low
- next: Write an app-model doc on IStringLocalizer, resource files and satellite assemblies, with a lab run
- from: 2026-12-01 · 2026-12-01 · learning-path not-yet-covered

### T-95 dotnet KB: processes and OS signals doc
- status: open
- priority: low
- next: Write an io doc on System.Diagnostics.Process (ArgumentList, redirection, exit codes) and PosixSignalRegistration, run on macOS and in the Linux container
- from: 2026-12-01 · 2026-12-01 · learning-path not-yet-covered

### T-96 dotnet: Windows checks for the 2026-12-01 docs
- status: open
- priority: low
- next: On Windows: named EventWaitHandle and Semaphore (signaling-and-coordination.md), PerfView/ETW next to dotnet-trace (tracing-metrics-and-diagnostic-tools.md); record results in those docs
- from: 2026-12-01 · 2026-12-01 · f4a6c0b
- note: Complements T-19, which covers the 2026-11-24 docs

### T-97 Decide on the scope additions the 2026-12-01 doc review did not apply
- status: open
- next: Read the 'Not applied' lists in research/_audit/copilot-docs-review-2026-12-01/fixes/*.md (e.g. PostgreSQL 18 WITHOUT OVERLAPS, NOT NULL NOT VALID, failover slots and incremental backup, pg_upgrade statistics step, transaction_timeout not covering prepared transactions, virtual-thread pinning flags); ask V which to add, then add them with sources or a lab run and run the review-knowledge-doc skill
- from: 2026-12-01

### T-98 Re-run the Java JDBC lab the 2026-12-01 review could not run
- status: open
- next: With V's OK to download postgresql-42.7.8.jar from Maven Central, run 'bash research/java/service-practices/run.sh jdbc' and compare every printed value with knowledge/java/jdbc-transactions-and-paging.md (the review only replayed its SQL in psql); the JMH half is T-64
- from: 2026-12-01

### T-99 Fix the PostgreSQL concurrency-lab README: run window and image
- status: open
- next: research/postgresql/concurrency-lab/README.md says the runs were at 18:20 and its run command starts postgres:18 (18.7), while locking-deep-dive.md and transactions-and-isolation-deep-dive.md say 18:35 and 18.3; find the real window from the out/*.txt timestamps and make README and docs agree (review finding pg-tx F14)
- from: 2026-12-01

### T-101 dotnet: re-run the labs that need NuGet packages
- status: open
- next: With V's OK to download from nuget.org: run the xUnit lab of knowledge/dotnet/best-practices/testing.md (xunit.v3 4.0.3, Microsoft.Extensions.TimeProvider.Testing 10.11.1), and the HybridCache (caching.md), TensorPrimitives (performance/simd-and-vectorization.md) and FakeTimeProvider probes the 2026-12-02 review cut out; compare with each doc and record the run in its References
- from: 2026-12-02

### T-102 Rust best practices: re-run the cargo-deny experiment D4
- status: open
- next: With V's OK to install cargo-deny and fetch the RustSec advisory database: run D4 of knowledge/rust/best-practices/best-practices-lab-deep-dive.md (cargo deny init, then cargo deny check advisories and licenses) in rustlab-bp:1; compare with the doc and RB-D4 in dependencies-and-releases.md
- from: 2026-12-02

### T-103 Python best practices: run the free-threaded probes in a Linux container
- status: open
- next: Build or obtain a CPython 3.15.2 free-threaded (python3.15t) Linux image with V's OK, re-run the free-threaded probes of knowledge/python/best-practices/python-best-practices-lab-deep-dive.md and concurrency/synchronization-deep-dive.md §4.5 (so far run only on the macOS host), and record the results
- from: 2026-12-02

### T-104 Cloud Storage copy preconditions: re-run the live test
- status: open
- next: With credentials for a versioned development bucket, re-run the guarded and built-in copy sequence of knowledge/gcp/storage-copy-preconditions.md on @google-cloud/storage 5.20.5 and on 6.4.0 or later (the doc's 6.4.0 claim is from source only); record versions and results without bucket or identity identifiers
- from: 2026-12-02

### T-106 dotnet KB: ASP.NET Core authentication and authorization doc
- status: open
- priority: high
- next: Write knowledge/dotnet/app-model/authentication-and-authorization.md (concept). Gap: Every real ASP.NET Core service needs it and the app-model index lists it as not covered; the pipeline doc only shows a 401 problem-details response. Practitioners get 401 versus 403, scheme selection, middleware order and policy evaluation wrong, and all of it is observable in a lab. Next: Read the ASP.NET Core security overview, then the Authentication overview (aspnet/core/security/authentication/), Authorization introduction and policy-based authorization pages, and the JWT bearer configuration page. Lab on .NET 10 (Homebrew SDK 10.0.x, plus the sdk:11.0 container for .NET 11 differences): a minimal API with cookie authentication (shared framework, no download) and JWT bearer (Microsoft.AspNetCore.Authentication.JwtBearer 10.x, NuGet download, V's OK); probe 401 versus 403 with problem details, RequireAuthorization and AllowAnonymous on groups, policies with requirements and handlers, a default and a fallback policy, and the order UseAuthentication/UseAuthorization relative to routing and CORS. Sources opened in the 2026-12-02 topic survey: https://learn.microsoft.com/en-us/aspnet/core/security/
- from: 2026-12-02

### T-107 dotnet KB: Entity Framework Core topic (DbContext, change tracking, queries, migrations, concurrency)
- status: open
- priority: high
- next: Write knowledge/ef-core/index.md (first doc knowledge/ef-core/dbcontext-and-change-tracking.md) (concept). Gap: learning-path.md lists EF Core as a future topic of its own and T-92 covers only raw ADO.NET. The official overview names the production pitfalls (many Includes, lazy loading, migrations at startup, concurrency handling, default column types), and each can be shown with SQL logs in a lab. Next: Read the EF Core overview, then DbContext lifetime and pooling, Change tracking, Efficient querying (single versus split queries, N+1), Applying migrations, and Handling concurrency conflicts. Lab on .NET 10 with Microsoft.EntityFrameworkCore.Sqlite 10.x and the dotnet-ef tool (NuGet download, V's OK): log the generated SQL with LogTo, show N+1 against Include and AsSplitQuery, AsNoTracking memory and time, a DbUpdateConcurrencyException from a row-version token, a scoped DbContext against AddDbContextPool, and a migration bundle against Database.Migrate at startup. Build on the T-92 data/ subtopic if it lands first. Sources opened in the 2026-12-02 topic survey: https://learn.microsoft.com/en-us/ef/core/
- from: 2026-12-02

### T-108 dotnet KB: health checks, readiness and liveness, and SDK container publishing
- status: open
- priority: normal
- next: Write knowledge/dotnet/app-model/health-checks-and-containers.md (how-to). Gap: This is the operations gap: nothing covers how a .NET service reports health to an orchestrator or how it is packaged as an image. The docs carry claims worth checking: Degraded returns HTTP 200 by default, checks run on every probe with no timer, the publisher Delay and Period defaults are 5 s and 30 s, and ShortCircuit does not silence Kestrel logs. Next: Read the Health checks in ASP.NET Core page (.NET 10 and 11 view) and the .NET SDK container creation overview, then the sdk-publish and container properties reference pages. Lab: a .NET 10 minimal API with AddHealthChecks, tagged ready and live endpoints, a throwing check, custom ResultStatusCodes, an IHealthCheckPublisher with timestamps, and MapHealthChecks(...).ShortCircuit() with log output; then dotnet publish /t:PublishContainer inside the already pulled mcr.microsoft.com/dotnet/sdk:11.0 image (or the host Docker daemon) and inspect the image's base image, user, exposed port and size, including ContainerFamily chiseled variants (base image pull, V's OK). Sources opened in the 2026-12-02 topic survey: https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/health-checks, https://learn.microsoft.com/en-us/dotnet/core/containers/overview
- from: 2026-12-02

### T-109 dotnet KB: web security middleware doc (CORS, antiforgery, HTTPS and HSTS, Data Protection, user secrets)
- status: open
- priority: normal
- next: Write knowledge/dotnet/app-model/web-security-middleware.md (concept). Gap: best-practices/secure-coding.md covers cryptography and code-level rules but not the ASP.NET Core protections listed on the official security page. Misconfigured CORS, missing antiforgery on form endpoints, and Data Protection keys lost on container restart (cookies stop decrypting) are common production bugs that a lab can reproduce. Next: Read the security overview's linked pages: CORS, Prevent XSRF/CSRF, Enforce HTTPS, Data Protection introduction and key management, and Safe storage of app secrets in development. Lab on .NET 10 using only the shared framework: preflight requests with and without a CORS policy (AllowAnyOrigin plus credentials), antiforgery validation on a minimal API form post, Data Protection keys in an ephemeral container directory against PersistKeysToFileSystem across a restart (sdk:11.0 container), and the dotnet user-secrets store location and precedence. First check secure-coding.md so this doc does not repeat it. Sources opened in the 2026-12-02 topic survey: https://learn.microsoft.com/en-us/aspnet/core/security/
- from: 2026-12-02

### T-110 dotnet KB: built-in OpenAPI document generation doc
- status: open
- priority: low
- next: Write knowledge/dotnet/app-model/openapi.md (how-to). Gap: The app-model index lists OpenAPI as not covered, and the pipeline doc already recommends TypedResults for OpenAPI metadata without showing the output. Since .NET 9, Microsoft.AspNetCore.OpenApi replaced Swashbuckle in templates. Build-time generation and transformers are concrete behavior that a lab can diff. Next: Read the OpenAPI overview, the Generate OpenAPI documents (aspnetcore-openapi) page, and the transformers and include-metadata pages for .NET 10 and 11. Lab on .NET 10: AddOpenApi and MapOpenApi with Microsoft.AspNetCore.OpenApi 10.x and Microsoft.Extensions.ApiDescription.Server (NuGet download, V's OK). Compare the documents produced for a handler returning an anonymous value, TypedResults and Results<Ok<T>, NotFound>; check the OpenAPI version emitted by .NET 10 against .NET 11 (sdk:11.0 container); generate at build time with OpenApiGenerateDocumentsOnBuild; add a document transformer; check how .NET 10 validation attributes and nullable annotations show in the schema. Sources opened in the 2026-12-02 topic survey: https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/overview
- from: 2026-12-02

### T-111 Python KB: building and publishing a package to PyPI (TestPyPI, Trusted Publishing, dependency groups, inline script metadata)
- status: open
- priority: high
- next: Write knowledge/python/modules-and-packaging/building-and-publishing-packages.md (how-to). Gap: The current packaging doc stops at building a wheel locally. Practitioners also need the release path and the newer metadata specs: building the sdist and wheel and checking them, uploading to TestPyPI and then PyPI, a GitHub Actions release that uses Trusted Publishing (OIDC, OpenID Connect) instead of API tokens, PEP 735 [dependency-groups], and PEP 723 inline script metadata. The KB mentions none of these (0 hits), and they touch both security and day-to-day operations. Next: Read the packaging.python.org tutorial 'Packaging Python Projects', 'Using TestPyPI', 'Publishing package distribution releases using GitHub Actions CI/CD workflows', 'Tool recommendations', and the specs 'Dependency Groups' and 'Inline script metadata'. Lab in the python:3.15.2-slim container: run python -m build on a demo project and inspect the wheel and sdist contents; resolve a [dependency-groups] table with pip install --group (pip 25.1 or later); run a PEP 723 script with a runner that supports it; upload to TestPyPI only with V's OK and a test token (otherwise mark Trusted Publishing unverified and cite only the docs). Sources opened in the 2026-12-02 topic survey: https://packaging.python.org/en/latest/guides/
- from: 2026-12-02

### T-112 Python KB: logging configuration for applications (dictConfig, QueueHandler, multi-process, structured logging)
- status: open
- priority: high
- next: Write knowledge/python/tooling/logging-configuration.md (how-to). Gap: The tooling doc covers only the basics of logging (levels, basicConfig, defaults). Production services need more than that: dictConfig, handlers that do not block (QueueHandler and QueueListener), adding context with LoggerAdapter, filters and contextvars, logging safely from several processes, file rotation, structured or JSON logging, and the cookbook's 'patterns to avoid' (for example, adding a handler other than NullHandler inside a library). The KB mentions dictConfig only 3 times and QueueHandler not at all. Next: Read the Logging HOWTO, the Logging Cookbook (dictConfig, QueueHandler, the contextvars and multiprocessing sections, structured logging, 'Patterns to avoid') and the logging.config reference. Lab on CPython 3.15.2 (and python3.15t): load a dictConfig with a QueueHandler (the 3.12+ 'listener' key) and check that it does not block; send ProcessPoolExecutor workers' output to one file through a queue; attach a request ID with a contextvars filter in asyncio tasks; show what goes wrong when two handlers rotate the same file. Sources opened in the 2026-12-02 topic survey: https://docs.python.org/3/howto/logging-cookbook.html
- from: 2026-12-02

### T-113 Python KB: subinterpreters and InterpreterPoolExecutor (concurrent.interpreters)
- status: open
- priority: normal
- next: Write knowledge/python/concurrency/subinterpreters.md (concept). Gap: Python 3.14 added concurrent.interpreters and InterpreterPoolExecutor, a third way to run code in parallel next to processes and free threading. Today the KB mentions them only in passing (3 hits). Practitioners need the trade-offs: which objects are shared and which are pickled, NotShareableError, the fact that subinterpreters are not a security boundary, extension modules that do not support them, and how start-up cost and throughput compare with ProcessPoolExecutor and python3.15t threads. Next: Read the concurrent.interpreters library page, the InterpreterPoolExecutor section of concurrent.futures, PEP 734 and the What's New in 3.14 entry. Lab on CPython 3.15.2 (macOS host, with a Linux container re-run next to T-103): time the same CPU-bound job under ProcessPoolExecutor, InterpreterPoolExecutor and ThreadPoolExecutor on python3.15t; test passing objects through a Queue (mutable objects arrive as copies, memoryview is shared); trigger NotShareableError; check whether an extension module that is not isolated fails to import. Sources opened in the 2026-12-02 topic survey: https://docs.python.org/3/library/concurrent.interpreters.html
- from: 2026-12-02

### T-114 Python KB: shipping types from a library (py.typed, stub files, overloads, annotation quality)
- status: open
- priority: normal
- next: Write knowledge/python/typing/typing-libraries-and-stubs.md (how-to). Gap: The typing docs cover writing annotations but not how a library publishes them. This proposed doc would cover the py.typed marker, inline types versus stub-only packages (-stubs), the .pyi syntax rules, @overload, testing annotation quality, and how type checkers treat a package with no types. Library authors need it, and today the KB mentions stubs and .pyi files only 4 times. Next: Read the typing.python.org guides 'Typing Python Libraries' and 'Writing and Maintaining Stub Files', the reference 'Testing and Ensuring Type Annotation Quality', and the spec chapters 'Distributing type information' and 'Overloads'. Lab in the python:3.15.2-slim container: build two small wheels, one with py.typed and one with a separate -stubs package; install each and run mypy and pyright (record their versions) against a consumer project, to show which types each checker resolves, and the reports with and without py.typed. Sources opened in the 2026-12-02 topic survey: https://typing.python.org/en/latest/
- from: 2026-12-02

### T-115 Java KB: upgrading services from JDK 21 to JDK 25 LTS
- status: open
- priority: high
- next: Write knowledge/java/upgrading-21-to-25.md (deep-dive). Gap: Every doc pins Java 21, but JDK 25 is the current LTS (long-term support) release. Teams need to know what breaks: the Security Manager is permanently disabled, and removed APIs and internal-API use show up in jdeps. They also need to know which final features they can adopt now, such as scoped values, flexible constructor bodies and module import declarations, and what a lab shows instead of release notes. Next: Read the JDK 25 Migration Guide sections 'Significant Changes in the JDK', 'Security Updates', 'Removed APIs' and 'Preparing for Migration', plus the JEP pages for scoped values (JEP 506), flexible constructor bodies (JEP 513), module import declarations (JEP 511) and Security Manager removal (JEP 486). Lab: compile and run the existing research/java/service-practices fixtures on Temurin 21.0.13 and Temurin 25.0.x containers side by side. Run 'jdeps --jdk-internals' on the lab jar, then record every warning, behaviour difference and passing assertion. Sources opened in the 2026-12-02 topic survey: https://docs.oracle.com/en/java/javase/25/, https://docs.oracle.com/en/java/javase/25/migrate/getting-started.html
- from: 2026-12-02

### T-116 Java KB: diagnosing memory leaks, hangs and OutOfMemoryError with JDK tools
- status: open
- priority: high
- next: Write knowledge/java/troubleshooting-leaks-and-hangs.md (how-to). Gap: The KB measures work but has no runbook for production incidents: heap that keeps growing, a stuck thread pool, an OOM kill in a container. On-call engineers need exact jcmd, jstack and heap-dump steps, plus how to read the results. Every step can be reproduced in a lab. Next: Read the JDK 25 Troubleshooting Guide part I pages 'Prepare Java for Troubleshooting', 'Diagnostic Tools' and 'Troubleshoot Memory Leaks', plus the jcmd man page from JDK Tool Specifications. Lab on Temurin 25 in Docker with --memory=512m: (1) a deliberately leaking map, captured with -XX:+HeapDumpOnOutOfMemoryError and 'jcmd GC.class_histogram', with the top class asserted; (2) a deadlock between two locks, found with 'jcmd Thread.print', with the deadlock report asserted; (3) NMT (Native Memory Tracking) summary output, comparing heap with direct buffers. Record the exact commands and outputs. Sources opened in the 2026-12-02 topic survey: https://docs.oracle.com/en/java/javase/25/troubleshoot/general-java-troubleshooting.html, https://docs.oracle.com/en/java/javase/25/
- from: 2026-12-02

### T-117 Java KB: deserialization safety with ObjectInputFilter and jdk.serialFilter
- status: open
- priority: normal
- next: Write knowledge/java/deserialization-filters.md (deep-dive). Gap: Deserializing untrusted data is a classic Java remote-code-execution class, and the KB has no security doc for Java. Reviewers need the allow-list pattern, resource limits (maxdepth, maxrefs, maxbytes, maxarray) and filter factories, each with a run showing a rejected stream. Next: Read the JDK 25 Core Libraries 'Serialization Filtering' chapter and its subpages: pattern syntax, jdk.serialFilter and filter factories. Also read the Java Serialization specification and the Secure Coding Guidelines section on serialization. Lab on Temurin 25: serialize an allowed record and a disallowed class. Read both with -Djdk.serialFilter='com.example.*;!*' and with a per-stream ObjectInputFilter, then assert InvalidClassException with 'REJECTED' status. Assert the maxarray and maxdepth limits too, using crafted streams. Sources opened in the 2026-12-02 topic survey: https://docs.oracle.com/en/java/javase/25/core/serialization-filtering1.html, https://docs.oracle.com/en/java/javase/25/
- from: 2026-12-02

### T-118 Java KB: TLS, keystores and crypto defaults for service clients
- status: open
- priority: normal
- next: Write knowledge/java/tls-and-crypto-defaults.md (how-to). Gap: Services call HTTPS and databases over TLS (Transport Layer Security). Failures such as handshake errors, untrusted certificates, disabled algorithms and keystore types are frequent and need careful debugging. T-65 covers HttpClient timeouts only, not TLS trust or crypto configuration. Next: Read the JDK 25 Security Guide chapters on JSSE (Java Secure Socket Extension), keystores and keytool, plus the Migration Guide 'Security Updates' page (PKCS12 default keystore, unlimited-strength crypto policy) and Java Security Standard Algorithm Names. Lab on Temurin 25 in Docker: create a self-signed CA with keytool, run a local TLS server, and connect with java.net.http.HttpClient under three conditions: the default truststore (expect a PKIX failure), a custom truststore (success), and TLSv1.1 forced (expect a disabled-protocol failure). Capture the -Djavax.net.debug=ssl:handshake excerpts. Sources opened in the 2026-12-02 topic survey: https://docs.oracle.com/en/java/javase/25/, https://docs.oracle.com/en/java/javase/25/migrate/getting-started.html
- from: 2026-12-02

### T-119 Java KB: startup time and footprint in containers (CDS and AOT cache)
- status: open
- priority: low
- next: Write knowledge/java/startup-and-footprint.md (deep-dive). Gap: Container autoscaling and short-lived jobs pay JVM startup and warm-up on every launch. JDK 24 and 25 add an AOT cache (ahead-of-time cache) on top of CDS (Class Data Sharing), and JDK 25 adds compact object headers, which lowers heap footprint. Both are measurable with a lab, and neither is covered by measuring-java-work or T-65. Next: Read the JDK 25 Java Virtual Machine Guide sections on Class Data Sharing, the java launcher man page (-XX:AOTCacheOutput, -XX:AOTMode, -XX:+UseCompactObjectHeaders), and JEPs 483, 514, 515 and 519. Lab on Temurin 25 in Docker: time startup of the service-lab jar, from launch to first request, over 10 runs each with no cache, default CDS and an AOT cache. Compare heap after a fixed allocation with and without compact object headers, using 'jcmd GC.heap_info'. Report medians and spread. Sources opened in the 2026-12-02 topic survey: https://docs.oracle.com/en/java/javase/25/
- from: 2026-12-02

### T-120 Rust KB: fuzzing and sanitizers (cargo-fuzz, ASan, TSan) doc
- status: open
- priority: high
- next: Write knowledge/rust/best-practices/fuzzing-and-sanitizers.md (how-to). Gap: Parsers and unsafe or FFI code need bug-finding beyond unit tests, proptest and Miri, and the group mentions neither cargo-fuzz nor -Zsanitizer even once. Security and correctness work needs to know which sanitizer runs on which target, that the flag works only on nightly, and when Miri is the better tool. Next: Read the Unstable Book sanitizer page and the rust-fuzz book (cargo-fuzz, libFuzzer). Lab: in rustlab-bp:1 (Rust 1.100.0 plus nightly, aarch64-unknown-linux-gnu), run cargo +nightly fuzz on a small parser with a planted out-of-bounds bug and record the time to the first crash and the reproducer. Run the same unsafe bug under RUSTFLAGS=-Zsanitizer=address with -Zbuild-std, and a data race under -Zsanitizer=thread. Compare each result with Miri on the same code. Sources opened in the 2026-12-02 topic survey: https://doc.rust-lang.org/beta/unstable-book/compiler-flags/sanitizer.html
- from: 2026-12-02

### T-121 Rust KB: async network service with tokio::net, axum and sqlx doc
- status: open
- priority: high
- next: Write knowledge/rust/async/building-an-async-http-service.md (how-to). Gap: The async docs teach futures, Pin and Tokio cancellation, and the only server example is the Book's single-threaded std server. No doc covers the stack people ship: a TCP or HTTP server on tokio::net or axum, a database pool, timeouts, and graceful shutdown under load. The Async Book's async I/O chapters are still TODO, so this gap is not covered upstream either. Next: Read the Tokio tutorial (I/O and framing), the axum docs (Router, State, graceful shutdown) and the sqlx docs (pools, compile-time checked queries). Lab: rustlab:1 (Rust 1.100.0) with tokio 1.54.x, axum 0.8.x and sqlx 0.8.x against a postgres:17 container. Measure the effect of the pool size and acquire_timeout under 200 concurrent requests (oha or wrk), check that in-flight requests finish when SIGTERM arrives, and show the compile error from sqlx::query! when a column name is wrong. Sources opened in the 2026-12-02 topic survey: https://rust-lang.github.io/async-book/
- from: 2026-12-02

### T-122 Rust KB: Cargo configuration, build cache and cross-compilation doc
- status: open
- priority: normal
- next: Write knowledge/rust/project-structure/cargo-config-and-cross-compilation.md (reference). Gap: The existing Cargo doc covers manifests, workspaces, features, profiles and build.rs. The Cargo Reference sections on Configuration (.cargo/config.toml precedence), Environment Variables, the Build Cache, Source Replacement and vendoring, Registries, and target-specific builds have no doc. CI, offline builds and cross-compiling releases depend on these sections. Next: Read these Cargo Book reference pages: Configuration, Environment Variables, Build Cache, Source Replacement, Registries, and Reporting build timings. Lab: rustlab:1 (Rust 1.100.0). Set one key at three levels (workspace config, CARGO_HOME config, environment variable) and record which value wins. Run cargo vendor and then build with --offline. Cross-compile to x86_64-unknown-linux-musl and aarch64-unknown-linux-musl through rustup target add plus a [target.*] linker in config, and check the output with file. Record cargo build --timings for the same crate. Sources opened in the 2026-12-02 topic survey: https://doc.rust-lang.org/cargo/, https://doc.rust-lang.org/cargo/reference/index.html
- from: 2026-12-02

### T-123 Rust KB: const evaluation, const fn and const generics doc
- status: open
- priority: normal
- next: Write knowledge/rust/traits-and-generics/const-evaluation-and-const-generics.md (concept). Gap: The Reference chapter on constant evaluation has no doc: const fn has 0 mentions, and const generics are only touched in passing. Practitioners need to know what may run at compile time, what a const context forces, that const evaluation uses the target's properties rather than the host's, and how inline const blocks and const generic parameters are used to build lookup tables and fixed-size APIs. Next: Read the Reference pages on Constant evaluation, Constant items and static items, and Generic parameters (const generics), plus the std docs for the const-stable functions they use. Lab: rustlab:1 (Rust 1.100.0, edition 2024). Show the compile error from calling a non-const fn inside const fn. Show that arithmetic overflow in a const context is a compile error while the same code at runtime only panics. Show usize::MAX evaluated for wasm32-unknown-unknown against the aarch64 host. Build a table at compile time with a const block and compare the code size with cargo asm or objdump. Sources opened in the 2026-12-02 topic survey: https://doc.rust-lang.org/reference/const_eval.html, https://doc.rust-lang.org/reference/
- from: 2026-12-02

### T-124 Rust KB: async fn in traits, dyn compatibility and async closures doc
- status: open
- priority: low
- next: Write knowledge/rust/async/async-traits-and-async-closures.md (concept). Gap: The Async Book itself says that some uses of async in traits are not yet well supported, and the group has no doc on async fn or return-position impl Trait in traits, the Send-bound problem, using an async trait as dyn (Box<dyn Future> or the async-trait crate), or async closures. People who design library APIs over async code meet these problems often. Next: Read the Async Book (the Development of Async Rust section and its async traits chapter), the Reference on associated functions and impl Trait in traits, and the Rust 1.75 and 1.85 release announcements (async fn in traits, async closures). Lab: rustlab:1 (Rust 1.100.0) with tokio 1.54.x. Write a trait with async fn and record the error when it is spawned on a multi-thread runtime without a Send bound. Fix it with return-type notation or an explicit -> impl Future + Send. Record the dyn-compatibility error for dyn Trait, then the workaround through the async-trait crate. Show where an AsyncFn closure compiles and an Fn() -> impl Future closure does not. Sources opened in the 2026-12-02 topic survey: https://rust-lang.github.io/async-book/
- from: 2026-12-02

### T-125 Node.js KB: node:test runner, mocking, snapshots and coverage reference
- status: open
- priority: high
- next: Write knowledge/js-runtime/node-test-runner.md (reference). Gap: The KB has no testing doc for plain Node: writing-and-testing-code.md mentions BDD only in a single line, and T-75 covers Jest and Vitest inside NestJS only. Practitioners need to know which node:test features are stable and which are still experimental or in early development (coverage, tags, randomization, global setup), and how mock.timers/Date, mock.module, snapshot files and process isolation actually behave. Next: Read nodejs.org/api/test.html in full (the page has more than 250k characters, so read it in offsets to reach mock.module and reporters) and nodejs.org/api/cli.html for the --test-* flags. Lab in a node:24.22.1 container and a node:26.14.0 container: (1) check that mock.timers.tick also advances Date.now; (2) check that mock.module needs --experimental-test-module-mocks on 24 and see what it needs on 26; (3) compare a shared global between --test-isolation=process and none; (4) confirm that coverage thresholds give exit code 1 and that lcov output is written; (5) confirm that --test-forbid-only fails on 26.14 and does not exist on 24. Sources opened in the 2026-12-02 topic survey: https://nodejs.org/api/test.html, https://nodejs.org/api/
- from: 2026-12-02

### T-126 Node.js KB: permission model (--permission, audit mode) and its escape hatches
- status: open
- priority: high
- next: Write knowledge/js-runtime/node-permission-model.md (concept). Gap: This is a stable security feature with no doc and no tracker item. The official docs call it a seat belt, not a sandbox. The documented gaps (symlinks followed outside granted paths, inherited file descriptors, workers inheriting flags, --env-file not checked, process._debugProcess not gated) are exactly what someone adopting it needs to verify before trusting it. Next: Read nodejs.org/api/permissions.html plus the config-file section of nodejs.org/api/cli.html. Lab on Node 24.22.1 and 26.14.0 (Linux container; Windows later through T-53): (1) check that a denied fs read gives ERR_ACCESS_DENIED; (2) confirm that --permission-audit with a diagnostics_channel subscriber logs and continues; (3) read a file outside the grant through a symlink inside a granted directory; (4) confirm that a Worker inherits the restriction unless execArgv is set; (5) confirm that process.permission.drop does not close an fd that is already open; (6) check whether npx works with --node-options=--permission. Sources opened in the 2026-12-02 topic survey: https://nodejs.org/api/permissions.html, https://nodejs.org/api/diagnostics_channel.html
- from: 2026-12-02

### T-127 Node.js KB: require(esm) and CommonJS/ESM interop in Node 22-26
- status: open
- priority: high
- next: Write knowledge/js-runtime/require-esm-and-cjs-interop.md (concept). Gap: modules/es-modules.md is browser-focused and never mentions require(). require(esm) became unflagged in 20.19/22.12 and stable in 25.4. It changes how libraries ship dual packages (ERR_REQUIRE_ASYNC_MODULE when top-level await is in the import graph, the namespace object shape, the __esModule flag, and the 'module.exports' string export). This is a correctness topic for every Node service and library. Next: Read nodejs.org/api/modules.html (the require(esm) section), nodejs.org/api/esm.html (interop with CommonJS) and nodejs.org/api/packages.html (dual package hazard and conditional exports). Lab on Node 20.19, 22.x, 24.22.1 and 26.14.0 containers: (1) require an .mjs file with a default and named exports and compare the namespace object; (2) add top-level await deep in the import graph and confirm ERR_REQUIRE_ASYNC_MODULE, plus the --experimental-print-required-tla output; (3) compare `export { X as 'module.exports' }` with and without static properties; (4) show the dual-package hazard: one module instance via import and another via require; (5) compare process.features.require_module and --no-require-module. Sources opened in the 2026-12-02 topic survey: https://nodejs.org/api/modules.html, https://nodejs.org/api/
- from: 2026-12-02

### T-128 Node.js KB: diagnostics_channel, TracingChannel and diagnostic reports for production debugging
- status: open
- priority: normal
- next: Write knowledge/js-runtime/node-diagnostics-channel-and-reports.md (how-to). Gap: AsyncLocalStorage is covered in nodejs-event-loop-and-threads.md, and --cpu-prof is mentioned there. But nothing covers the stable diagnostics_channel/TracingChannel API (stable in 26.8) that APM tools and OpenTelemetry instrumentations build on. Nothing covers which built-in channels (HTTP, net, child_process, worker) are still experimental, or process.report diagnostic reports for crashes and OOMs. T-74 covers observability only at the NestJS level. Next: Read nodejs.org/api/diagnostics_channel.html (including the offset past 100000 for undici/fetch and SQLite channels), nodejs.org/api/report.html and nodejs.org/api/async_context.html. Lab on Node 24.22.1 and 26.14.0: (1) subscribe to the http.client and http.server built-in channels and log one request lifecycle; (2) use tracingChannel.tracePromise around your own function and check the order of start/end/asyncStart/asyncEnd; (3) confirm that events published with no subscriber at trace start are dropped; (4) write a diagnostic report on an uncaught exception (--report-on-fatalerror, --report-uncaught-exception) and on an OOM inside a memory-limited container, and record which fields show the heap limit and libuv handles. Sources opened in the 2026-12-02 topic survey: https://nodejs.org/api/diagnostics_channel.html, https://nodejs.org/api/
- from: 2026-12-02

### T-129 PostgreSQL KB: client authentication and TLS doc (pg_hba.conf, SCRAM, certificates, OAuth)
- status: open
- priority: high
- next: Write knowledge/postgresql/client-authentication-and-tls.md (how-to). Gap: No doc covers how a connection is authenticated. pg_hba.conf, SCRAM versus md5, sslmode and certificate auth, and the OAuth method added in 18 each get 0 mentions, and operations-and-migrations covers only roles and row-level security. Application and ops engineers misconfigure these as a matter of routine: trust lines, md5 hashes left in place, sslmode=prefer allowing downgrade. Next: Read chapter 20 sections 20.1 (pg_hba.conf), 20.5 (password and SCRAM), 20.11 (certificate) and 20.14 (OAuth), plus libpq's SSL support page. Lab on the pinned postgres:19.0 image in Docker: (1) a first-match pg_hba ordering trap; (2) password_encryption md5 versus scram-sha-256, then log in after switching; (3) sslmode=prefer/require/verify-full against a self-signed certificate, recording which modes connect; (4) clientcert=verify-full; (5) pg_hba_file_rules after reload. Sources opened in the 2026-12-02 topic survey: https://www.postgresql.org/docs/current/client-authentication.html, https://www.postgresql.org/docs/current/index.html
- from: 2026-12-02

### T-130 PostgreSQL KB: collations, ICU and the builtin provider, version drift and index corruption
- status: open
- priority: high
- next: Write knowledge/postgresql/collations-and-text-ordering.md (concept). Gap: A glibc or ICU upgrade can change sort order without warning. B-tree indexes on text then return wrong results until a REINDEX, and ALTER COLLATION REFRESH VERSION alone only hides the warning. None of this is covered (2 mentions of collation, 3 of ICU), and neither are case-insensitive nondeterministic collations or the builtin provider added in 17. Next: Read the Collation Support page (23.2) and the ALTER COLLATION and CREATE COLLATION reference pages. Lab on postgres:17 and postgres:19.0 in Docker: compare ORDER BY under C, pg_c_utf8, en-US-x-icu and a libc locale; create a nondeterministic level-2 collation and test equality, LIKE (and its support), UNIQUE constraints and the absence of deduplication; query pg_collation for collversion against pg_collation_actual_version. Simulating drift needs two images with different glibc versions (for example Debian bookworm versus trixie based images); mark it unverified if that cannot be run. Sources opened in the 2026-12-02 topic survey: https://www.postgresql.org/docs/current/collation.html
- from: 2026-12-02

### T-131 PostgreSQL KB: JSONB querying and indexing (containment, jsonpath, jsonb_ops vs jsonb_path_ops)
- status: open
- priority: normal
- next: Write knowledge/postgresql/jsonb-querying-and-indexing.md (deep-dive). Gap: data-model-and-sql only introduces JSONB. Which GIN operator class serves which operator (? needs jsonb_ops; jsonb_path_ops is smaller but cannot answer key existence and indexes nothing for empty structures), when an expression index on a subtree wins, and how jsonpath @? and @@ use an index are all missing (jsonb_path: 0 mentions). Teams storing JSON documents need this to pick indexes. Next: Read sections 8.14.3 to 8.14.7 of the JSON Types page, plus 9.16 JSON Functions and the GIN built-in operator classes. Lab on postgres:19.0: load about 1 million synthetic documents; for each query shape (@>, ?, @? with a filter, @@, ->> with equality) run EXPLAIN (ANALYZE, BUFFERS) with no index, with GIN jsonb_ops, with GIN jsonb_path_ops and with a B-tree expression index, and record index sizes from pg_relation_size; also run the subscripting UPDATE edge cases (null padding, error on a scalar intermediate). Sources opened in the 2026-12-02 topic survey: https://www.postgresql.org/docs/current/datatype-json.html
- from: 2026-12-02

### T-132 PostgreSQL KB: pipelining and the extended query protocol (round trips, implicit transactions, error semantics)
- status: open
- priority: normal
- next: Write knowledge/postgresql/pipelining-and-round-trips.md (concept). Gap: Latency-bound applications pay one network round trip per statement. Pipeline mode (libpq 14+; also exposed by drivers such as pgx, psycopg 3 and node-postgres forks) removes those round trips, but its error semantics are subtle: a failure aborts everything up to the next sync point, and a COMMIT that was sent but whose result never arrived is not confirmed. This is not covered (pipeline: 0 mentions). Next: Read libpq 32.5 Pipeline Mode and protocol chapter 54 (extended query and Sync). Lab: psycopg 3.2 on Python with postgres:19.0, adding about 50 ms of latency with tc netem in a sidecar container; time 100 INSERTs with and without the pipeline; trigger an error mid-pipeline and record which statements committed for (a) implicit transactions per sync point, (b) one explicit BEGIN/COMMIT and (c) two explicit transactions. Sources opened in the 2026-12-02 topic survey: https://www.postgresql.org/docs/current/libpq-pipeline-mode.html
- from: 2026-12-02

### T-133 PostgreSQL KB: testing database code (pgTAP, Testcontainers, transactional rollback fixtures)
- status: open
- priority: low
- next: Write knowledge/postgresql/testing-database-code.md (how-to). Gap: Nothing tells practitioners how to test SQL, migrations, constraints, row-level security policies or triggers against a real PostgreSQL (pgTAP: 0, Testcontainers: 0). The existing lab docs measure engine behavior; they do not show how to write application tests. This also gives the other docs a pattern for verifying their claims. Next: Read pgtap.org documentation, the Testcontainers PostgreSQL module docs and regression tests chapter 31 (index entry only; not yet opened). Lab on postgres:19.0: install pgTAP from the PGXN extension, write tests for a CHECK constraint, a row-level security policy and a trigger, and run them with pg_prove; then do the same test from Testcontainers (Java 21 or Node 22), compare per-test rollback fixtures with template-database cloning (CREATE DATABASE ... TEMPLATE) and record timings. Sources opened in the 2026-12-02 topic survey: https://www.postgresql.org/docs/current/index.html
- from: 2026-12-02

### T-134 gRPC KB: deadlines, cancellation, retries and status codes doc
- status: open
- priority: high
- next: Write knowledge/grpc/reliability/deadlines-cancellation-retries.md (concept). Gap: gRPC sets no deadline by default, and the server application must stop its own work when a call is cancelled. Deadline propagation, retry and hedging policies in service config, and the choice between status codes such as DEADLINE_EXCEEDED, CANCELLED and UNAVAILABLE decide whether a microservice chain fails fast or piles up. Apart from keepalive, the gRPC folder has no doc and no tracker item on this. Next: Read grpc.io guides Deadlines, Cancellation, Retry, Request Hedging, Service Config, Status Codes and Wait-for-Ready. Lab: a three-hop chain in Docker, written in grpc-go (current 1.7x) and Python grpcio. Set a 2 s client deadline, add a slow downstream hop, and show the remaining-time propagation in the grpc-timeout header, that the server sees CANCELLED, and a retryPolicy on UNAVAILABLE with tc netem injecting packet loss. Record the versions and the date. Sources opened in the 2026-12-02 topic survey: https://grpc.io/docs/guides/, https://grpc.io/docs/guides/deadlines/
- from: 2026-12-02

### T-135 gRPC KB: load balancing and name resolution on Kubernetes
- status: open
- priority: high
- next: Write knowledge/grpc/operations/load-balancing-on-kubernetes.md (how-to). Gap: services-and-kube-proxy.md shows that a long-lived HTTP/2 connection sticks to one pod, but no doc gives the fix: a headless Service with the dns resolver and the round_robin policy, server MAX_CONNECTION_AGE, Gateway GRPCRoute or a proxy, and health checking. This is a common production problem. Next: Read the grpc.io guides Custom Name Resolution, Custom Load Balancing Policies, Health Checking and Keepalive (the MAX_CONNECTION_AGE part), plus the Kubernetes Service and DNS pages. Lab: in k3s v1.33.5 (kubernetes/lab-setup.md), deploy 3 replicas of a grpc-go echo server. Count requests per pod for a ClusterIP Service with pick_first, then for a headless Service with dns:/// and round_robin, then with MAX_CONNECTION_AGE=30s after scaling from 3 to 5 pods. Sources opened in the 2026-12-02 topic survey: https://grpc.io/docs/guides/, https://kubernetes.io/docs/concepts/
- from: 2026-12-02

### T-136 Kubernetes KB: custom resources, operators and admission webhooks doc
- status: open
- priority: normal
- next: Write knowledge/kubernetes/architecture/custom-resources-operators-and-webhooks.md (concept). Gap: The learning path lists this under 'not yet covered' and no tracker item plans it. Practitioners install operators and webhooks every day (cert-manager, the Prometheus operator), and a broken webhook can block every API write in the cluster. Next: Read the kubernetes.io pages Operator pattern, Custom Resources, Extend the API with CustomResourceDefinitions, Dynamic Admission Control and Admission Webhook Good Practices. Lab: in k3s v1.33.5, apply a CRD with OpenAPI validation and a status subresource and show that an invalid object is rejected. Run a small Kopf or kubebuilder controller that reconciles it, and register a ValidatingAdmissionPolicy (CEL) and a webhook with failurePolicy Fail, then stop the webhook pod to show that writes are blocked. Sources opened in the 2026-12-02 topic survey: https://kubernetes.io/docs/concepts/extend-kubernetes/operator/, https://kubernetes.io/docs/concepts/
- from: 2026-12-02

### T-137 Kubernetes KB: ConfigMaps, ResourceQuota, LimitRange and PID limits doc
- status: open
- priority: normal
- next: Write knowledge/kubernetes/configuration/configmaps-quotas-and-limitranges.md (reference). Gap: This is listed as a gap in the learning path, with no doc and no tracker item. The Configuration and Policies sections cover how a ConfigMap update reaches a pod (a mounted volume refreshes, an env var does not), how LimitRange defaults change QoS classes, how a quota rejects pods, and how PID limits stop fork bombs. Next: Read the kubernetes.io Configuration section (ConfigMaps) and the Policies section (Limit Ranges, Resource Quotas, Process ID Limits And Reservations). Lab: in k3s v1.33.5, update a ConfigMap and time the refresh of the mounted file against the env var. Show a LimitRange default being injected and changing the pod's QoS class, a ResourceQuota rejecting a pod, and a podPidsLimit on the kubelet stopping a fork bomb (read pids.max in the pod's cgroup). Sources opened in the 2026-12-02 topic survey: https://kubernetes.io/docs/concepts/
- from: 2026-12-02

### T-138 Linux KB: threads, futexes and NPTL doc
- status: open
- priority: low
- next: Write knowledge/linux/processes/threads-and-futexes.md (concept). Gap: The Linux learning path lists this as a gap, with no tracker item. Lock contention shows up as futex calls in strace and perf, and runtime docs elsewhere in the KB (Go, .NET, Python free-threading) need a kernel-level explanation of the uncontended fast path in user space against the kernel slow path. Next: Read man7 futex(7), futex(2), pthreads(7), clone(2) and set_robust_list(2). Lab: in the Linux lab VM (kernel 6.17.8, linux/lab-setup.md), compile a C program with a pthread mutex. Run strace -f -c with 1 thread and with 8 contended threads to show no futex calls without contention and FUTEX_WAIT/FUTEX_WAKE under contention, then list the threads with /proc/<pid>/task and perf trace. Sources opened in the 2026-12-02 topic survey: https://man7.org/linux/man-pages/man7/futex.7.html
- from: 2026-12-02

### T-139 Deno KB: loader hooks with module.registerHooks doc
- status: open
- priority: high
- next: Write knowledge/deno/advanced/loader-hooks.md (how-to). Gap: The docs now have a Loader hooks page: synchronous resolve and load hooks through node:module registerHooks, preloaded with --import or --preload. The KB has no mention of registerHooks. Practitioners need it for module aliasing, virtual modules, custom file formats and test mocks, and they need to know its traps: no async module.register, LIFO chaining, and jsr:, npm: or https: specifiers in generated source not being resolved. Next: Read docs.deno.com/runtime/reference/loader_hooks/ and the Node.js module.registerHooks docs. In denoland/deno:alpine-2.9.8, run: (1) a resolve hook that aliases a bare name; (2) a load hook that serves a virtual module and a .txt-as-JSON module; (3) the same hooks under deno test --import; (4) a hook that emits an npm: import missing from deno.json, recording the 'Could not find constraint' error and the imports-map fix; (5) the two-loader LIFO order; (6) that module.register throws. Find the version that introduced the hooks in the release notes. Sources opened in the 2026-12-02 topic survey: https://docs.deno.com/runtime/reference/loader_hooks/, https://docs.deno.com/runtime/
- from: 2026-12-02

### T-140 Bun KB: S3 and Redis clients against real servers doc
- status: open
- priority: high
- next: Write knowledge/bun/system-apis/s3-and-redis-clients.md (how-to). Gap: S3 and Redis appear only as one row each in builtin-utilities-reference.md, and those rows were tested without a server. Still unverified: lazy S3File reads and writes, list pagination, multipart and streaming writers, presigned-URL redirects from Response, s3:// in fetch, S3_* versus AWS_* credential precedence, and Redis commands, pub/sub and reconnect behaviour against a live Valkey. Teams use these clients for production storage and caching. Next: Read bun.com/docs/runtime/s3 and bun.com/docs/runtime/redis. In oven/bun:1.4.5, with V's OK to pull minio/minio and valkey/valkey containers on a docker network, run: write and read an S3File; list with prefix and pagination; a multipart writer with a small partSize on a 50 MB stream; a presigned PUT used from curl; returning an S3File from Bun.serve (expect a 302 to the presigned URL); S3_* overriding AWS_*; the missing-region trap with a custom endpoint. For Redis: get, set and expire, hash commands, pub/sub, a server restart mid-session showing reconnect timing, and the maxRetries and connectionTimeout effects. Measure against node with @aws-sdk/client-s3 and ioredis only if useful. Sources opened in the 2026-12-02 topic survey: https://bun.com/docs/runtime/s3, https://bun.com/docs
- from: 2026-12-02

### T-141 Deno KB: npm trust policy and publishing-trust levels doc
- status: open
- priority: normal
- next: Write knowledge/deno/modules/supply-chain-trust-policy.md (how-to). Gap: The Supply chain guide adds trust-policy=no-downgrade in .npmrc and per-entry trust levels recorded in deno.lock: staged publishing ranks above trusted publishing (OIDC), which ranks above provenance. It also covers min-release-age in .npmrc and deno ci (2.8+). The KB covers frozen lockfiles, vendoring, provenance and the minimum package age, but has no mention of the trust policy or the trust-level ordering, which security reviewers need to stop a compromised-maintainer downgrade. Next: Read docs.deno.com/runtime/packages/supply_chain/ plus the CLI reference pages for deno ci and deno audit. In denoland/deno:alpine-2.9.8 with network access: install an npm package published with provenance and inspect the trust field in deno.lock. Set trust-policy=no-downgrade and pin a lower-trust older version, recording the error. Compare min-release-age in .npmrc with --minimum-dependency-age. Run deno ci on a lockfile with a missing entry and record the exit code and message. Sources opened in the 2026-12-02 topic survey: https://docs.deno.com/runtime/packages/supply_chain/, https://docs.deno.com/runtime/
- from: 2026-12-02

### T-142 Deno KB: Docker images and continuous integration doc
- status: open
- priority: normal
- next: Write knowledge/deno/advanced/docker-and-ci.md (how-to). Gap: The official Advanced section has Docker and Continuous integration pages, but the KB mentions Docker only as the lab container. Nothing tells a practitioner how to build a production image (deno cache or install layer, the non-root deno user, distroless versus alpine, compiled-binary images) or set up a CI pipeline (setup-deno, DENO_DIR caching, deno ci, fmt, lint, test and coverage gates). Next: Read docs.deno.com/runtime/reference/docker/ and docs.deno.com/runtime/reference/continuous_integration/, plus the denoland/deno_docker README. Locally with Docker, using Deno 2.9.8: build the same Deno.serve app as (a) a denoland/deno:alpine-2.9.8 image with a dependency-cache layer and USER deno, (b) a distroless image, and (c) a deno compile binary on a scratch or distroless base. Record image sizes, cold-start time and layer cache hits after a source-only change. Run the documented CI steps locally in the container (deno ci, fmt --check, lint, test --coverage). A real GitHub Actions run needs V's OK to push, as in T-29. Sources opened in the 2026-12-02 topic survey: https://docs.deno.com/runtime/
- from: 2026-12-02

### T-143 Go KB: cryptography and TLS with the standard library
- status: open
- priority: high
- next: Write knowledge/go/standard-library/cryptography-and-tls.md (how-to). Gap: Security-critical code has no doc at all: nothing explains which crypto package to use for a job (crypto/rand vs math/rand, AES-GCM AEAD and nonce reuse, HMAC with hmac.Equal / crypto/subtle constant-time compare, ed25519/ecdsa signing, the ML-KEM hybrid key exchange) or how to configure a crypto/tls server and client (MinVersion, certificates, InsecureSkipVerify risks). Backend developers need it to avoid the classic crypto mistakes. Next: Read pkg.go.dev/crypto, crypto/tls, crypto/cipher, crypto/hmac, crypto/subtle and crypto/mlkem, plus the Go 1.24-1.27 release notes for crypto changes. Lab in golang:1.27.4 with no network: (1) show that a reused GCM nonce lets XOR of the ciphertexts reveal XOR of the plaintexts; (2) compare hmac.Equal with bytes.Equal for correctness; (3) run a crypto/tls server and client over net.Pipe or loopback with a self-signed certificate, log ConnectionState (version, cipher suite, CurveID including X25519MLKEM768), and confirm that MinVersion: tls.VersionTLS13 rejects a TLS 1.2-only client. Sources opened in the 2026-12-02 topic survey: https://go.dev/doc/, https://go.dev/doc/security/best-practices, https://go.dev/doc/security/fips140
- from: 2026-12-02

### T-144 Go KB: FIPS 140-3 mode (GOFIPS140 and GODEBUG fips140)
- status: open
- priority: normal
- next: Write knowledge/go/standard-library/fips-140-3-mode.md (reference). Gap: Teams that sell to regulated customers need to know how Go 1.24+ native FIPS mode works: the GOFIPS140 build values (off, latest, v1.0.0, v1.26.0, inprocess/certified), GODEBUG fips140=on/only, the self-tests at init, pairwise tests up to 2x slower on key generation, the DRBG in crypto/rand, the 32 MiB CPU-jitter entropy buffer in v1.26.0, the unsupported platforms and the BoringCrypto incompatibility. No doc covers any of it. Next: Read go.dev/doc/security/fips140 and pkg.go.dev/crypto/fips140. Lab: golang:1.27.4 for v1.0.0, plus 1.27.5 or later, because the page says module v1.26.0 needs Go 1.27.5+. Build with GOFIPS140=v1.0.0 and print fips140.Enabled() and fips140.Version(). Run with GODEBUG=fips140=only and record which calls fail or panic (md5, ed25519 variants, a non-approved TLS cipher suite). Benchmark ecdsa.GenerateKey with fips140 off vs on (-count 10, on a quiet machine per T-80). Check a TLS handshake: in FIPS mode it must not negotiate non-approved suites. Sources opened in the 2026-12-02 topic survey: https://go.dev/doc/security/fips140
- from: 2026-12-02

### T-145 Go KB: CSRF protection with http.CrossOriginProtection
- status: open
- priority: normal
- next: Write knowledge/go/standard-library/csrf-and-cross-origin-protection.md (how-to). Gap: net-http.md covers timeouts and MaxBytesReader but has no CSRF guidance. Go 1.25 added http.CrossOriginProtection, which works from Sec-Fetch-Site and Origin with no tokens. Its rules are subtle (GET/HEAD/OPTIONS always allowed; requests with neither header allowed; AddTrustedOrigin; AddInsecureBypassPattern uses ServeMux precedence and matches only direct requests). Web-service authors need them spelled out. Next: Read pkg.go.dev/net/http#CrossOriginProtection, the Go 1.25 release notes and the net/http source (csrf.go). Lab in golang:1.27.4 with httptest: send POST requests with Sec-Fetch-Site same-origin, same-site, cross-site and none; with only an Origin that matches or does not match Host; and with neither header. Check that GET is allowed, that AddTrustedOrigin lets a listed origin through, that a bypass pattern does not cover a path ServeMux would redirect, and that SetDenyHandler is called. Record the status code for each case. Sources opened in the 2026-12-02 topic survey: https://pkg.go.dev/net/http#CrossOriginProtection
- from: 2026-12-02

### T-146 Go KB: writing custom static analyzers with go/analysis
- status: open
- priority: normal
- next: Write knowledge/go/tooling/custom-analyzers-with-go-analysis.md (how-to). Gap: The tooling subtopic only mentions go vet -vettool in one row. Teams that want to enforce house rules mechanically (banned calls, a required context argument) need the Analyzer/Pass/Facts model, singlechecker/multichecker, analysistest // want comments, and how vet runs an analyzer once per package with caching. This does not overlap T-82, which only checks staticcheck SA1019. Next: Read pkg.go.dev/golang.org/x/tools/go/analysis plus its singlechecker, unitchecker and analysistest subpackages, and pkg.go.dev/cmd/vet. Lab in golang:1.27.4, with the module proxy allowed to fetch a pinned golang.org/x/tools (v0.53.0 per the fetched page): write an analyzer that flags time.Sleep in non-test code, test it with analysistest, run it standalone and through go vet -vettool=$(which mychecker) ./..., and confirm that a second go vet run is served from the build cache (timings, or the -x output). Sources opened in the 2026-12-02 topic survey: https://pkg.go.dev/golang.org/x/tools/go/analysis, https://go.dev/doc/security/best-practices
- from: 2026-12-02

### T-147 Go KB: coverage for integration tests (build -cover, GOCOVERDIR, covdata)
- status: open
- priority: low
- next: Write knowledge/go/tooling/integration-test-coverage.md (how-to). Gap: Today one row in go-command-and-build-reference.md mentions GOCOVERDIR. Teams that test the real binary (CLI or e2e tests) need the three-step flow: go build -cover with -coverpkg, run with GOCOVERDIR, then go tool covdata percent/textfmt/merge. They also need the trap that data is lost on unrecovered panics and fatal signals. Next: Read go.dev/doc/build-cover and go help testflag/buildflag. Lab in golang:1.27.4: build a two-package CLI with -cover and -coverpkg, run it 3 times with different flags into one GOCOVERDIR, check that one covmeta and 3 covcounters files exist, then run covdata percent, textfmt into go tool cover -func, and merge two directories. Show that a run ending in panic writes no counters, that os.Exit(1) does write them, and that GOCOVERDIR unset prints a warning. Sources opened in the 2026-12-02 topic survey: https://go.dev/doc/build-cover
- from: 2026-12-02
