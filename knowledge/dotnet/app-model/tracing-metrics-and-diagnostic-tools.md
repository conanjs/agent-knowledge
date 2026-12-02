---
schema: knowledge-doc/v1
type: concept
topic: dotnet/app-model
status: verified
applies-to: [".NET 10 (runtime 10.0.12), macOS 26.1 arm64", "C# 14", "dotnet-trace, dotnet-stack, dotnet-gcdump and dotnet-dump 10.0.750501", "Windows 11 Pro 10.0.26300 x64: dotnet-trace 10.0.750501 (global tool), PerfView 4.0.2, logman; traced process PowerShell 7.6.9 on .NET 10.0.14"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [dotnet, csharp, observability, activity, activitysource, distributed-tracing, w3c-trace-context, traceparent, baggage, meter, metrics, meterlistener, imeterfactory, dotnet-trace, dotnet-stack, dotnet-gcdump, dotnet-dump, createdump]
ranked-sources: true
---

# Tracing, metrics and diagnostic tools in .NET

## Summary
**TL;DR:** .NET has built-in telemetry. `ActivitySource.StartActivity` creates a span (`Activity`) only when a listener wants it, and returns `null` otherwise ✅[^walkthrough]. A span's W3C (World Wide Web Consortium) ID carries a 16-byte trace-id, shared by the whole request, and an 8-byte span-id of its own ✅[^concepts]. `Activity.Current` flowed across `await`, `Task.Run` and even a new `Thread` in the lab ✅[^lab]. In .NET 10, when an activity is current, `HttpClient` sends the W3C `traceparent` header, and the `baggage` header when the activity carries baggage; with no current activity, nothing listening to `HttpClient`'s own `System.Net.Http` activity source and its `HttpHandlerDiagnosticListener` not enabled, it sent neither ✅[^bc-propagator] ✅[^lab] ✅[^diaghandler]. A `Meter` creates instruments (counters, histograms, gauges). Measurements recorded while no listener is subscribed were dropped ✅[^lab], and a `MeterListener` receives values only for the numeric types it registers callbacks for ✅[^metrics-collection]. Outside the process, `dotnet-stack` prints every thread's managed stack, `dotnet-trace` records a trace, `dotnet-gcdump` counts heap objects and `dotnet-dump` captures a dump to analyze. All four worked on macOS arm64 in the lab, and together they found a deadlock, a busy method and a leak ✅[^lab]. On Windows, `dotnet-trace` also worked from a shell without administrator rights, while every ETW (Event Tracing for Windows) session that `logman` tried to start, user-mode or kernel, failed with `Access is denied.`; PerfView 4.0.2 converted the `dotnet-trace` file without elevation, and its `collect` command relaunches PerfView elevated ✅[^winlab] ✅[^perfview-src].
**Use this when:** you add spans or metrics to a library or service, a trace breaks between services, a span shows `Recorded` differently than expected, a metric never appears, a live process hangs, burns CPU or grows its heap and you need evidence without a debugger, or you choose between `dotnet-trace` and PerfView on Windows.
**Not this doc:** reading runtime counters (`System.Runtime`, `dotnet-counters`) → `dotnet/performance/measuring-and-reducing-allocations.md`; `ILogger`, log levels and providers → `dotnet/app-model/host-configuration-options-and-logging.md`; what the GC numbers mean → `dotnet/runtime/garbage-collection.md`; lock ordering that causes the deadlock below → `dotnet/best-practices/threads-and-synchronization.md`.

## Problem
- A span created in a library is always `null`, so its tags never appear.
- A service sends requests downstream, but the downstream trace starts a new trace-id, or the baggage is lost after an upgrade to .NET 10.
- A counter incremented at start-up shows nothing, because the collector attached later.
- A custom `MeterListener` sees `int` counters but never the `long` ones.
- A production process stops responding and nobody can attach a debugger to it.
- Memory grows for hours, and the question is *which type* is piling up.
- On a Windows developer account without administrator rights, PerfView or `logman` cannot start a trace, while `dotnet-trace` can.

## Mental model
**Analogy:** a trace is a parcel's tracking number. Every depot (service) scans the parcel and adds a line (span) with its own scan number (span-id), but the tracking number (trace-id) never changes. The `traceparent` header is the label that carries both numbers to the next depot. Metrics are the depot's tally counters: they only count while someone is reading them. The diagnostic tools are the inspectors you send to a stuck depot. One photographs every worker's position (`dotnet-stack`), one films for five seconds (`dotnet-trace`), one counts the boxes in the warehouse (`dotnet-gcdump`), and one takes the whole building home to study (`dotnet-dump`).

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```csharp
static readonly ActivitySource Source = new("Lab.Tracing", "1.0");
using var activity = Source.StartActivity("Parent", ActivityKind.Server); // null when nobody listens
activity?.SetTag("order.id", 42);
// activity.Id = 00-5ee4eb69e2102240e5c1180d6f08c966-63d75fe9243fbc09-01
//               version-trace-id (32 hex)-span-id (16 hex)-flags (01 = recorded)
```

## How it works
Five kinds of actor take part:
- **Instrumented code**: `ActivitySource`/`Activity` and `Meter`/instruments. Its job: describe work.
- **Listeners**: `ActivityListener` and `MeterListener`, or OpenTelemetry built on them. Their job: decide what is collected and receive it.
- **The propagator**: `DistributedContextPropagator`. Its job: write and read trace headers.
- **The host**: its job is to supply `IMeterFactory` and logging defaults.
- **The out-of-process tools**: their job is to read a running process or a dump.

1. **No listener, no span.** `StartActivity` checks for interested listeners; with none it returns `null` without allocating, a deliberate optimization, hence the `?.` pattern ✅[^walkthrough]. The lab printed `activity is null=True` before an `ActivityListener` was added, and a span afterwards ✅[^lab]. Create the `ActivitySource` once and keep it in a static field ✅[^walkthrough]; disposing an `Activity` stops it ✅[^walkthrough].
2. **IDs and the current span.** W3C TraceContext has been the default ID format since .NET 5 ✅[^concepts]. Every trace gets a 16-byte trace-id and every span an 8-byte span-id, and each span also records its parent's span-id ✅[^concepts]. The current activity flows along synchronous calls and follows async calls onto other threads ✅[^concepts]. In the lab:
   - `Activity.Current` was still the parent after `await Task.Delay`, inside `Task.Run` and inside a `new Thread`.
   - A child had the parent's `TraceId`, and its `ParentSpanId` was the parent's `SpanId`.
   - Baggage (`AddBaggage`) reached the child; tags (`SetTag`) did not ✅[^lab].
3. **Sampling.** The listener's `Sample` callback returns `None`, `PropagationData`, `AllData` or `AllDataAndRecorded`. `IsAllDataRequested` is a hint that no listener will read tags when it is `false`, so instrumented code can skip computing them ✅[^walkthrough]. `Activity` itself still stored a tag set on a `PropagationData` span in the lab ✅[^lab].
   - **.NET 10 change.** A `PropagationData` span with a recorded parent now gets `Recorded=False` ✅[^bc-sampling]. In the lab that held for an explicit parent context (id ending `-00`) and for a parent parsed from a `traceparent` string. With the implicit in-process parent (`Activity.Current`), the child still showed `Recorded=True` (`-01`) ✅[^lab].
   - **Why.** In the runtime source, only the explicit-context path clears the inherited `Recorded` flag. A span started under `Activity.Current` copies its parent's flags when it starts ✅[^activity-src].
4. **Errors on spans.** `AddException` (.NET 9) adds an event named `exception` with the tags `exception.message`, `exception.stacktrace` and `exception.type` ✅[^addexception]. The lab printed exactly that event, and `SetStatus(ActivityStatusCode.Error, "boom")` set `Status=Error` with the description ✅[^lab]. `ActivityStopped` fired for every span, including the `PropagationData` one ✅[^lab].
5. **Propagation over HTTP (Hypertext Transfer Protocol).** In .NET 10, `DistributedContextPropagator.Current` defaults to the W3C propagator. It sends baggage in the `baggage` header instead of the old `Correlation-Context`. `DistributedContextPropagator.CreatePreW3CPropagator()` restores the old behavior ✅[^bc-propagator]. A raw socket server in the lab captured these headers:
   - **Inside an activity:** `traceparent: 00-<our trace-id>-<span-id>-01` and `baggage: tenant = acme`, and no `Correlation-Context` or `Request-Id`. The header's parent-id was not our span's id, because `HttpClient` starts its own child activity whenever `Activity.Current` is set ✅[^lab] ✅[^diaghandler].
   - **With no current activity:** no trace headers at all ✅[^lab], because nothing in that probe listened to `HttpClient`'s own `System.Net.Http` activity source or enabled its `HttpHandlerDiagnosticListener`. `HttpClient` also starts an activity when that source has a listener, or when that `DiagnosticListener` is enabled ✅[^diaghandler]: with an `ActivityListener` on `System.Net.Http` and no current activity, the request carried `traceparent` (.NET 11.0.0) ✅[^rerun].
6. **Meters and instruments.** Meter names should be unique dotted hierarchical names, for which the assembly or namespace name is usually a good choice (Microsoft's example is `HatCo.Store`); instrument and tag names should follow OpenTelemetry's lowercase dotted names, with `_` between words in one element ✅[^metrics-instr]. Units should be UCUM (Unified Code for Units of Measure), where `{order}` marks a descriptive annotation ✅[^metrics-instr]. Creating instruments and recording measurements are thread-safe ✅[^metrics-instr].
   - **Instrument types in the lab:** `Counter<long>`, `Histogram<double>`, `UpDownCounter<int>`, `Gauge<double>` and `ObservableGauge<int>`.
   - **`Gauge<T>`** (.NET 9) records a non-additive value each time `Record` is called; Microsoft suggests calling it whenever the value changes ✅[^gauge].
   - **`Enabled`** tells whether any listener is subscribed ✅[^instrument-enabled]. It was `False` before the listener started, and the `Add(5)` made then was never seen ✅[^lab].
7. **`MeterListener`.** `InstrumentPublished` runs for every existing instrument and every new one, and `EnableMeasurementEvents` subscribes ✅[^metrics-collection]. The callback's generic type must match the instrument's type, so register one per type ✅[^metrics-collection]. In the lab:
   - A `Counter<short>` showed `Enabled=True` but delivered nothing, because no `short` callback was registered.
   - Observable instruments produced a value only when `RecordObservableInstruments()` ran ✅[^lab] ✅[^recordobservable].
   - Tags arrived with each measurement (`region=us;channel=web`).
   - `meter.Dispose()` raised `MeasurementsCompleted` for all six instruments ✅[^lab].
8. **`IMeterFactory`.** Hosts register `IMeterFactory` since .NET 8. Meters it creates are disposed with the DI (dependency injection) container ✅[^metrics-instr]. The default factory caches meters by name, version and tags ✅[^meterfactory-src]. In the lab:
   - Two `Create("Lab.DI")` calls returned the same instance, while version `2` returned another one.
   - `Meter.Scope` was the factory.
   - Disposing the provider completed the meter's instruments, and its counter's `Enabled` became `False` ✅[^lab].
9. **Correlating logs.** The generic host sets `ActivityTrackingOptions` to `SpanId | TraceId | ParentId` ✅[^hosting-src], and the lab's host printed `SpanId, TraceId, ParentId` ✅[^lab]. With `IncludeScopes`, the JSON (JavaScript Object Notation) console logger wrote the current span's `SpanId` and `TraceId` in each entry's `Scopes` ✅[^lab].
10. **Out-of-process tools.** Each tool attaches to a live process by its PID (process ID).
    - **`dotnet-stack report -p <pid>`** prints the managed stack of every thread ✅[^dotnet-stack].
    - **`dotnet-trace collect`** enables the `dotnet-common` and `dotnet-sampled-thread-time` profiles when no profile or provider is given ✅[^dotnet-trace]. The second samples every managed thread's stack at the runtime's default rate, about 1,000 times per second (every 1 ms), to estimate wall-clock time, and `DOTNET_EventPipeThreadSamplingRate` changes that rate ✅[^dotnet-trace] ✅[^sample-profiler-src]. The 1 ms default holds in runtime builds with multithreading enabled ✅[^dotnet-trace]; builds without threads sample every 5 ms ✅[^ep-src]. The `list-profiles` text of tool version 10.0.750501 still says ~100 Hz ✅[^lab].
    - **`dotnet-gcdump`** induces a generation-2 collection, which can suspend the runtime for a long time on a large heap. Before .NET 11 it uses lossy buffering, so large heaps can give incomplete dumps ✅[^dotnet-gcdump].
    - **`dotnet-dump`** supports macOS from .NET 5 ✅[^dotnet-dump]. Its `--type` options are `Full` (the default, all memory), `Heap`, `Mini` and `Triage` ✅[^dotnet-dump].
    - **Crash dumps.** `DOTNET_DbgEnableMiniDump=1` makes the runtime write a dump when the process crashes. `DOTNET_DbgMiniDumpType` chooses the type (default 2, `Heap`), and `DOTNET_DbgMiniDumpName` accepts `%p` for the PID ✅[^crash-dumps].
11. **Windows: EventPipe next to ETW.** The Windows lab traced a PowerShell process instead of `target.cs`, because Smart App Control blocks locally built programs there (`dotnet/lab-setup.md`, Windows section): `target.ps1` deadlocked two runspaces on two `Monitor` locks taken in opposite order, spun a third in a loop, and kept its main thread in `Start-Sleep` ✅[^winlab].
    - **EventPipe needs no elevation.** The default diagnostic port is the named pipe `\\.\pipe\dotnet-diagnostic-{pid}` on Windows and a Unix domain socket under `TMPDIR` on Linux and macOS, and by default only the account that started the app, or a super-user, can open it ✅[^diag-port]. The lab listed the pipe `\\.\pipe\dotnet-diagnostic-22776` for the target, and `dotnet-trace collect -p 22776 --duration 00:00:00:05`, run without administrator rights, wrote a 4,492,014-byte `.nettrace` with the providers `Microsoft-Windows-DotNETRuntime` and `Microsoft-DotNETCore-SampleProfiler`, both `Enabled By --profile`. `dotnet-trace report … topN` listed `Monitor.Enter_Slowpath` for the deadlocked runspaces and the interpreter's `VariableOps.SetVariableValue` for the loop ✅[^winlab].
    - **ETW sessions need rights.** Only administrators, members of the Performance Log Users group and services running as LocalSystem, LocalService or NetworkService can control an ETW session, and only administrators and LocalSystem can control the NT Kernel Logger ✅[^starttrace]. In the lab, a standard user outside Performance Log Users got `Access is denied.` (0x80070005) from both `logman start lab-clr -p Microsoft-Windows-DotNETRuntime 0x1 0x4 -o clr.etl -ets` (a user-mode provider) and `logman start "NT Kernel Logger" -p "Windows Kernel Trace" (process,thread) -o kernel.etl -ets`. `logman query -ets` listed no sessions, and `logman query providers Microsoft-Windows-DotNETRuntime` printed the provider's keywords ✅[^winlab].
    - **PerfView.** Version 4.0.2 is published as a single `PerfView.exe` in the project's GitHub release ✅[^perfview-release]. The downloaded file had a valid Authenticode signature from Microsoft Corporation (issuer Microsoft Code Signing PCA 2024), its manifest asks for `asInvoker`, and it started under Smart App Control ✅[^winlab]. Its `collect`, `run`, `start`, `stop`, `abort` and `listSessions` commands call `LaunchPerfViewElevatedIfNeeded`, which starts PerfView again elevated when the process is not ✅[^perfview-src], so they bring up a UAC (User Account Control) prompt; the lab did not run them, because no one could answer the prompt. Without elevation, `PerfView /AcceptEULA /NoGui UserCommandHelp` listed the user commands, `UserCommand NetperfToSpeedScope pwsh.nettrace` turned the `dotnet-trace` file into a `speedscope.json` with 19 thread profiles, and `UserCommand DumpEventsAsXml pwsh.nettrace` failed with `Not a understood file format` ✅[^winlab].

## Worked example
A Release build of `target.cs` ran four threads: two that take two locks in opposite order, one in a hot loop, and the main thread holding 200,000 leaked records. The tools, version 10.0.750501, were installed with `--tool-path` and run with `DOTNET_ROOT` set ✅[^lab].

| Step | Command | What it showed |
|---|---|---|
| 1 | `dotnet-trace ps` | PID 68929, listed as `dotnet`, because the app was started with `dotnet target.dll` |
| 2 | `dotnet-stack report -p 68929` | Two threads in `Monitor.Enter_Slowpath`, called from `Deadlock.TakeSecond`; one thread tagged `CPU_TIME` in `HotLoop.Spin()`; main in `Thread.Sleep` |
| 3 | `dotnet-trace collect -p 68929 --duration 00:00:00:05`, then `dotnet-trace report hot.nettrace topN -n 6` | A 598 KB trace. Exclusive time: `Monitor.Enter_Slowpath` 40.01%, `Thread.Sleep` 20%, `HotLoop.Spin()` 20%. Thread-time samples count blocked threads too, so two waiting threads outweigh the busy one |
| 4 | `dotnet-gcdump collect -p 68929`, then `dotnet-gcdump report heap.gcdump` | 33,125,390 bytes in 404,069 objects, including `LeakyOrder` × 200,000 and `System.Byte[]` × 200,061. A warning that lossless buffering needs .NET 11+ |
| 5 | `dotnet-dump collect -p 68929` (default `Full`) | A 5,801,218,264-byte dump (about 5.8 GB) for a process with a 33 MB heap |
| 6 | `dotnet-dump analyze core.dmp -c syncblk -c "dumpheap -stat -type LeakyOrder" -c "clrstack -all"` | `syncblk`: two `System.Object` monitors, each owned by one of the deadlocked threads. `dumpheap`: 200,000 `LeakyOrder`, 6,400,000 bytes. `clrstack`: the same stacks as step 2, with source lines |
| 7 | `--type Heap`, `Mini`, `Triage` | 412,340,440, 22,221,016 and 22,155,480 bytes. On the `Mini` dump, `clrstack` worked but `dumpheap` printed nothing |
| 8 | Crash run with `DOTNET_DbgEnableMiniDump=1 DOTNET_DbgMiniDumpType=2 DOTNET_DbgMiniDumpName=…/crash.%p.dmp` | `createdump` printed `Writing minidump with heap`, then wrote 393 MB in 649 ms. `dotnet-dump analyze … -c pe` showed `InvalidOperationException: lab crash` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Tags computed for every request even when unsampled | Wasted CPU (central processing unit) time ✅[^walkthrough] | Check `activity.IsAllDataRequested` before building expensive tags; `Activity` keeps tags you set either way ✅[^lab] |
| Unsampled child of a sampled in-process parent | `Recorded=True` in the lab, unlike the .NET 10 breaking-change table ✅[^lab] ✅[^bc-sampling] | The flag is inherited from `Activity.Current`; only an explicit parent context clears it ✅[^activity-src] |
| Downstream system reads `Correlation-Context` | Baggage missing after moving to .NET 10 ✅[^bc-propagator] | Update the reader to `baggage`, or set `CreatePreW3CPropagator()` ✅[^bc-propagator] |
| User IDs or URLs as metric tags | Millions of tag combinations; collectors drop data or cost a lot, with likely-safe limits under 1,000 combinations per instrument, and 10–100 times lower for histograms ✅[^metrics-instr] | Keep tag values to small, fixed sets |
| Slow observable callback | Delays or blocks collection of all metrics ✅[^metrics-instr] | Callbacks run in sequence ✅[^metrics-instr]; return a cached value |
| `dotnet-gcdump` on a multi-GB heap in production | Long pause ✅[^dotnet-gcdump] | It forces a full collection ✅[^dotnet-gcdump] |
| Default `dotnet-dump collect` | 5.8 GB on macOS for a small app ✅[^lab] | `Full` is the default ✅[^dotnet-dump]; ask for `--type Heap` (or `Mini` for stacks only) |
| Tool and app with different `TMPDIR` on Linux or macOS | `collect` times out ✅[^dotnet-dump] | Run the tool with the same `TMPDIR` as the app. On Windows the default port is a named pipe, not a socket under `TMPDIR` ✅[^diag-port] |
| `logman` or another ETW controller run by a standard user on Windows | `Access is denied.` for a user-mode provider session and for the NT Kernel Logger ✅[^winlab] | Controlling ETW sessions needs administrator rights or the Performance Log Users group, and the kernel logger needs administrator rights ✅[^starttrace]; `dotnet-trace` uses the diagnostic port instead ✅[^diag-port] |
| PerfView `collect` in a shell that is not elevated | PerfView starts itself again elevated, which brings up a UAC prompt ✅[^perfview-src] | The collect path calls `LaunchPerfViewElevatedIfNeeded` ✅[^perfview-src] |
| PerfView `DumpEventsAsXml` on a `dotnet-trace` file | `Not a understood file format`, while `NetperfToSpeedScope` converted the same `.nettrace` ✅[^winlab] | The command's help text names ETL and ETL.ZIP files as its input ✅[^winlab] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `dotnet-stack` | Seconds, no file, no pause | One snapshot; no heap |
| `dotnet-trace` | Time-based view of CPU use, waits, GC (garbage collection) and JIT (just-in-time compiler) events; on Windows it needed no administrator rights ✅[^winlab] | Trace files to analyze; thread time mixes waiting and running |
| PerfView with ETW (Windows) | Reads `dotnet-trace` files without elevation, for example into a speedscope file ✅[^winlab] | Collecting means an ETW session, which needs administrator rights or Performance Log Users ✅[^starttrace]; PerfView asks to elevate itself ✅[^perfview-src] |
| `dotnet-gcdump` | Type counts from a live process; small file (7.3 MB here) | A full GC; lossy before .NET 11 ✅[^dotnet-gcdump] |
| `dotnet-dump` `Heap` | Objects, stacks and locks in one file, analyzable later | Hundreds of MB; may page in memory and hit container limits ✅[^dotnet-dump] |

## Takeaways
- Write `Source.StartActivity(...)` with `?.`, and keep one static `ActivitySource` per component. [rule-candidate]
- Use `Activity` baggage for values the next service needs, and tags for values only the backend needs; baggage travels in the `baggage` header in .NET 10.
- Do not assume `Recorded` behaves the same for implicit and explicit parents; test the sampling decision you rely on.
- Get meters from `IMeterFactory` in DI apps, keep tag sets small and bounded, and register a `MeterListener` callback for every numeric type you use. [rule-candidate]
- Collect evidence in increasing cost: `dotnet-stack` first, then `dotnet-trace`, then `dotnet-gcdump`, then a `Heap` dump. Set `DOTNET_DbgEnableMiniDump` before a crash happens, not after. [rule-candidate]
- On Windows, collect with `dotnet-trace` when the shell is not elevated, and keep PerfView and ETW collection for an elevated shell or an account in Performance Log Users; the NT Kernel Logger needs an administrator.

## Verification status
- Verified: 101 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK (software development kit) 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64). Every behaviour marked with this note ran there on 2026-12-01: the file-based apps `diag.cs` (web SDK, for hosting and logging) and `sampling.cs`, and the Release build of `target.cs`. The tools came from Step 12's `--tool-path` install (dotnet-trace, dotnet-stack, dotnet-gcdump, dotnet-dump 10.0.750501). Outputs are quoted in each section. [^lab]
- `dotnet/lab-setup.md` Step 13 — re-run on 2026-12-02 in `mcr.microsoft.com/dotnet/sdk:11.0` (SDK 11.0.100, runtime 11.0.0, linux/arm64, `--network none`): a file-based app sent two `HttpClient` GET requests to a raw loopback socket server with no current activity, first with no listener and then after adding an `ActivityListener` with `ShouldListenTo = s => s.Name == "System.Net.Http"` and `AllDataAndRecorded`. The first request carried no `traceparent`; the second carried `traceparent: 00-<trace-id>-<span-id>-03`, while `Activity.Current` stayed `null`. [^rerun]
- `dotnet/lab-setup.md` Windows section — Windows lab, 2026-12-02: ASUS ROG Strix G512LI laptop, Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, Smart App Control on, a PowerShell shell without administrator rights (the account's administrator group is deny-only, and it is not in Performance Log Users). `dotnet tool install -g dotnet-trace --version 10.0.750501` (the tool's shim and DLL both carry a valid Authenticode signature, the DLL's from Microsoft Corporation); the traced process was `target.ps1` under PowerShell 7.6.9 (.NET 10.0.14); `logman` from Windows; PerfView 4.0.2 from the GitHub release (SHA-256 `B89CDC4E2F23DB0D893824B4A75E095E5FA623B9A8BDD56D15380FDFA0D7709C`), which unpacked its support files into `%APPDATA%\PerfView`. The commands and outputs are in How it works 11. [^winlab]
- [Distributed tracing concepts](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/distributed-tracing-concepts) — Microsoft, living. Rank 1. Backs: W3C default since .NET 5; 16-byte trace-id and 8-byte span-id; how `Activity.Current` flows. [^concepts]
- [Add distributed tracing instrumentation](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/distributed-tracing-instrumentation-walkthroughs) — Microsoft, living. Rank 1. Backs: `StartActivity` returns `null` without listeners; static `ActivitySource`; disposing stops; `IsAllDataRequested` as a hint. [^walkthrough]
- [Breaking change: default trace context propagator updated to W3C standard](https://learn.microsoft.com/en-us/dotnet/core/compatibility/core-libraries/10.0/default-trace-context-propagator) — Microsoft, 2025. Rank 1. Backs: the W3C propagator default, the `baggage` header, `CreatePreW3CPropagator`. [^bc-propagator]
- [Breaking change: ActivitySource.CreateActivity and StartActivity behavior change](https://learn.microsoft.com/en-us/dotnet/core/compatibility/core-libraries/10.0/activity-sampling) — Microsoft, 2025. Rank 1. Backs: `PropagationData` with a recorded parent gets `Recorded=False` in .NET 10. [^bc-sampling]
- [Activity.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Diagnostics.DiagnosticSource/src/System/Diagnostics/Activity.cs) — .NET runtime team, 2025. Rank 1. Backs: the explicit-context path clears `Recorded`; `TrySetTraceFlagsFromParent` copies an in-process parent's flags. [^activity-src]
- [DiagnosticsHandler.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Net.Http/src/System/Net/Http/DiagnosticsHandler.cs) — .NET runtime team, 2025. Rank 1. Backs: `HttpClient` starts its own `System.Net.Http.HttpRequestOut` activity when `Activity.Current` is set, when its `System.Net.Http` activity source has a listener, or when its `HttpHandlerDiagnosticListener` is enabled. [^diaghandler]
- [Activity.AddException(Exception, TagList, DateTimeOffset) Method](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.activity.addexception) — Microsoft, living. Rank 1. Backs: the `exception` event and its three tags. [^addexception]
- [Creating metrics](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/metrics-instrumentation) — Microsoft, living. Rank 1. Backs: naming and UCUM units; thread safety; `IMeterFactory` registration and disposal; tag-cardinality limits; sequential observable callbacks. [^metrics-instr]
- [Collect metrics](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/metrics-collection) — Microsoft, living. Rank 1. Backs: `InstrumentPublished`, `EnableMeasurementEvents`, one callback per numeric type. [^metrics-collection]
- [MeterListener.RecordObservableInstruments Method](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.metrics.meterlistener.recordobservableinstruments) — Microsoft, living. Rank 1. Backs: observable instruments are read when this method is called. [^recordobservable]
- [Instrument.Enabled Property](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.metrics.instrument.enabled) — Microsoft, living. Rank 1. Backs: `Enabled` reports whether any listener is subscribed. [^instrument-enabled]
- [Gauge<T> Class](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.metrics.gauge-1) — Microsoft, living. Rank 1. Backs: a synchronous instrument for non-additive values, in the .NET 9 assembly version onward. [^gauge]
- [DefaultMeterFactory.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/Microsoft.Extensions.Diagnostics/src/Metrics/DefaultMeterFactory.cs) — .NET runtime team, 2025. Rank 1. Backs: meters cached by name, version and tags; `ObjectDisposedException` after disposal. [^meterfactory-src]
- [HostingHostBuilderExtensions.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/Microsoft.Extensions.Hosting/src/HostingHostBuilderExtensions.cs) — .NET runtime team, 2025. Rank 1. Backs: the host's default `ActivityTrackingOptions`. [^hosting-src]
- [dotnet-trace diagnostic tool - .NET CLI](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-trace) — Microsoft, living. Rank 1. Backs: the default profiles; `dotnet-sampled-thread-time` samples at the runtime's default rate of about 1,000 Hz (every 1 ms); `DOTNET_EventPipeThreadSamplingRate`. [^dotnet-trace]
- [ep-sample-profiler.c, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/native/eventpipe/ep-sample-profiler.c) — .NET runtime team, 2025. Rank 1. Backs: the sample profiler's default interval of 1 ms (`_sampling_rate_in_ns = NUM_NANOSECONDS_IN_1_MS`). [^sample-profiler-src]
- [ep.c, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/native/eventpipe/ep.c) — .NET runtime team, 2025. Rank 1. Backs: EventPipe sets the sample profiler to 1 ms, or 5 ms when built with `PERFTRACING_DISABLE_THREADS`, unless `DOTNET_EventPipeThreadSamplingRate` (milliseconds) overrides it. [^ep-src]
- [Diagnostic port](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/diagnostic-port) — Microsoft, living. Rank 1. Backs: the default port is the named pipe `\\.\pipe\dotnet-diagnostic-{pid}` on Windows and a Unix domain socket under `TMPDIR` on Linux and macOS; by default only the same user account or a super-user can open it. [^diag-port]
- [StartTraceW function (evntrace.h)](https://learn.microsoft.com/en-us/windows/win32/api/evntrace/nf-evntrace-starttracew) — Microsoft, living. Rank 1. Backs: who can control ETW sessions (administrators, Performance Log Users, LocalSystem, LocalService, NetworkService) and who can control the NT Kernel Logger (administrators and LocalSystem). [^starttrace]
- [perfview/src/PerfView/CommandProcessor.cs at main](https://github.com/microsoft/perfview/blob/main/src/PerfView/CommandProcessor.cs) — PerfView project (Microsoft), living. Rank 1. Backs: `collect`, `run`, `start`, `stop`, `abort` and `listSessions` call `LaunchPerfViewElevatedIfNeeded`, which relaunches PerfView elevated when it is not. [^perfview-src]
- [PerfView and TraceEvent 4.0.2](https://github.com/microsoft/perfview/releases/tag/v4.0.2) — PerfView project (Microsoft), 2026. Rank 1. Backs: version 4.0.2 is released as `PerfView.exe`, with the TraceEvent 4.0.2 package. [^perfview-release]
- [dotnet-stack diagnostic tool - .NET CLI](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-stack) — Microsoft, living. Rank 1. Backs: prints managed stacks for all threads. [^dotnet-stack]
- [dotnet-gcdump diagnostic tool - .NET CLI](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-gcdump) — Microsoft, living. Rank 1. Backs: induced generation-2 collection and its pause; lossy buffering before .NET 11. [^dotnet-gcdump]
- [dotnet-dump diagnostic tool - .NET CLI](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-dump) — Microsoft, living. Rank 1. Backs: macOS from .NET 5; dump types and the `Full` default; the `TMPDIR` requirement; memory paging in containers. [^dotnet-dump]
- [Collect dumps on crash](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/collect-dumps-crash) — Microsoft, living. Rank 1. Backs: `DOTNET_DbgEnableMiniDump`, `DOTNET_DbgMiniDumpType` (default `Heap`), `DOTNET_DbgMiniDumpName` and `%p`. [^crash-dumps]

## Related
- `dotnet/performance/measuring-and-reducing-allocations.md` — `dotnet-counters` and the `System.Runtime` counters and metrics.
- `dotnet/app-model/host-configuration-options-and-logging.md` — logging providers and filters.
- `dotnet/app-model/httpclient-and-ihttpclientfactory.md` — the client whose handler injects `traceparent`.
- `dotnet/best-practices/threads-and-synchronization.md` — avoiding the lock-order deadlock found here.
- `dotnet/runtime/garbage-collection.md` — generations, the heap and what a gcdump counts.
