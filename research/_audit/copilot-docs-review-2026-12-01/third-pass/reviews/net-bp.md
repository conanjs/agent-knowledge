# Review: net-bp (knowledge/dotnet/best-practices/, commit f4a6c0b)

How it was checked:
- **Lab sources.** The probes the docs cite (`behaviours.cs`, `leak.cs`, `safety.cs`, `readmostly.cs`, the `rules`/`lib`/`style` projects and others) are not in the repo. They are in the authoring session's folder `~/.copilot/session-state/2cdb65e7-…/files/lab-probes/`. I copied them to `/tmp/kb-review/work-net-bp/` and ran the copies there.
- **Runtimes.**
  - .NET 11: `mcr.microsoft.com/dotnet/sdk:11.0` (SDK 11.0.100, runtime 11.0.0, linux-arm64), started with `--network none`.
  - .NET 10: the host has an SDK the brief did not expect, Homebrew `dotnet@10`: SDK 10.0.404, runtime 10.0.15, on the same Apple M2 / macOS 26.1 machine as the docs' lab. I ran it through `sandbox-exec` with outbound and inbound IP denied, `-p:NuGetAudit=false` and telemetry off. Nothing was downloaded.
  - So most ".NET 10" claims were re-checked on 10.0.4xx rather than only on 11.
- **Analyzer defaults.** I read every cited CA rule's `IsEnabledByDefault` and `DefaultSeverity` straight from the SDK 10.0.404 analyzer DLLs, through reflection with the SDK's own `Microsoft.CodeAnalysis.dll`. Output: `/tmp/kb-review/work-net-bp/host/ca-defaults-10.0.404.txt`.
- **Links.** All 145 cited URLs answered HTTP 200. The one non-200 hit was `example.com`, which only appears inside a quoted sample output.

## Findings (most severe first)

**E1** · `api-and-type-design.md:39`, `:67` (also feeds `:169`) · **error**
- **Claim:** "CA1002 the method and the parameter, not the property". Line 67 adds that CA1002 "did not report the `List<string>` property, so a clean build does not prove the property is fine".
- **What is true:** with the lab's own `Api.cs`, CA1002 reports the property `Catalog.Items` too, on both SDK 10.0.404 and SDK 11.0.100.
- **Evidence:** `dotnet build --no-incremental -p:AnalysisMode=All` on the copied `apid/lib` printed three CA1002 warnings, on both SDKs:
  - `Api.cs(11,25): warning CA1002: Change 'List<string>' in 'Catalog.Items' to use 'Collection<T>', …`
  - `Api.cs(45,22): … 'ListUser.GetIds()'`
  - `Api.cs(46,31): … 'ListUser.Use(List<int>)'`
- **Suggested fix:**
  - Line 39 Evidence cell: "CA2227 reported the setter; CA1002 reported the property, the method's return type and the parameter ✅[^lab]".
  - Line 67: "**Evidence:** under `AnalysisMode=All`, CA2227 reported `Items` ("Change 'Items' to be read-only by removing the property setter"), and CA1002 reported `List<T>` in the `Items` property, in a method's return type and in a parameter ✅[^lab]."
- **Confidence:** high.

**E2** · `naming-and-code-style.md:41`, `:85`, `:182–183` · **error**
- **Claim:** the Check cell reads "`CA1711`, `CA1714`, `CA1717`, off by default". Line 85 says CA1714 and CA1717 "reported nothing … all off by default". This implies turning them on would check enum plurality.
- **What is true:** the .NET SDK does not ship CA1714 or CA1717 at all. Enabling them reports nothing, which is why the lab saw nothing. Only CA1711 runs.
- **Evidence:**
  - `analysislevel_10_all.globalconfig` in SDK 10.0.404 (it lists every shipped rule) has entries for CA1711 and CA1715 but none for CA1714 or CA1717. The same holds for the 11.0.100 `analysislevel_11_all.globalconfig`.
  - Reflection over `Microsoft.CodeAnalysis.(CSharp.)NetAnalyzers.dll` found descriptors for every other cited rule, but none for these two.
  - https://github.com/dotnet/sdk/blob/main/src/Microsoft.CodeAnalysis.NetAnalyzers/src/Microsoft.CodeAnalysis.NetAnalyzers/AnalyzerReleases.Shipped.md has no CA1714 or CA1717 row (the Naming rows jump from CA1713 to CA1715).
  - The CA1714 page still documents the rule ("Enabled by default in .NET 10: No").
- **Suggested fix:**
  - Line 41 Check cell: "`CA1711`, off by default (`CA1714` and `CA1717` are documented but not shipped in the .NET SDK)".
  - Line 85: "…while CA1714 and CA1717 reported nothing because the .NET SDK does not ship them: they are absent from `AnalyzerReleases.Shipped.md` and from the SDK's `analysislevel_10_all.globalconfig`; CA1711 is off by default in .NET 10 ✅[^ca1711]."
- **Confidence:** high.

**E3** · `naming-and-code-style.md:155` (Takeaway [rule-candidate]), `:47`, `:140–142`, `:117`; `index.md:18` · **error**
- **Claim:** "Raise an option's severity by editing its own `:suggestion` suffix; a `dotnet_diagnostic` line did not override it on SDK 10.0.401". The index says the same: "why `dotnet_diagnostic` lines did not override the template's `:suggestion` options".
- **What is true:** this depends on the rule. With `:suggestion` on the option:
  - for IDE0161 and IDE0019 the `dotnet_diagnostic` line was ignored, as the doc says;
  - for IDE0028 the `dotnet_diagnostic.IDE0028.severity = warning` line did raise the rule to a warning, in either order.

  Line 117 implies IDE0028 needed the suffix edit; it did not.
- **Evidence:**
  - Fresh project, `EnforceCodeStyleInBuild=true`, `.editorconfig` with `dotnet_style_collection_initializer = true:suggestion`, `dotnet_style_prefer_collection_expression = when_types_loosely_match:suggestion` and `dotnet_diagnostic.IDE0028.severity = warning`, in both orders: `2 warning IDE0028`.
  - In the same file, `csharp_style_pattern_matching_over_as_with_null_check = true:suggestion` plus the IDE0019 line gave no IDE0019.
  - The same results on SDK 11.0.100 (IDE0028 yes; IDE0019 and IDE0161 no).
  - In the full template plus `dotnet_diagnostic` lines (the lab's second build), IDE0028 was reported without any suffix edit.
  - The IDE0161 result itself reproduced: 0 warnings in either order, 2 warnings without the suffix.
- **Suggested fix:**
  - Line 155: "Raise an option's severity by editing its own `:suggestion` suffix: with the suffix present, a `dotnet_diagnostic` line was ignored for IDE0161 and IDE0019 but honoured for IDE0028 (SDK 10.0.404 and 11.0.100), so only the suffix edit worked for every rule tested ✅[^lab]."
  - Line 141: add "…; IDE0028, whose two options also carry `:suggestion`, was raised by its `dotnet_diagnostic` line."
  - Index line 18: "…why `dotnet_diagnostic` lines did not override some of the template's `:suggestion` options…".
- **Confidence:** high.

**E4** · `threads-and-synchronization.md:41`, `:97`, `:231` · **error**
- **Claim:** "`ReaderWriterLockSlim` gave 10.8 M reads in 500 ms, fewer than the 12.9 M of a plain `lock`". The takeaway says it "lost to a plain `lock` for short reads".
- **What is true:** one run's ordering does not hold. Re-running the same probe (`readmostly.cs`) on the same machine, ReaderWriterLockSlim was ahead three times out of three:

  | Run | ReaderWriterLockSlim (median) | `lock` (median) |
  |---|---|---|
  | macOS, .NET 10.0.15, 1 | 13.3 M | 12.4 M |
  | macOS, .NET 10.0.15, 2 | 17.4 M | 13.3 M |
  | macOS, .NET 10.0.15, 3 | 18.1 M | 12.7 M |
  | .NET 11 container (linux-arm64) | 10.9 M | 12.4 M |

  The per-round ranges overlap (for example 8.6–15.1 M against 11.7–15.5 M on .NET 11). The two are within noise; neither consistently wins. The `no gain` Applies value still fits; "lost" does not.
- **Evidence:** `dotnet run -c Release readmostly.cs`, three times on the host (load average 4.4–9.3) and once in the container. Medians are as above.
- **Suggested fix:**
  - Line 97: "**Evidence:** in the `CS-T2` test the two stayed within noise of each other: one run gave `ReaderWriterLockSlim` 10.8 M reads and a plain `lock` 12.9 M, and later runs of the same probe put `ReaderWriterLockSlim` ahead (13.3–18.1 M against 12.4–13.3 M) ✅[^lab]."
  - Line 231: "measure before choosing `ReaderWriterLockSlim`, which gave no consistent gain over a plain `lock` for short reads."
- **Confidence:** high that the direction is not stable; the absolute numbers depend on load.

**G1** · `secure-coding.md:16`, `:47`, `:110`, `:197`, `:199`, `:208` · **gap**
- **Claim:**
  - "three did not (SQL text, DTD processing, a trust-all certificate callback)";
  - "`CA2100`, off, and silent in the lab";
  - "code review for the patterns no rule caught (`CS-S5`, …)";
  - "three of them still missed their samples".
- **What is true:** CA2100 was silent only because the sample assigns `CommandText` through the `IDbCommand` interface. The same concatenation assigned to a `DbCommand` (the base class of `SqliteCommand`, `SqlCommand` and others) is reported. The general statement "CA2100 missed SQL text" is too broad.
- **Evidence:** on SDK 10.0.404 with `-p:AnalysisMode=All`, one file with three methods:
  - `A(IDbCommand cmd, string name)` with `+` concatenation: no CA2100;
  - `B(DbCommand cmd, string name)` with `+` concatenation: `warning CA2100: Review if the query string passed to 'string DbCommand.CommandText' in 'B', accepts any user input`;
  - `C(IDbConnection c, string name)` with `c.CreateCommand()` and an interpolated string: no CA2100.

  The rest of the security analyzer results reproduced exactly: default build only SYSLIB0060; `All` gave CA5394, CA5351, CA5350, CA5358, CA5398, CA5379, CA5387, CA2300 and CA2301.
- **Suggested fix:** line 110: "**Check it:** `CA2100` is off by default in .NET 10 ✅[^ca2100]; under `AnalysisMode=All` it did not report the concatenation assigned through the `IDbCommand` interface, but it did report the same concatenation assigned to a `DbCommand`, the base class of provider commands such as `SqliteCommand`; also search for `CommandText =` with `+` or `$"`." In line 16, change "SQL text" to "SQL text set through `IDbCommand`".
- **Confidence:** high.

**G2** · `threads-and-synchronization.md:44`, `:69`, `:131`, `:133` · **gap**
- **Claim:** "a named `Mutex` for exclusion between processes". Line 69 calls it "the only named primitive that worked on macOS and Linux in the lab".
- **What is true:**
  - The lab only showed the named Mutex could be created. It never tested exclusion between two processes.
  - From .NET 10.0.13, 9.0.21, 8.0.32 and .NET 11, named mutexes on Unix default to user scope. Processes of different users no longer share them unless the code opts in with `NamedWaitHandleOptions.None` (.NET 10+) or `System.Threading.Mutex.UnsafeDefaultMutexScopeGlobal`.
  - Creation fails for a UID with no user-database entry, for example `docker run -u <uid>`.
  - The doc's runtime 10.0.12 predates the change; current .NET 10 patches (10.0.15 on this host) have it.
- **Evidence:**
  - https://learn.microsoft.com/en-us/dotnet/core/compatibility/core-libraries/11/named-mutexes-unix-default-scope says "Named mutexes on Unix now default to user scope … .NET 11, .NET 10.0.13, .NET 9.0.21, and .NET 8.0.32" and gives the cross-user opt-in.
  - https://learn.microsoft.com/en-us/dotnet/standard/threading/overview-of-synchronization-primitives says "on Unix, they default to the current user".
  - `named.cs` reproduced as described: PlatformNotSupportedException for the named event and semaphore, Mutex created, on .NET 10.0.15 macOS and .NET 11 Linux.
- **Suggested fix:**
  - Line 69: "Named `Mutex` (the only named primitive that could be created on macOS and Linux in the lab; on Unix it is scoped to the current user by default from .NET 10.0.13 and .NET 11)".
  - Add to `CS-T6` Exceptions: "On Unix, named mutexes are user-scoped by default from .NET 10.0.13, 9.0.21, 8.0.32 and .NET 11; processes run by different users need `NamedWaitHandleOptions.None` (.NET 10 and later) to share one, and the lab did not test exclusion between two processes."
- **Confidence:** high.

**G3** · `secure-coding.md:127` · **gap**
- **Claim:** "check the final target with `FileSystemInfo.ResolveLinkTarget(returnFinalTarget: true)`".
- **What is true:** `ResolveLinkTarget` only resolves a path that is itself a link. Called on the path the `CS-S6` helper returns (`root/link/secret.txt`), it returns null even though the path escapes through the linked folder. The check must run on each directory component below the root.
- **Evidence:** a probe on host .NET 10.0.15 printed:
  - `FileInfo(link/secret.txt).LinkTarget = null; ResolveLinkTarget(true) = null`
  - `DirectoryInfo(link).ResolveLinkTarget(true) = /var/folders/…/kb-out2-…`

  The lab's own `review-sec.cs` (accepted `link/secret.txt`, read `OUTSIDE`) reproduced.
- **Suggested fix:** "…or resolve links component by component: `FileSystemInfo.ResolveLinkTarget(returnFinalTarget: true)` returned null for `root/link/secret.txt` itself, because only the `link` folder is a link, so call it on every directory of the returned path below the root ✅[^resolvelink]."
- **Confidence:** high.

**G4** · `performance-strings-and-collections.md:38`, `:57`, `:60` · **gap**
- **Claim:** `CS-P1` marks `a.ToLower() == b.ToLower()` → `string.Equals(a, b, StringComparison.OrdinalIgnoreCase)` as `always`. The only exception given is "text shown to people and compared with culture rules on purpose".
- **What is true:**
  - `ToLower()` is culture-sensitive, so switching to `OrdinalIgnoreCase` changes behaviour, not only allocation. The CA1862 page warns of "subtle changes in behavior" and shows a `CurrentCultureIgnoreCase` fix; it suggests `OrdinalIgnoreCase` only "if the strings don't need to be compared in a culturally sensitive manner".
  - The page also says to suppress the rule for EF Core queries, because `string.Equals` with a `StringComparison` is not translated and throws.
  - The doc's own "Seen in code as" includes `list.Any(x => x.ToLower() == key)`, which can be an EF Core `IQueryable`.
  - The 43–45 ns versus 8–9 ns gap also mixes culture versus ordinal cost with the allocation saving.
- **Evidence:** https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1862 ("How to fix violations" note, the example using `StringComparer.CurrentCultureIgnoreCase`, and the EF Core paragraph in "When to suppress warnings").
- **Suggested fix:** line 60: "**Exceptions:** comparisons that rely on `ToLower()`'s current-culture rules (use `StringComparison.CurrentCultureIgnoreCase`, as the CA1862 example does), and LINQ queries that EF Core translates to SQL, where `string.Equals` with a `StringComparison` throws instead of translating ✅[^ca1862]."
- **Confidence:** high.

**G5** · `async-and-tasks.md:21` (also `:16`, `:45`, `:134`) · **gap**
- **Claim:** "Every result here is an outcome, a count or allocated bytes, so machine load does not change it." `CS-A6` quotes "0 handled … 381 out-of-order neighbours, 8 handler threads".
- **What is true:** the `CS-A6` counts depend on thread-pool timing and change from run to run.
- **Evidence:** `behaviours.cs` run three times on host .NET 10.0.15 printed: handled at loop end 0 each time; out-of-order neighbours 389, 562 and 369; 8 threads. On .NET 11 linux-arm64 it printed 625 handled at loop end, 127 out of order and 7 threads. The qualitative result (late, unordered, multi-threaded) holds every time.
- **Suggested fix:** line 21: "Every result here is an outcome, a count or allocated bytes, except the `CS-A6` counts, which depend on thread-pool timing: reruns gave 369–562 out-of-order neighbours, and .NET 11 on Linux had already handled 625 of 2,000 reports when the loop ended." In line 134, say "in that run" after "0 reports had been handled when the loop ended".
- **Confidence:** high.

**G6** · `api-and-type-design.md:117` · **gap**
- **Claim:** "CA1068 does not fire for methods with optional parameters or with `ref` or `out` parameters".
- **What is true:** the rule page limits both special cases to parameters that follow the cancellation token. The rule still fires, for example, for `M(CancellationToken ct, string id, int page = 0)`.
- **Evidence:** https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1068 ("Method has one or more optional parameters … following a non-optional cancellation token parameter"; "… ref or out parameters … following a cancellation token parameter").
- **Suggested fix:** "**Exceptions:** CA1068 does not fire when the parameters after the `CancellationToken` are all optional, or all `ref` or `out` ✅[^ca1068]."
- **Confidence:** high.

**G7** · `testing.md:132` (and `:45`, `:156`) · **gap**
- **Claim:** "a printed seed replays a failing input".
- **What is true:** Microsoft notes that a seeded `Random` "may produce different sequences of random numbers if run on different versions of .NET". The replay is only guaranteed on the same .NET version.
- **Evidence:** https://learn.microsoft.com/en-us/dotnet/fundamentals/runtime-libraries/system-random, section "Retrieve the same sequence of random values". The seed-42 values 1434747710 and 302596119 themselves reproduced on host .NET 10.0.15.
- **Suggested fix:** "**Why:** a `Random` created with the same seed produced the same sequence in the lab (Evidence), so a printed seed replays a failing input on the same .NET version; Microsoft notes the sequence may differ between .NET versions."
- **Confidence:** high.

**N1** · `async-and-tasks.md:16`, `:42`, `:92`; `index.md:21` · **nit**
- **Claim:** "kept 15.3 MB … 27.5 MB alive".
- **What is true:** this reproduced exactly on host .NET 10.0.15 (15.3 MB and 27.5 MB). On .NET 11.0.0 linux-arm64 the same `leak.cs` printed 7.6 MB and 13.7 MB, so the MB figures are runtime/OS specific. The practice is unaffected; disposed retained 0.0 MB on both.
- **Suggested fix:** append to line 92: "(on .NET 11 linux-arm64 the same probe retained 7.6 MB and 13.7 MB; the size depends on the runtime, the growth with the operation count does not)".
- **Confidence:** high.

**N2** · `async-and-tasks.md:181`; `naming-and-code-style.md:31`; `performance-strings-and-collections.md:16` · **nit**
- **Claim:** "suggestion … shown in the IDE, not in `dotnet build`", backed by the rule pages.
- **What is true:** the lab behaviour holds. On SDK 10.0.404, CA2012 and CA2016 appeared only in the `-p:ErrorLog` SARIF file as `"level": "note"`, never in console output, even at `-v:diag`. But Microsoft's severity table says suggestion violations "appear as build *messages*", and the cited rule pages only say "As suggestion".
- **Evidence:** https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/configuration-options#severity-level; a `-v:diag` build had 0 `info CA` lines.
- **Suggested fix:** line 181: "…enabled only as suggestions; Microsoft's severity table says suggestions appear as build messages, but `dotnet build` printed none of them, even at `-v:diag` (they appear only in an `-p:ErrorLog` file) ✅[^lab] …".
- **Confidence:** medium.

**N3** · `performance-strings-and-collections.md:39`, `:49–50`, `:67`, `:163`, `:171` · **nit**
- **Claim:** values such as "0.1–0.2 ns", "`Count` 0.00 ns", "All four forms under 0.5 ns" are presented as measured times.
- **What is true:** these are below one CPU cycle on an Apple M2 (about 0.3 ns). BenchmarkDotNet reports such values when the method is indistinguishable from an empty method, so they are not real per-call costs. The conclusions still hold.
- **Evidence:** a Stopwatch loop with non-inlined calls, 200 M iterations, host .NET 10.0.15, Release, call overhead included: `Count()` 1.22 ns, `Count` 0.96 ns, `Any()` 1.44–1.59 ns, `Count > 0` 1.11–1.13 ns. The differences are about 0.3 ns.
- **Suggested fix:** add to the `CS-P13` Evidence: "values below about 0.3 ns (one clock cycle) mean BenchmarkDotNet could not tell the call from an empty method; a non-inlined loop measured about 0.3 ns between `Count()` and `Count`."
- **Confidence:** medium.

**N4** · `naming-and-code-style.md:109` · **nit**
- **Claim:** "IDE0041 concerns this choice ✅, but in the lab it did not report `o == null` on a variable of type `object`, even at warning". This reads as a gap in the rule.
- **What is true:** IDE0041 targets `object.ReferenceEquals(value, null)` and `(object)o == null`, not plain `x == null`. Its silence on `o == null` is by design.
- **Evidence:** https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/ide0041 (option `dotnet_style_prefer_is_null_check_over_reference_equality_method` and its examples).
- **Suggested fix:** "IDE0041 only rewrites `ReferenceEquals(x, null)` and `(object)x == null` to `is null` ✅[^ide0041]; no IDE rule reports a plain `x == null`."
- **Confidence:** high.

**N5** · `threads-and-synchronization.md:68` · **nit**
- **Claim:** "`Lazy<Task<T>>`, with its exception caching in mind".
- **What is true:** the problem is the cached faulted task, not `Lazy<T>`'s exception caching. `async-and-tasks.md` `CS-A4` shows that `PublicationOnly` (no exception caching) still returns the same faulted task, and that probe reproduced on .NET 10 and 11.
- **Suggested fix:** "`Lazy<Task<T>>` only when failures are permanent; otherwise a cache that replaces a faulted task (`dotnet/best-practices/async-and-tasks.md`, `CS-A4`)".
- **Confidence:** high.

**N6** · `threads-and-synchronization.md:47`, `:168` · **nit**
- **Claim:** "`List.Add` lost 55–67%"; Dictionary writes "threw `ArgumentException` or `InvalidOperationException`".
- **What is true:** the outcome depends on platform and timing.
  - On .NET 11 linux-arm64, `List.Add` lost nothing in 2 of 3 runs (Count 800,000). The Dictionary writers threw nothing in 2 of 3 runs, and one ended with the correct Count of 200,000.
  - On host .NET 10.0.15 one run threw `IndexOutOfRangeException`.
  - So a passing run proves nothing.
- **Suggested fix:** append to line 168: "On .NET 11 linux-arm64 the same probe lost no `List` items and threw nothing in 2 of 3 runs, and macOS also produced `IndexOutOfRangeException`: a race can pass silently."
- **Confidence:** high.

**N7** · `api-and-type-design.md:112–113`, `:115` · **nit**
- **Claim:** the `CS-D6` sample gives both overloads `CancellationToken ct = default` and cites the FDG Member Overloading page.
- **What is true:** that page says "✔️ DO use member overloading rather than defining members with default arguments. Default arguments are not CLS compliant." The page also notes it is from the 2008 2nd edition and "may be out-of-date". Two public overloads that each have optional parameters also trip the common public-API analyzer rule against multiple overloads with optional parameters.
- **Suggested fix:** add to Why: "The 2nd-edition FDG page also prefers overloads to default arguments; `CancellationToken ct = default` on the longest overload only is the common modern compromise."
- **Confidence:** medium.

## Checked and correct

- **async-and-tasks.md** (about 35 claims).
  - **Lab rerun:** `behaviours.cs`, `leak.cs`, `lazymode.cs` and the `rules` project, on host .NET 10.0.15 and in the 11.0 container.
  - **Matches:**
    - `ContinueWith` ran after the fault and the continuation ended `RanToCompletion`; `OnlyOnRanToCompletion` gave `TaskCanceledException`.
    - `StartNew` on the busy exclusive scheduler was blocked, while `Task.Run` was not.
    - An elided `using` gave `ObjectDisposedException`; the awaited version returned 1.
    - Validation in the elided method threw at the call; in the async method the task was `Faulted`.
    - `Lazy<Task<int>>` failed twice with 1 factory run, in both modes; the replace-on-fault cache returned 7 with 2 runs.
    - `List.ForEach` and `Parallel.ForEach` finished 0 of 3 at return; `ForEachAsync` finished 3 of 3.
    - 72 B per call for both forms; the throw-timing difference held.
    - Leak figures reproduced exactly on .NET 10.
    - Analyzers: the default build gave only CS4014; `All` gave CA2016, CA1849, CA2012, CA2008 and CA2007.
  - **Rule defaults:** CA2016, CA2012 and CA2019 are Info; CA1849, CA2008 and CA2007 are disabled. This matches the doc.
- **threads-and-synchronization.md** (about 40 claims).
  - **Lab rerun:** `safety.cs`, `semfix.cs`, `named.cs`, `signals.cs`, `ratelimit.cs`, `parallel.cs`, `pingpong.cs` and `readmostly.cs`.
  - **Matches:**
    - `readonly` SpinLock lost increments (246,179 and 314,127 of 800,000); `LockRecursionException` on re-entry.
    - `[ThreadStatic]` initializer gave 5 on the main thread and 0 elsewhere; `ThreadLocal` gave [5,6,7].
    - `Random.Shared` returned 0 zero times.
    - SemaphoreSlim cancel bug: count 1 / `SemaphoreFullException`, count 2 without a maximum, 0 with the fixed pattern.
    - Cleanup ran 2× with the bool and 1× with `Interlocked.Exchange`.
    - Pulse-before-wait was lost; `if` versus `while` behaved as described; ARE merged two Sets (True, False); `SemaphoreSlim` counted.
    - Token bucket: 5/15, then 5,5,5,5 per window, all by 300 ms; concurrency limiter True,True,False.
    - Parallel locals were 16–33 ms against 425–594 ms per item.
    - Slim types were about 10× faster than ARE/Monitor.
    - Snapshots gave 154–206 M against about 12–13 M (11–16×).
  - **Code:** the `CS-T2`, `CS-T10`, `CS-T11` and `CS-T12` snippets compile.
  - **Sources:** the synchronization-primitives overview matches.
- **performance-strings-and-collections.md** (about 30 claims).
  - **Lab rerun:** `review-probe.cs` (culture `IndexOf` True/False, empty `MinBy`/`OrderBy().First()`, null tests) reproduced exactly.
  - **Defaults:** all 15 CA defaults match the SDK descriptors. CA1863 is Hidden, consistent with "off".
  - **Allocation arithmetic checked:** 96 B, 152 B, 368 B, 56 B and 32 B, and about 195,000 KB for 10,000 `+=`.
  - **Source:** the CA1862 page matches the allocation claim.
  - **Not re-run:** the BenchmarkDotNet timings (see Not checked).
- **secure-coding.md** (about 40 claims).
  - **Lab rerun:** `behaviours.cs`, `review-sec.cs`, `sql.cs` (with Microsoft.Data.Sqlite 10.0.15 from a local copy), `binfmt.cs`, `binfmt-nopragma.cs` and the `rules` project.
  - **Matches:**
    - Random(42) gave 1434747710, 302596119.
    - Pbkdf2 with 600,000 iterations took 92 ms.
    - `Path.Combine`/`Join` and the root checks behaved as described.
    - `ExtractToDirectory` threw `IOException`; the hand-written loop escaped; the guarded loop threw `InvalidDataException`.
    - DTD prohibited by default; `Parse` plus a resolver read `TOP-SECRET`; `LoadXml` gave empty.
    - Extra check: `Parse` with no resolver set also read nothing.
    - `ArgumentList` passed literal arguments; `UseShellExecute` is False; `-la` was still read as options.
    - `AuthenticationTagMismatchException` on tampered data.
    - SQL: 3 rows concatenated, 0 parameterized.
    - BinaryFormatter: SYSLIB0011 error, and `PlatformNotSupportedException` on Serialize and Deserialize.
    - Analyzer default and `All` sets matched exactly.
  - **Sources:** SYSLIB0060 ("all of the constructors … obsolete" from .NET 10); OWASP order, 600,000 iterations and the FIPS-140 condition; CA5359 scope (`ServicePointManager`).
- **exceptions-and-errors.md** (about 25 claims).
  - **Lab rerun:** the `lib` project, `unexpected.cs` (Debug and Release), `logging.cs` and `helpers.cs`.
  - **Matches:**
    - Default build: only SYSLIB0051. `All`: CA2201 ×3, CA2208 ×2 with the quoted messages, CA1031, CA2219, CA1032, CA1064, CA1065 ×2.
    - `GetHashCode` threw from `Dictionary.Add`; `ToString` threw from interpolation and `Join`.
    - `Debug.Assert` evaluated 1 time and exited 134 in Debug; 0 times and exit 0 in Release.
    - Logging: one line for the message only; full type, inner exception and stack with the exception overload.
    - All helper results and the `ThrowIfNegative` message matched.
  - **Defaults:** every cited rule default matches the descriptors.
- **api-and-type-design.md** (about 30 claims).
  - **Lab rerun:** the `lib` project, `enums.cs`, `consumer.cs`, the field-to-property DLL swap and packing 1.0.0 then 2.0.0.
  - **Matches:**
    - Default build silent; all twelve rules reported under `All` (but see E1).
    - Enum results exactly as described.
    - `warning APID001` with the documentation link.
    - `MissingFieldException: Field not found: 'BrkLib.Settings.Version'`.
    - `error CP0002: Member 'int SampleLib.Calc.Add(int, int)' exists on …`.
  - **Code:** the `CS-D3` and `CS-D5` snippets compile.
  - **Sources:** the Member Overloading text was checked (see N7); the other FDG and CA statements match the pages and descriptors.
- **naming-and-code-style.md** (about 30 claims).
  - **Lab rerun:** four builds of the style sample, the precedence project (IDE0161 reproduced exactly), `isnull.cs` (True/False/False), `emptyconst.cs` (CS0133, CS0182, CS1736) and `asyncsuffix.cs` (500 by default, 201 with the suffix kept; run in the .NET 11 container, since it binds 127.0.0.1).
  - **Matches:**
    - IDE1006 messages and the `namespace lab;` case.
    - IDE0005 appears only with `GenerateDocumentationFile`.
    - Template values: `readonly_field = true:warning`, `var` options `false:silent`, `sort_system_directives_first = true`, no `t_` rule.
    - CA1711 and CA1715 messages.
  - **Source:** the identifier-names page matches `_`, `s_` (with its note) and `t_`.
- **testing.md** (about 15 claims).
  - xUnit2021 is Error on v2 and v3; xUnit1049 is Error and v3-only.
  - The xUnit1051 page shows no severity; the lab says warning.
  - xunit.v3 4.0.3 (published 2026-11-09) and Microsoft.Extensions.TimeProvider.Testing 10.11.1 (2026-11-20) exist on nuget.org.
  - The ASP.NET Core 10 source generator for `public partial class Program` is confirmed by the What's-new page.
  - The seed values reproduced.
- **index.md:** rows are consistent with the docs except where E3 and G1 apply.
- **Structure and links:** no company names or chat leftovers found; all 145 cited URLs answer HTTP 200.

## Not checked

- **BenchmarkDotNet timings** (`performance-strings-and-collections.md`): not re-run, because it needs a download of BenchmarkDotNet 0.15.8, which is not on this machine. Only the allocation sizes were checked by arithmetic, plus the Stopwatch spot check in N3.
- **xUnit lab** (`testing.md` `CS-Q4`–`CS-Q8`): not re-run, because it needs downloads of xunit.v3 4.0.3 and Microsoft.Extensions.TimeProvider.Testing 10.11.1. The 2 ms / 1,002 ms timings, the xUnit2021/xUnit1049/xUnit1051 build messages, "7 tests, 1 failure" and CS0122 were checked against sources only.
- **Exact lab versions:** SDK 10.0.401 / runtime 10.0.12 is not on this machine. The .NET 10 reruns used SDK 10.0.404 / runtime 10.0.15 on the same Apple M2. Results that could differ between those patch levels (E1, E3) were also confirmed on SDK 11.0.100.
- **Not run anywhere:** Windows behaviour, x64, and cross-process named-Mutex exclusion.
