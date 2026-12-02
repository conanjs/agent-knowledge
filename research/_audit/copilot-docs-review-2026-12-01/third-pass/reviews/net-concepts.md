# Review: group `net-concepts` (worktree agent-knowledge-dotnet-bp, commit f4a6c0b)

Runtimes used for re-runs:
- **.NET 10**: the host's Homebrew `dotnet@10` (SDK 10.0.404, runtime 10.0.15, macOS 26.1 arm64), every run under `sandbox-exec` with outbound IP denied. The docs' lab used 10.0.12.
- **.NET 11**: `mcr.microsoft.com/dotnet/sdk:11.0` (SDK 11.0.100, runtime 11.0.0, linux/arm64), `--network none`, container `kbrev3-net-concepts-main` (now removed).

The probes are the author's own lab files from the Copilot session folder, copied to `/tmp/kb-review/work-net-concepts/`. Package-dependent parts (HybridCache, TensorPrimitives, FakeTimeProvider) were cut out, because those packages are not on disk.

### Findings (most severe first)

**NC-1** · `app-model/tracing-metrics-and-diagnostic-tools.md:76` · error
- **Claim:** "The tool's own profile list describes thread-time sampling as about 100 samples per second, estimating wall-clock time ✅[^lab]"
- **What is true:** the runtime samples every 1 ms, about 1,000 Hz. The "~100 Hz" figure is stale help text inside the tool, so the doc passes a wrong rate to the reader.
- **Evidence:**
  - Learn [dotnet-trace](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-trace) (updated 2026-10-21) says `dotnet-sampled-thread-time` "Samples .NET thread stacks at the runtime's default rate (~1000 Hz, every 1 ms in builds with multithreading enabled)". The rate can be changed with `DOTNET_EventPipeThreadSamplingRate`.
  - Source `src/native/eventpipe/ep-sample-profiler.c` at release/10.0: `static uint64_t _sampling_rate_in_ns = NUM_NANOSECONDS_IN_1_MS; // 1ms`.
  - The help string in `dotnet-trace.dll` 10.0.750501 is "Samples .NET thread stacks (~100 Hz) to estimate how much wall clock time code is using."
- **Suggested fix:** "The second profile samples every managed thread's stack at the runtime's default rate of about 1,000 times per second (every 1 ms; `DOTNET_EventPipeThreadSamplingRate` changes it) to estimate wall-clock time ✅[^dotnet-trace]; the `list-profiles` text of tool version 10.0.750501 still says ~100 Hz."
- **Confidence:** high

**NC-2** · `app-model/tracing-metrics-and-diagnostic-tools.md:16` and `:59` · gap (missing condition)
- **Claim:** "with no current activity it sent neither" / "**With no current activity:** no trace headers at all ✅[^lab]"
- **What is true:** this holds only while nothing listens to `HttpClient`'s own `System.Net.Http` activity source (or its DiagnosticListener). OpenTelemetry's HttpClient instrumentation is such a listener. Once one is registered, `HttpClient` starts a root activity and sends `traceparent` even with no current activity.
- **Evidence:**
  - Source `DiagnosticsHandler.cs` at release/10.0: `IsEnabled()` returns `Activity.Current != null || s_activitySource.HasListeners() || s_diagnosticListener.IsEnabled()`. `StartActivity` calls `s_activitySource.StartActivity(...)` when `HasListeners()` is true.
  - Probe `hdr.cs` in the .NET 11 container:
    - No listener: no `traceparent`.
    - With an `ActivityListener` for `System.Net.Http` and `Activity.Current == null`: `traceparent: 00-1070…-1ea0…-03`.
- **Suggested fix (line 59):** "**With no current activity:** no trace headers at all, because nothing in the lab listened to `HttpClient`'s own `System.Net.Http` activity source; with a listener on that source (OpenTelemetry's HttpClient instrumentation is one), `HttpClient` starts a root activity and sends `traceparent` even without a current activity ✅[^diaghandler]." Line 16 needs the same condition.
- **Confidence:** high. The .NET 10 source was read; the behaviour was re-run on .NET 11 only.

**NC-3** · `app-model/caching.md:55` and `:100` · error
- **Claim:** "Storing a `Lazy<Task<int>>` through `GetOrCreate` also ran 8 times, because each racing caller created its own `Lazy`". The Worked example row gives "8".
- **What is true:** the count is a race outcome and varies from 1 to 8. `GetOrCreate` returns the value that its own caller's factory created. So only the callers that miss before the first entry is stored run their own `Lazy`.
- **Evidence:** the lab's 8-caller race (`lazy.cs`) repeated 10 times:

  | Run | Factory runs per round |
  |---|---|
  | .NET 10.0.15 | 8, 1, 1, 1, 2, 1, 2, 1, 1, 4 |
  | .NET 11.0.0 | 1, 1, 1, 1, 1, 1, 2, 1, 2, 1 |
  | The lab's own `cache.cs` (HybridCache parts removed), .NET 11 | "1c Lazy<Task> stored through GetOrCreate: factory ran 1 times" |

- **Suggested fix (line 55):** "Storing a `Lazy<Task<int>>` through `GetOrCreate` does not make the factory run once either: `GetOrCreate` returns the `Lazy` its own caller created, so every caller that misses before the first entry is stored runs its own; in ten repeats of the 8-caller race the factory ran between 1 and 8 times ✅[^lab]."
- **Suggested fix (row 100):** "| `GetOrCreate` storing `Lazy<Task<T>>` | 1–8, varying by run | Every caller that missed before an entry was stored got back and ran its own `Lazy` |"
- **Confidence:** high

**NC-4** · `io/streams-files-and-encodings.md:49`, also `io/index.md:15` · error
- **Claim:** "`Stream.CopyTo`/`CopyToAsync` use an 81,920-byte buffer when none is given (`DefaultCopyBufferSize` in the runtime source)"
- **What is true:**
  - 81,920 bytes is only the size requested from `ArrayPool<byte>.Shared`. For a seekable stream that request is capped at the bytes left.
  - The copy loop reads into the whole rented array, which is 131,072 bytes.
- **Evidence:**
  - `Stream.cs` at release/10.0: `GetCopyBufferSize()` uses `bufferSize = (int)Math.Min(bufferSize, remaining)` when `CanSeek`. `CopyTo(destination, bufferSize)` calls `ArrayPool<byte>.Shared.Rent(bufferSize)`, then `Read(buffer, 0, buffer.Length)`.
  - Probe `copy.cs` on .NET 10.0.15, with a non-seekable spy stream: `CopyTo` and `CopyToAsync` both asked `Read` for 131072 bytes. A seekable stream with 1,000 bytes left was asked for 1024.
- **Suggested fix (line 49):** "Without a buffer size, `Stream.CopyTo`/`CopyToAsync` rent at least 81,920 bytes from `ArrayPool<byte>.Shared` (`DefaultCopyBufferSize`, capped at the bytes left on a seekable stream) and read into the whole rented array, so a non-seekable source saw 131,072-byte reads in the lab ✅[^stream-src] ✅[^lab]."
- **Suggested fix (index row):** replace "the 81,920-byte copy buffer" with "the pooled `CopyTo` buffer".
- **Confidence:** high

**NC-5** · `fundamentals/regular-expressions.md:91` (also `:49`, `:86`) · gap
- **Claim:** "Use `[0-9]` (or `RegexOptions.ECMAScript`) when only ASCII digits are valid". This sits next to "prefer `NonBacktracking`".
- **What is true:** `ECMAScript` combines only with `IgnoreCase`, `Multiline` and `Compiled`. `NonBacktracking` cannot be combined with `RightToLeft`, `ECMAScript` or `AnyNewLine`. A reader who follows both takeaways gets an exception.
- **Evidence:**
  - RegexOptions API page: ECMAScript "can be used only in conjunction with the IgnoreCase, Multiline, and Compiled values. The use of this value with any other values results in an exception."
  - Options article: NonBacktracking "can't be used in conjunction with RegexOptions.RightToLeft, RegexOptions.ECMAScript, or RegexOptions.AnyNewLine".
  - Probe `ecma.cs` on .NET 10.0.15: `ECMAScript | NonBacktracking` threw `ArgumentOutOfRangeException`. `^[0-9]$` with `NonBacktracking` on `٣` returned `False`.
- **Suggested fix (line 91):** "Use `[0-9]` when only ASCII digits are valid (`RegexOptions.ECMAScript` also narrows `\d`, but it combines only with `IgnoreCase`, `Multiline` and `Compiled`, so `ECMAScript | NonBacktracking` throws `ArgumentOutOfRangeException`), and `\z` when nothing may follow the match. [rule-candidate]"
- **Suggested addition (line 49):** "It also can't be combined with `RegexOptions.RightToLeft` or `RegexOptions.ECMAScript` ✅[^options]."
- **Confidence:** high

**NC-6** · `fundamentals/regular-expressions.md:50`, `:90`, `:92` · gap
- **Claim:** "timeouts together with `NonBacktracking` are the documented defenses against denial-of-service input". Line 92 adds "For patterns built at run time, keep them in a bounded cache".
- **What is true:** Microsoft limits both defenses to expensive input and says never to build patterns from untrusted values. The doc omits that limit.
- **Evidence:**
  - Best-practices page: "The .NET regular expression engine does not offer protection against untrusted *patterns*, and applications should not create regular expression patterns from untrusted user-provided values." Timeouts and NonBacktracking "are not intended as a security boundary against malicious patterns."
  - Options article warning: NonBacktracking "guards against expensive *input*, not against actively malicious *patterns*".
- **Suggested addition (after line 50):** "Both defend against expensive input, not against a hostile pattern: the engine offers no protection against untrusted patterns, so never build a pattern from user input (escape such text with `Regex.Escape`) ✅[^best-practices]."
- **Suggested change (line 92):** "patterns built at run time" becomes "patterns your code builds at run time from trusted parts".
- **Confidence:** high

**NC-7** · `fundamentals/dates-times-and-time-zones.md:16`, `:55`, `:81`, `:94` · gap (missing platform/mode condition)
- **Claim:** "`TimeZoneInfo`, which accepts IANA … and Windows identifiers on macOS". Line 81 adds ".NET converts between the two ID kinds", and the takeaway says to store "UTC plus the IANA zone ID".
- **What is true:** cross-kind IDs depend on the platform and the globalization mode. The doc never says so, although containers often run in invariant mode.
  - On Windows, IANA IDs work only from .NET 6, and only when NLS and invariant mode are both off.
  - In invariant mode on Linux, Windows IDs and ID conversion fail.
- **Evidence:**
  - [FindSystemTimeZoneById](https://learn.microsoft.com/en-us/dotnet/api/system.timezoneinfo.findsystemtimezonebyid) remarks: "Starting with .NET 6, Windows systems also support IANA time zone identifiers … IANA IDs are supported on Windows only if NLS isn't enabled and globalization invariant mode isn't enabled."
  - Probe `tzinv.cs` in the .NET 11 container:
    - Normal mode: both IDs were found, and `TryConvertIanaIdToWindowsId` returned `True` (`Eastern Standard Time`).
    - With `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1`: `"SE Asia Standard Time"` threw `TimeZoneNotFoundException`, and `TryConvertIanaIdToWindowsId` returned `False`.
- **Suggested addition (line 55):** "This depends on the platform and globalization mode: on Windows, IANA IDs work from .NET 6 only when neither NLS nor invariant globalization mode is on ✅[^findbyid]; in the Linux container with `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1`, `FindSystemTimeZoneById("SE Asia Standard Time")` threw `TimeZoneNotFoundException` and `TryConvertIanaIdToWindowsId` returned `false` (.NET 11.0.0) ✅[^lab11]." This needs a new reference `[^findbyid]` for that page.
- **Confidence:** high. The Windows part comes from the docs only.

**NC-8** · `fundamentals/dates-times-and-time-zones.md:56`, `:113` · gap (cited page does not say it)
- **Claim:** the skipped and repeated hour behaviour of `ConvertTimeToUtc` is backed by ✅[^tzi], the TimeZoneInfo Class page.
- **What is true:** the class page has neither sentence. It only lists the methods, including `TryConvertIanaIdToWindowsId`.
- **Evidence:** the [ConvertTimeToUtc](https://learn.microsoft.com/en-us/dotnet/api/system.timezoneinfo.converttimetoutc) page says "If `dateTime` corresponds to an ambiguous time, this method assumes that it is the standard time of the source time zone. If `dateTime` corresponds to an invalid time, this method throws an ArgumentException."
- **Suggested fix:** add the reference "[TimeZoneInfo.ConvertTimeToUtc Method](https://learn.microsoft.com/en-us/dotnet/api/system.timezoneinfo.converttimetoutc) — Microsoft, living. Rank 1. Backs: ambiguous times treated as standard time of the source zone; `ArgumentException` for invalid times." Cite it on line 56, and cut `[^tzi]`'s "Backs:" down to "`TryConvertIanaIdToWindowsId`".
- **Confidence:** high

**NC-9** · `fundamentals/regular-expressions.md:16`, `:36`, `:49`, `:65–66`, `:76` · gap (quoted numbers do not reproduce)
- **Claim:** NonBacktracking "rejected 10,000 of them in 24 ms". The table gives 56 ms and 24 ms. Line 49: "59 ms to construct and 24.5 ms for the first `Count`". Line 76: "The first `Regex` built (the interpreter here) took 14.6 ms, later ones 8.0 ms".
- **What is true:** a warm NonBacktracking run takes about 1 ms for either input. Only the first NonBacktracking regex in a process costs 25–30 ms. In reruns the interpreter was also not slower to construct than `Compiled`.
- **Evidence:** the lab's `regex.cs -c Release`, unchanged. Times are in ms; NB = `NonBacktracking`.

  | Measurement | Doc | .NET 10.0.15 host (load 4.4) | .NET 11 container |
  |---|---|---|---|
  | NB, 24 `a` + `!` | 56 | 0.73 | 1.02 |
  | NB, 10,000 `a` + `!` | 24 | 0.89 | 1.01 |
  | NB construct / first `Count` | 59 / 24.5 | 13.85 / 6.50 | 25.07 / 9.66 |
  | Interpreter construct, then `Compiled` | 14.6, then 8.0 | 3.53, then 4.44 | 3.11, then 5.22 |

  - A fresh-process probe (`nb.cs`) on .NET 10: the first NB regex took 28.86 ms (Release) or 25.21 ms (Debug); every later NB regex took 0.12–1.19 ms.
  - The backtracking series reproduced in shape: 27 / 105 / 381 / 1,469 ms, with ratios 3.6–3.9 per two characters.
- **Suggested fix:**
  - Line 16: "…while `NonBacktracking` rejected 10,000 of them in about 1 ms once warm (its first use in a process cost 25–30 ms)".
  - Row 66: "| 10,000 `a` + `!` | `NonBacktracking` | `false` | about 1 ms (24 ms in one loaded run) |".
  - Line 76: "The first `Regex` built paid one-time start-up work in one run (14.6 ms interpreted against 8.0 ms compiled) but not in reruns (3.5 ms against 4.4 ms); measure each engine in its own process."
- **Confidence:** medium (timings on a shared machine)

**NC-10** · `fundamentals/regular-expressions.md:49`, `:104` · nit (citation)
- **Claim:** "`RegexOptions.NonBacktracking` guarantees linear-time processing … ✅[^options]"
- **What is true:** the options article never says "linear". The guarantee is stated on the best-practices page ("which guarantees linear-time processing in the length of the input") and on the RegexOptions API page.
- **Suggested fix:** cite `[^best-practices]` for the linear-time guarantee on line 49, and remove "guarantees linear time" from `[^options]`'s Backs.
- **Confidence:** high

**NC-11** · `learning-path.md:58–60` · nit (counts do not match folders)
- **Claim:** "`runtime/` (3 docs)", "`performance/` (3 docs)", "`metaprogramming/` (3 docs)"
- **What is true:** after this commit each of these folders holds 4 docs (`assembly-loading-and-unloading.md`, `simd-and-vectorization.md`, `expression-trees-and-dynamic.md`). The same commit updated `concurrency/` to "(5 docs)" and `app-model/` to "(first 4 docs)", but not these three.
- **Evidence:** `ls knowledge/dotnet/{runtime,performance,metaprogramming}`.
- **Suggested fix:** "`runtime/` (first 3 docs)", "`performance/` (first 3 docs)", "`metaprogramming/` (first 3 docs)".
- **Confidence:** high

**NC-12** · `app-model/tracing-metrics-and-diagnostic-tools.md:60` · nit
- **Claim:** "Meter names are dotted hierarchies, and the guidance is OpenTelemetry's lowercase dotted names."
- **What is true:** the lowercase-with-underscores rule is for instrument and tag names, not meter names.
- **Evidence:** [Creating metrics](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/metrics-instrumentation):
  - Meter names: "dotted hierarchical names. Assembly names or namespace names … are usually a good choice", with the example `HatCo.Store`.
  - Instrument names: "lowercase dotted hierarchical names and an underscore".
- **Suggested fix:** "Meter names are unique dotted hierarchical names, usually the assembly or namespace name (such as `HatCo.Store`); instrument and tag names follow OpenTelemetry's lowercase dotted names with `_` between words ✅[^metrics-instr]."
- **Confidence:** high

**NC-13** · `io/streams-files-and-encodings.md:16` · nit
- **Claim:** "Paths follow the operating system: the same `File.Exists` call with a different letter case was `True` on macOS and `False` in a Linux container"
- **What is true:** the doc's own body (line 55, and takeaway 91) says case sensitivity belongs to the file system. APFS can be formatted case-sensitive, and Linux can mount case-insensitive file systems.
- **Suggested fix:** "File-name case sensitivity follows the file system: the same `File.Exists` call with a different letter case was `True` on the Mac's case-insensitive APFS volume and `False` in the Linux container ✅[^lab] ✅[^lab11]."
- **Confidence:** high

**NC-14** · `concurrency/signaling-and-coordination.md:107` · nit
- **Claim:** the Trade-offs row is labelled "`Monitor.Wait`/`PulseAll` … 8.91 µs per round trip".
- **What is true:** the timed probe used `Pulse`, not `PulseAll`.
- **Evidence:** `pingpong.cs` uses `Monitor.Pulse(g)` with a turn flag. The .NET 11 rerun reproduced the shape: spinning types 0.43–1.10 µs, `AutoResetEvent` 12.23 µs, Monitor 17.74 µs.
- **Suggested fix:** "| `Monitor.Wait`/`Pulse` | … | …; 8.91 µs per round trip with `Pulse` ✅[^lab] |".
- **Confidence:** high

**NC-15** · `metaprogramming/expression-trees-and-dynamic.md:113` · nit (stated more broadly than measured)
- **Claim:** "Native AOT build of expression-heavy code | Runs interpreted, tens of times slower per call in the lab"
- **What is true:** the lab never built Native AOT. It measured the interpreter on the JIT, through `Compile(true)` and `DynamicCodeSupport=false`.
- **Suggested fix:** "| Native AOT build of expression-heavy code | Runs interpreted ✅[^aot]; the interpreter, measured on the JIT with `Compile(true)`, was 50–100 times slower per call than compiled code ✅[^lab] | … |".
- **Confidence:** high

### Checked and correct

**`app-model/caching.md`** (about 30 claims)
- Re-ran `cache.cs` without the HybridCache section on .NET 11. Every `IMemoryCache` and output-caching line matched except Lazy (NC-3):
  - 8/8 factory runs.
  - The `SizeLimit` exception text.
  - The third entry refused.
  - Sliding versus absolute expiration.
  - Lazy expiry: Count 1, then 0 with `Expired` on the pool.
  - The mutated `List` Count 2.
  - Statistics 1/1/1 and `null`.
  - `AddMemoryCache` defaults.
  - Output cache 1,1 | 2,3,2 | 4 | 5,6 | 7,8.
- The Learn memory and hybrid pages confirm:
  - `GetOrCreate` is not atomic, the last write stays, and `HybridCache` is the documented fix.
  - No trimming under memory pressure.
  - The unit-less `SizeLimit`, and the warning against a shared cache.
  - No expiration timer.
  - Per-instance stampede protection.
  - The `AddDistributedMemoryCache` exclusion.
  - Logical tag invalidation.
  - The 1 MB and 1,024 limits, logged and not stored.
  - `sealed` + `[ImmutableObject(true)]` reuse.
  - Other servers' L1 is untouched.

**`app-model/tracing-metrics-and-diagnostic-tools.md`** (about 35 claims)
- `sampling.cs` on .NET 10.0.15: implicit parent `Recorded=True` (ends `-01`); explicit and parsed contexts `False` (ends `-00`). An extra probe showed the `string parentId` overload is also `False`.
- `Activity.cs` at release/10.0 confirms that only the explicit-context path masks `Recorded`, and that `TrySetTraceFlagsFromParent` copies the in-process parent's flags. The breaking-change page states the rule with no implicit/explicit distinction, so the doc's "unlike the table" is justified.
- `diag.cs` steps 1–11 on .NET 10.0.15 and the full probe on .NET 11 matched:
  - Null without a listener; W3C IDs of 32/16 hex.
  - Flow across `await`, `Task.Run` and a new `Thread`.
  - Baggage flows, tags do not.
  - The `exception` event tags.
  - `W3CPropagator`; `traceparent` + `baggage`; parent-id differs from our span.
  - `Enabled` False then True; the `short` callback missing.
  - Observable values only on `RecordObservableInstruments`.
  - Six `MeasurementsCompleted`.
  - Factory caching by name and version.
  - Host `ActivityTrackingOptions` `SpanId, TraceId, ParentId`; the JSON scopes.
- Learn pages confirm:
  - dotnet-trace default profiles.
  - gcdump's gen-2 pause, and lossy buffering before .NET 11.
  - dotnet-dump on macOS from .NET 5, `Full` as default, `TMPDIR`, and container paging.
  - Crash-dump variables, with default 2 = Heap and `%p`.
  - Metrics thread safety, `IMeterFactory` since .NET 8, the cardinality numbers, and sequential callbacks.

**`concurrency/signaling-and-coordination.md`** (about 30 claims)
- `signals.cs` on .NET 11 matched every line:
  - Pulse lost; Wait(300) `False`.
  - `SynchronizationLockException` for both Wait and Pulse.
  - The if/while outcome.
  - ARE True,False; MRES True×3; Sem True,True,False.
  - 1 of 3 waiters released.
  - SpinWait 10 calls and 52 ms.
  - The CountdownEvent message and `TryAddCount` False.
  - `BarrierPostPhaseException` with the inner exception; False,False.
  - `SemaphoreFullException`; TrySetResult True,False.
- `named.cs` and `lockwait.cs` matched on both .NET 10.0.15 macOS and .NET 11 Linux: named event and semaphore throw `PlatformNotSupportedException`, a named `Mutex` is created, and CS9216 plus `SynchronizationLockException` appear.
- `buffer.cs` trace shape matched.

**`fundamentals/dates-times-and-time-zones.md`** (about 25 claims)
- `dates.cs` on .NET 10.0.15 macOS (zone `Asia/Saigon`, `en-VN`) matched every value:
  - u==l True; the Unspecified conversions.
  - DTO == True, EqualsExact False.
  - ID mapping, including `Asia/Bangkok`.
  - Gap and overlap results.
  - The en-VN and invariant formats; `Parse` of `Z` gives Local 20:45:30+07:00.
  - 0 bytes; frequency 1e9.
  - `FromSeconds` 00:01:41.8319999 / .8320000.
  - The FakeTimeProvider step was replaced by checking that the `TimeProvider` overloads exist.
- `tz.cs` in the container matched: `Etc/UTC` without `TZ`, and `/etc/localtime` points to `Etc/UTC`.

**`fundamentals/regular-expressions.md`** (about 25 claims)
- The following matched exactly on both runtimes:
  - CacheSize 15.
  - The timeout exception, and 210 ms for a 200 ms timeout.
  - `NotSupportedException` for a backreference and for a lookahead.
  - Unicode `\d` and `$` before `\n`.
  - Allocations of 6,584 / 32 / 0 / 0 B.
- `Regex.Timeout.cs` confirms that `s_defaultMatchTimeout` is `static readonly`.

**`io/streams-files-and-encodings.md`** (about 25 claims)
- `io.cs` matched every line on .NET 10 macOS and in the .NET 11 container, including the case check (True / False) and `FileShare.None` raising `IOException` on both.

**`io/pipelines-and-buffers.md`** (about 25 claims)
- `pipes.cs` (Release) on both runtimes and `robust.cs` on .NET 10 matched:
  - The defaults 65536 / 32768 / 4096 / True.
  - The 3 lines in 4 reads, with 3 segments.
  - 1 read for `AdvanceTo(start, end)` against about 1.1–1.3 million for `AdvanceTo(start)`.
  - The "Reading is already in progress." text.
  - The flush table.
  - `CanRead` False / True.
  - 116 bytes; `hello {"id":1}`; size 372.
  - 7,122,544 versus 560 bytes.
- The Learn pipelines and buffers pages confirm the shared framework, the common problems and the complexity table. `System.IO.Pipelines.dll` is present in `Microsoft.NETCore.App` 10.0.15 and 11.0.0.

**`metaprogramming/expression-trees-and-dynamic.md`** (about 30 claims)
- `expr.cs -c Release` on .NET 10.0.15 matched every message and count:
  - `Compile` 12.6–13.9 µs; `Compile(true)` 0.8–1.7 µs.
  - Calls: 0.93–1.05 ns compiled, 62–66 ns interpreted, 1.29–1.46 ns direct.
  - Getter build 18.1 µs against 0.21 µs.
  - Dynamic first call 246 µs, then 3.94 ns against 0.31 ns.
- `interp.cs` (False, interpreted), `cs1977.cs` (CS1977) and `aotdyn.cs` (IL2026/IL3050 for `dynamic`, IL2026 for `Expression.Property(Expression, string)`, nothing for `Compile`) all matched.
- `LambdaExpression.cs` at release/10.0 (`CanCompileToIL => RuntimeFeature.IsDynamicCodeSupported`) and the Native AOT limitations list confirm the remaining claims.

**`performance/simd-and-vectorization.md`** (about 30 claims)
- `simd.cs` (TensorPrimitives removed) matched:
  - All flags; Count 16/4.
  - Sums −791,803; no-tail −791,339 with last values 806, −996, −274.
  - Overflow −64 and the LINQ `OverflowException`.
  - Float 138790.3 / 138997.6 / 138999.96.
- `count.cs` built DLL: sum 328 / 149 / 193 µs; count 362 / 65 / 63 µs.
- With `DOTNET_EnableHWIntrinsic=0`: 1,994 µs (Vector128 sum), 1,057 µs (Vector128 count), 374 µs (LINQ), 373 µs (`span.Count`). The doc's 1,875 / 974 / 407 / 347 µs have the same shape.
- `pnse.cs` matched with and without the switch.
- `DOTNET_JitDisasm` showed `ldr q17,[x2,x5]`, `add v16.4s, v16.4s, v17.4s` and `addv s16, v16.4s` (Tier1-OSR).
- The Learn SIMD page and `Sum.cs` at release/10.0 confirm every sourced claim, including `DOTNET_EnableAVX2`.

**`runtime/assembly-loading-and-unloading.md`** (about 25 claims)
- Built all 7 lab projects and ran `Host.dll` on .NET 10.0.15. Every line matched, including:
  - The folder contents.
  - `Util` 1.0 and 2.0 side by side; `FileLoadException` "Assembly with same name is already loaded".
  - The type-identity failure and its message; separate statics.
  - The LoadFile and LoadFrom contexts.
  - Unload after 2 rounds, still alive after 20 with a static, 2 rounds after clearing it.
  - "Cannot unload non-collectible AssemblyLoadContext."
- The Learn loading algorithm, unloadability and Native AOT pages confirm the order, `LoadFile`/`LoadFrom`, the unload conditions and context-field roots.

**Index and learning-path edits**
- `knowledge/index.md`: "16 subtopics + 1 how-to + 1 reference" is right (16 folders).
- `dotnet/index.md` lists 16 subtopics, including the new `io/` and `best-practices/`.
- In all 7 touched subtopic indexes, the Docs rows match the files in the folder exactly.
- `learning-path.md` covers all 63 docs, and 45 + 18 = 63. Its stage table names every new doc. The only problems are the three stale counts in NC-11.

### Checked only on .NET 11
- HTTP header propagation (`diag.cs` steps 11–13, and `hdr.cs` for NC-2). The host sandbox blocks loopback, and running unsandboxed was refused. On .NET 11 the header flags were `-03`, not the doc's `-01`, presumably the random-trace-id bit (unconfirmed). The `-01` example may be specific to .NET 10 but was not checked there.
- Ping-pong timings (Linux numbers differ absolutely; same order and ratios).
- `TZ`, invariant-mode IDs, `FileShare` and case on Linux.
- The `IMemoryCache` and output-caching re-run.

### Not checked
- **HybridCache behaviour:** `Microsoft.Extensions.Caching.Hybrid` 10.11.1 is not on disk. Checked against the Learn hybrid page only.
- **`TensorPrimitives` timings and sums:** `System.Numerics.Tensors` is not on disk.
- **FakeTimeProvider runs:** `Microsoft.Extensions.TimeProvider.Testing` is not on disk.
- **The diagnostic-tools worked example:** not re-run. It covers `dotnet-trace`/`-stack`/`-gcdump`/`-dump` and the 5.8 GB dump, on a deadlocked target with multi-GB dumps. Only tool help text and the docs were checked; "CPU_TIME" in the `dotnet-stack` output is unverified.
- **x64 (AVX2/AVX-512) and Windows-only behaviour.**
- **The structural validator:** not re-run, per the brief.

The host runs left `dotnet run` build caches under `~/Library/Application Support/dotnet/runfile/`. Mine are named `lazy-`, `dates-`, `regex-`, `nb-`, `io-`, `pipes-`, `robust-`, `expr-`, `interp-`, `cs1977-`, `aotdyn-`, `simd-`, `pnse-`, `count-`, `diag-`, `sampling-`, `samp2-`, `copy-`, `ecma-`, `named-` and `lockwait-`, all created 2026-12-02. I did not delete them; `dotnet clean file-based-apps` removes them after 30 days. The container `kbrev3-net-concepts-main` is removed.
