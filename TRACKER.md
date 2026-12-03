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

### T-105 Event-loop blocking: re-run the Firefox download cases on a quiet machine
- status: open
- next: From research/javascript/event-loop-blocking, run the Firefox lines of download-browser/pass.sh (tools/resume-list.sh output filtered to firefox, or the 41 firefox-* lines) at night with the screen unlocked and LOAD_WAIT=120, into a separate out folder; then add the re-run values beside the first ones (29 of 41 first runs missed the load gate, load up to 15.3) in knowledge/js-runtime/event-loop-blocking/downloads-and-the-main-thread-deep-dive.md and its derived doc
- from: 2026-12-03

### T-106 Event-loop blocking: run the labs where this Mac cannot (Windows, x64, bare-metal Linux, real network)
- status: open
- next: Windows x64 run done 2026-12-03 (research/javascript/event-loop-blocking/windows/RESULTS.md, merged). Left: WebKit on Windows (Playwright needs V's OK), windowed browser modes there, HTTPS/gzip/50 MB/s/1 GiB/trace cases on Windows, and a bare-metal Linux host for the container timer floor
- from: 2026-12-03
- updated: 2026-12-03

### T-108 Event-loop blocking: browser downloads over a delayed, lossy link
- status: open
- next: Attempt 1 on the Mac (2026-12-03) failed safely: dummynet rules in a pf sub-anchor had no effect because the active main ruleset has no dummynet-anchor, and reloading it could flush system rules (research/javascript/event-loop-blocking/download-browser/t108-attempt-1/README.md). Next: a user-level delay proxy (latency only, no admin) on the Mac, and on the Windows x64 PC clumsy (UAC) for latency plus loss; then add both runs beside the loopback values in downloads-and-the-main-thread-deep-dive.md
- from: 2026-12-03
- updated: 2026-12-03

### T-109 validate-knowledge crashes on native Windows (run-code-harness.mjs URL pathname)
- status: open
- next: Reproduce on Windows: node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs fails at frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs:183 (a URL pathname used as a file path, likely /C:/...); fix with fileURLToPath and add a scenario; reported by the Windows session on 2026-12-03
- from: 2026-12-03
