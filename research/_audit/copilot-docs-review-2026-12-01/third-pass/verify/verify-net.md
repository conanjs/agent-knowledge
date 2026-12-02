# Verify: .NET knowledge-doc corrections (uncommitted diff, branch kb/dotnet-best-practices), 2026-12-02

Scope: every `+` and `-` line of `git diff` in `<workspace>/agent-knowledge-dotnet-bp` (17 files, 130 insertions, 112 deletions). Nothing in the worktree was edited.

Words used below:
- **re-run record**: the new `[^rerun]` References entry each doc added. It describes a probe the review agents ran on 2026-12-02.
- **probe**: a small C# program or class library built to test one claim. Mine are in `/tmp/kb-review/vnet/probes` (.NET 10 on the host) and `/tmp/kb-review/vnet/c11` (.NET 11 in the container).
- **SARIF log**: the JSON file the compiler writes when the build passes `-p:ErrorLog=<file>`.

Verdict: not clean. There are 4 errors, 5 gaps and 10 nits. Errors 1–4 should be fixed before commit.

## Findings

### Errors

**E1. `knowledge/dotnet/best-practices/threads-and-synchronization.md:134` (and the References entry at :244). Severity: error.**
- Text: "processes run by different users share one only when it is created with `NamedWaitHandleOptions.None` (.NET 10 and later) or with the `System.Threading.Mutex.UnsafeDefaultMutexScopeGlobal` runtime option ✅[^mutex-scope]"
- Problem: `NamedWaitHandleOptions.None` is not an API member. The breaking-change page does say "pass NamedWaitHandleOptions.None", but code that follows that advice does not compile.
- Evidence:
  - `var o = NamedWaitHandleOptions.None;` failed with `error CS0117: 'NamedWaitHandleOptions' does not contain a definition for 'None'` on SDK 10.0.404.
  - Reflection on runtimes 10.0.15 and 11.0.0 found only the `CurrentUserOnly` and `CurrentSessionOnly` properties. The API page (learn.microsoft.com/dotnet/api/system.threading.namedwaithandleoptions) lists the same two.
  - `new NamedWaitHandleOptions()` and `default` both gave `CurrentUserOnly=True`.
  - In `Mutex.Unix.cs` on release/10.0, line 80 is `return options.WasSpecified ? options.CurrentUserOnly : !UnsafeDefaultMutexScopeGlobal;`. So cross-user sharing needs options with `CurrentUserOnly = false`, or the switch.
  - Everything else in the sentence checks out: the versions (.NET 11, 10.0.13, 9.0.21, 8.0.32) and the switch name (line 14 of the same file).
- Replacement for :134 (from "On Unix, named mutexes…" to the end of that sentence):
  "On Unix, named mutexes are scoped to the current user by default from .NET 10.0.13, 9.0.21, 8.0.32 and .NET 11 ✅[^mutex-scope]. Processes run by different users share one only when it is created with a `NamedWaitHandleOptions` whose `CurrentUserOnly` is `false` (.NET 10 and later), or when the `System.Threading.Mutex.UnsafeDefaultMutexScopeGlobal` runtime option is `true` ✅[^mutex-src]. Microsoft's breaking-change page calls the first form `NamedWaitHandleOptions.None`, but there is no such member: it failed with CS0117 on SDK 10.0.404 ✅[^rerun]."
- New reference: `- [Mutex.Unix.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Private.CoreLib/src/System/Threading/Mutex.Unix.cs) — .NET runtime team, 2025. Rank 1. Backs: Lookup notes \`CS-T6\` (user scope comes from \`options.CurrentUserOnly\` when options are passed, otherwise from \`!UnsafeDefaultMutexScopeGlobal\`). [^mutex-src]`
- Also fix :244. Replace "`NamedWaitHandleOptions.None` and `UnsafeDefaultMutexScopeGlobal` for cross-user access" with "the `UnsafeDefaultMutexScopeGlobal` option for cross-user access". Add the CS0117 check to the `[^rerun]` entry. Each extra ✅ adds 1 to the Verification status count, which is 65 now.

**E2. `knowledge/dotnet/best-practices/async-and-tasks.md:181` (and the `[^rerun]` entry at :199). Severity: error.**
- Text: "`dotnet build` printed neither rule, even at `-v:diag`; both appeared only as `note` entries in the `-p:ErrorLog` file ✅[^rerun]". The re-run record adds: "no `info CA` line appeared at `-v:diag`".
- Problem: the word "only" is wrong. Whether the build log shows the rules depends on whether `ErrorLog` is set, not only on verbosity.
- Evidence: SDK 10.0.404, a class library with a token that is not forwarded (CA2016) and a `ValueTask` awaited twice (CA2012), default analyzer settings, `--no-incremental`, network blocked:

  | Build | Lines with `info CA2016` / `info CA2012` in the console log |
  |---|---|
  | `-v:n`, `-v:d`, `-v:diag`, no ErrorLog | 0 at each verbosity |
  | `-p:ErrorLog=e.sarif -v:n` | 0 |
  | `-p:ErrorLog=e.sarif -v:d` | 2 (`A.cs(3,57): info CA2016 …`, `A.cs(4,53): info CA2012 …`) |
  | `-p:ErrorLog=default.sarif -v:diag` | 2 (inside the `Csc` task output), plus 3 × `info CA1822` |

  In every build the SARIF log held CA2016 and CA2012 at `"level": "note"`. Why the compiler skips them without an error log is not confirmed. It looks as if, in a command-line build, the compiler only reports info-level analyzer results when an error log is requested.
- Replacement for the sentence: "Microsoft's severity table says suggestions also appear as build messages ✅[^ca-severity], but a plain `dotnet build` printed neither rule at any verbosity up to `-v:diag`. With `-p:ErrorLog=<file>` set, both appeared as `note` entries in that file, and as `info CA2016`/`info CA2012` lines in the `-v:detailed` and `-v:diag` output ✅[^rerun]."
- Make the re-run record match: "no `info CA` line appeared at `-v:diag` without `ErrorLog`; with `ErrorLog`, `-v:detailed` and `-v:diag` showed both".

**E3. `knowledge/dotnet/best-practices/performance-strings-and-collections.md:171`. Severity: error.**
- Text: "`Count()` 1.22–1.23 ns, `Count` 0.96–0.97 ns, `Any()` 1.44–1.59 ns and `Count > 0` 1.11–1.13 ns including the call, so the forms differed by 0.3–0.5 ns ✅[^rerun]"
- Problem: the derived range does not follow from the figures quoted in the same sentence. Each gap from `Count`:
  - `Count > 0` − `Count`: 1.11−0.97 = 0.14 to 1.13−0.96 = 0.17 ns
  - `Count()` − `Count`: 1.22−0.97 = 0.25 to 1.23−0.96 = 0.27 ns
  - `Any()` − `Count`: 1.44−0.97 = 0.47 to 1.59−0.96 = 0.63 ns
- Replacement: "…so the forms differed by at most about 0.6 ns per call (`Any()` against `Count`), and `Count()` against `Count` by about 0.26 ns ✅[^rerun]."

**E4. `knowledge/dotnet/best-practices/performance-strings-and-collections.md:60`. Severity: error.**
- Text: "where `StringComparison.CurrentCultureIgnoreCase` keeps `ToLower()`'s culture behaviour without the allocation, as in CA1862's example"
- Problem 1: CA1862's example rewrites `s1.ToUpper().CompareTo(s2.ToUpper())` as `StringComparer.CurrentCultureIgnoreCase.Compare(s1, s2)`. It does not use `StringComparison` and it does not start from `ToLower()`.
- Problem 2: a culture-aware ignore-case comparison is not the same as `ToLower() ==`. CA1862's own note warns that any `StringComparison` overload "might cause subtle changes in behavior".
- Evidence: on .NET 10.0.15 with culture en-VN, compare `"A\u030A"` (A followed by U+030A, the combining ring) with `"\u00E5"` (U+00E5, the single character for a-ring):
  - `ToLower() ==`: False
  - `CurrentCultureIgnoreCase`: True
  - `OrdinalIgnoreCase`: False

  Under tr-TR, comparing `"I"` with `"i"`:
  - `ToLower() ==`: False
  - `CurrentCultureIgnoreCase`: False
  - `OrdinalIgnoreCase`: True
- Replacement: "…compared with culture rules on purpose, where a culture-aware comparison such as `StringComparer.CurrentCultureIgnoreCase` (CA1862's own fix) avoids the allocation; it is not identical to `ToLower() ==` either, so test the change as CA1862's note asks ✅[^ca1862]; and LINQ queries that EF Core translates…" (keep the EF Core clause as it is: it matches the page).

### Gaps

**G1. `knowledge/dotnet/best-practices/performance-strings-and-collections.md:58`. Severity: gap.**
- Text: "`ToLower()` uses the current culture, so the rewrite to an ordinal comparison can change results … ✅[^ca1862]"
- Problem: the CA1862 page never says that `ToLower()` uses the current culture.
- Evidence: the String.ToLower API page does say it: "This method takes into account the casing rules of the current culture."
- Fix: add `✅[^tolower]` after "uses the current culture", and this reference: `- [String.ToLower Method](https://learn.microsoft.com/en-us/dotnet/api/system.string.tolower) — Microsoft, living. Rank 1. Backs: Lookup notes \`CS-P1\` (\`ToLower()\` uses the current culture's casing rules). [^tolower]`. The Verification status count goes from 75 to 76.

**G2. `knowledge/dotnet/best-practices/api-and-type-design.md:117`. Severity: gap (scope check i).**
- Text: "CA1068 does not fire when the parameters after the `CancellationToken` are optional, or are `ref` or `out` parameters ✅[^ca1068]; a token followed by an ordinary parameter is still reported."
- Problem: the first half matches the Learn page. The second half has counter-cases: other trailing parameters are also skipped.
- Evidence: the analyzer source (`CancellationTokenParametersMustComeLast.cs`, dotnet/sdk main, lines 85–135) skips trailing parameters in this order: a `params` array, caller-information parameters, optional parameters, more tokens, `ref`/`out`, and one `IProgress<T>`. My `-p:AnalysisMode=All` build gave the same result on SDK 10.0.404 and on 11.0.100:

  | Method signature | CA1068? |
  |---|---|
  | `(ct, int)` | reported |
  | `(int, ct, int, int = 0)` | reported |
  | `(ct, int, out int)` | reported |
  | `(ct, IProgress<int>, int)` | reported |
  | `(ct, int = 0)` | not reported |
  | `(ct, out int)` | not reported |
  | `(ct, ref int)` | not reported |
  | `(ct, params int[])` | not reported |
  | `(ct, IProgress<int>)` | not reported |
  | `(ct, [CallerMemberName] string m = "")` | not reported |

- Replacement: "CA1068 does not fire when everything after the `CancellationToken` is optional or `ref`/`out` ✅[^ca1068]; the analyzer also skips a trailing `params` array, caller-information parameters and one trailing `IProgress<T>` ✅[^ca1068-src]. A token followed by a plain required parameter is still reported." Add the source reference: `https://github.com/dotnet/sdk/blob/main/src/Microsoft.CodeAnalysis.NetAnalyzers/src/Microsoft.CodeAnalysis.NetAnalyzers/Microsoft.CodeQuality.Analyzers/ApiDesignGuidelines/CancellationTokenParametersMustComeLast.cs`, Rank 1. The Verification status count goes from 61 to 62.

**G3. `knowledge/dotnet/app-model/caching.md:55`. Severity: gap.**
- Text: "`GetOrCreate` returns the `Lazy` that its own caller's factory created, so every caller that misses before the first entry is stored runs its own."
- Problem: this explains why the race happens, but it carries no ✅. The ✅[^lab] and ✅[^rerun] after it back only the counts.
- Evidence: the claim is true. `MemoryCacheExtensions.cs` on release/10.0, lines 184–200, reads `result = factory(entry); entry.Value = result; … return (TItem?)result;`, so each caller gets back what its own factory returned. My re-run on 10.0.15 (10 rounds, 8 callers) counted how many times a `Lazy` ran: 6, 1, 1, 2, 2, 1, 2, 3, 1, 2. A plain factory ran 8 times in every round.
- Fix: add `✅[^cache-ext-src]` after "runs its own", and this reference: `- [MemoryCacheExtensions.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/Microsoft.Extensions.Caching.Abstractions/src/MemoryCacheExtensions.cs) — .NET runtime team, 2025. Rank 1. Backs: How it works 2 (\`GetOrCreate\` stores and returns its own factory's result). [^cache-ext-src]`. The count goes from 68 to 69.

**G4. `last-verified` was not moved forward in 5 docs that gained ✅ claims checked on 2026-12-02. Severity: gap.**
- Files: `app-model/caching.md:7`, `app-model/tracing-metrics-and-diagnostic-tools.md:7`, `fundamentals/dates-times-and-time-zones.md:7`, `fundamentals/regular-expressions.md:7`, `io/streams-files-and-encodings.md:7`. In each, the Verification status line also still says "Last verified: 2026-12-01".
- Problem: the schema defines `last-verified` as the "Date of the last source re-check", and §3 says ✅ means "Verified against the cited source on `last-verified`". These 5 docs gained new ✅ claims backed by sources first cited on 2026-12-02 (for example `[^findbyid]`, `[^tz-toutc]`, `[^sample-profiler-src]` and the `[^rerun]` probes). The 7 best-practices docs did move to 2026-12-02, so the diff is inconsistent.
- Fix: set `last-verified: 2026-12-02` and "Last verified: 2026-12-02" in those 5 docs. Signaling, learning-path and expression-trees can stay at 2026-12-01: their changes reworded claims that rest on the earlier lab.

**G5. `knowledge/dotnet/best-practices/threads-and-synchronization.md:68–69` (the job table in `CS-T1`). Severity: gap.**
- Text: "`Lazy<Task<T>>` only when a failure is permanent, because it keeps a faulted task", and "on Unix it is scoped to the current user by default from .NET 10.0.13 and .NET 11, see `CS-T6`".
- Problem: these are two new factual claims with no ✅. The rest of the table points to other sections and makes no claims of its own.
- Fix: add `✅[^mutex-scope]` after "…and .NET 11". For the `Lazy` clause, either add a pointer only ("see `CS-A4` in `dotnet/best-practices/async-and-tasks.md`"), or cite a source that says `Lazy<T>` caches exceptions. Each ✅ added raises the count.

### Nits

**N1. `knowledge/dotnet/fundamentals/regular-expressions.md:66`. Severity: nit.**
- Text: "10,000 `a` + `!` … 24 ms; 0.9–1.2 ms in reruns ✅[^rerun]".
- Problem: the re-run record says "0.89–1.01 ms (10,000 `a`s)". Nothing in it gives 1.2. My own re-run on 10.0.15 measured 0.89 ms.
- Replacement: "24 ms; 0.9–1.0 ms in reruns ✅[^rerun]".

**N2. `knowledge/dotnet/fundamentals/dates-times-and-time-zones.md:81`. Severity: nit.**
- Text: in the row "Windows ID on macOS": "in globalization invariant mode it did not ✅[^rerun]".
- Problem: the re-run that backs this ran in the Linux container, not on macOS.
- Evidence: I checked macOS too. On .NET 10.0.15 with `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1`, the Windows ID threw `TimeZoneNotFoundException` and both `TryConvert…` methods returned `false`. The IANA ID was still found. Linux 11.0.0 gave the same results.
- Replacement: "in globalization invariant mode it did not (Linux container, .NET 11.0.0) ✅[^rerun]". Or record the macOS run in the re-run record and keep the text.

**N3. `knowledge/dotnet/best-practices/threads-and-synchronization.md:231`. Severity: nit.**
- Text: "it lost one run and won others".
- Problem: there were 5 runs, and `ReaderWriterLockSlim` lost 2 of them: the first lab run (10.8 M against 12.9 M) and the Linux re-run (10.9 M against 12.4 M). It won the 3 macOS re-runs (13.3/12.4, 17.4/13.3, 18.1/12.7).
- Replacement: "it lost two runs and won three".
- Related, at :41: the `CS-T3` row quotes only the macOS re-run ranges, in which `ReaderWriterLockSlim` always won, and then concludes "so neither wins consistently". Add "and 10.9 M against 12.4 M on Linux" before "so".

**N4. `knowledge/dotnet/app-model/tracing-metrics-and-diagnostic-tools.md:60`. Severity: nit.**
- Text: "Meter names are unique dotted hierarchical names".
- Problem: the page gives advice, not a rule .NET enforces: "The name passed to the Meter constructor should be unique".
- Replacement: "Meter names should be unique dotted hierarchical names…".

**N5. `knowledge/dotnet/app-model/tracing-metrics-and-diagnostic-tools.md:76`. Severity: nit (scope check i).**
- Text: "about 1,000 times per second (every 1 ms)".
- Problem: the page adds a condition the doc drops: "~1000 Hz, every 1 ms in builds with multithreading enabled". In `ep.c` on release/10.0, lines 1484–1497, the default is 1 ms, or 5 ms under `PERFTRACING_DISABLE_THREADS`.
- Fix: add "(5 ms in runtime builds without threads)".
- Also confirmed: the `~100 Hz` text is what tool 10.0.750501 (released 2026-10-08) prints. dotnet/diagnostics changed it to `~1000 Hz` in #6108 on 2026-10-16.

**N6. `knowledge/dotnet/app-model/tracing-metrics-and-diagnostic-tools.md:16` and `:59`. Severity: nit.**
- Text: "with no current activity and nothing listening to `HttpClient`'s own `System.Net.Http` activity source it sent neither".
- Problem: `DiagnosticsHandler.StartActivity` (release/10.0, lines 58–74) also starts an activity when the `HttpHandlerDiagnosticListener` `DiagnosticListener` is enabled. So the condition is incomplete.
- Fix: add "or its `HttpHandlerDiagnosticListener`".
- Also confirmed: with an `ActivityListener` on `System.Net.Http` and no current activity, .NET 11.0.0 sent `traceparent: 00-…-03` and `Activity.Current` stayed `null`.

**N7. `knowledge/dotnet/best-practices/naming-and-code-style.md:41` and `:85`. Severity: nit (optional).**
- The claim about the SDK is correct. It could add where the rules do live: CA1714 and CA1717 are implemented in `dotnet/roslyn`, in `src/RoslynAnalyzers/Text.Analyzers/Core/EnumsShouldHavePluralNames.cs`. That package's `AnalyzerReleases.Unshipped.md` lists both as "Disabled" (its Shipped file is empty).
- Suggested words: "…documented but not shipped in the .NET SDK (their code is in Roslyn's separate Text.Analyzers, listed there as unshipped)".

**N8. `knowledge/dotnet/best-practices/secure-coding.md:127`. Severity: nit.**
- The sentence still pairs "or replace them between the check and the open" with a `ResolveLinkTarget` remedy. Checking links component by component does not close that race: a link can still be swapped after the check.
- Suggested words: "…call it on every directory of the path below the root; this still leaves the time between check and open, so trees where users can swap links need a folder no link can be created in."

**N9. `knowledge/dotnet/fundamentals/regular-expressions.md:92` and `:49`. Severity: nit.**
- :92 says "never build one from user input". How it works 5 says to pass user text through `Regex.Escape` when it must become part of a pattern, so the two disagree. Suggested words: "never build one from unescaped user input".
- :49 lists `RightToLeft` and `ECMAScript` as the options `NonBacktracking` can't be combined with. The options page also lists `RegexOptions.AnyNewLine`, which exists only on .NET 11 (`Enum.TryParse` gave False on 10.0.15 and True, value 2048, on 11.0.0). Since the doc applies to .NET 10, leaving it out is acceptable; one clause would cover .NET 11 readers.

**N10. `knowledge/dotnet/best-practices/api-and-type-design.md:67` (KB-13, revisions do not erase). Severity: nit.**
- The diff removes the 2026-12-01 lab observation that CA1002 "did not report the `List<string>` property". It was replaced on solid evidence: I re-ran the same `Catalog` sample and got all three CA1002 warnings on SDK 10.0.404 and on 11.0.100.
- The doc itself does not record why the old observation went. State the reason ("wrong: the same sample reported the property on SDK 10.0.404 and 11.0.100") in the commit message.

## Verified (what I checked: 31 items)

Rule checks, run against the whole diff:
1. **Verification status counts.** I counted every ✅ outside the status line in all 15 files that have the line. All 15 equal the stated number: caching 68, tracing 76, api 61, async 59, naming 67, perf 75, secure 77, testing 43, threads 65, signaling 68, dates 51, regex 55, io 52, learning-path 0, expression-trees 68.
2. **Footnotes.** In all 17 files, every footnote used in the body has a References entry and every References entry with a footnote is cited, with no duplicate labels. New labels: `rerun` (×12 docs), `sample-profiler-src`, `ca-severity`, `shipped`, `random-seed`, `mutex-scope`, `tz-toutc`, `findbyid`.
3. **Forbidden content.** No `/tmp`, `~/.copilot`, `/Users/` or other personal path. No company names: `HatCo.Store` is Microsoft's fictional sample.
4. **Front matter and dates.** No new front-matter keys; only `applies-to`, `last-verified` and `last-updated` changed. `last-updated` is 2026-12-02 in all 17 files. Dates in the re-run records are 2026-12-02.
5. **Validator.** `validate-knowledge.mjs` gave PASS. Its 5 warnings are in docs outside this diff.
6. **Ranks.** New URLs fall under `learn.microsoft.com` (Rank 1) and `github.com/dotnet/` (Rank 1).
7. **New URLs.** All 13 new URLs returned 200, the GitHub ones via raw.githubusercontent.com. Page titles match the reference titles.

Claims re-checked by probe or source:
8. **CA1002 reports the property** (api :39, :67). Same sample on SDK 10.0.404 and 11.0.100: three CA1002 warnings, with exactly the quoted message for `Catalog.Items`. Confirmed.
9. **CA1714/CA1717 absent from the SDK** (naming :41, :85).
   - dotnet/sdk `AnalyzerReleases.Shipped.md` on main has CA1710–1713, 1715 and 1716, but no 1714 or 1717.
   - The SDK's `analysislevel_10_all.globalconfig` (SDK 10.0.404, 281 rules) and `analysislevel_11_all.globalconfig` (11.0.100) list CA1711 and CA1715 but not CA1714 or CA1717.
   - Learn's rule pages say "No" (off by default) for both on .NET 10 and 11.
   - Confirmed.
10. **IDE0028 versus IDE0161/IDE0019** (naming :47, :117, :141–142, :155, best-practices/index.md :18). With the `:suggestion` suffixes, `dotnet_diagnostic.IDE0028.severity = warning` reported IDE0028, while IDE0019 and IDE0161 stayed silent:
    - in both orders, on SDK 10.0.404;
    - with the real 389-line `dotnet new editorconfig` template on 10.0.404;
    - on SDK 11.0.100.

    Without the suffixes, all three reported. Confirmed.
11. **CA2100 on `IDbCommand` versus `DbCommand`** (secure :16, :47, :110, :199, :208). SDK 10.0.404 and 11.0.100 reported only `B(DbCommand …)`, with the quoted message. The interface form and the `CreateCommand()` form were silent. Confirmed.
12. **Named mutex user scope** (threads :69, :134, :244). The versions and the switch name are confirmed by the breaking-change page and `Mutex.Unix.cs`. `NamedWaitHandleOptions.None` is wrong (E1).
13. **ResolveLinkTarget** (secure :127). The API page says it returns null "if this file or directory is not a link". My probe: the file under `root/link` gave null, `LinkTarget` null, and the `link` folder gave the outside target. Confirmed.
14. **CA1862** (perf :38, :57–60). The note on subtle behaviour changes, the `OrdinalIgnoreCase` advice and the EF Core note are confirmed. The culture claims are partly wrong (E4, G1).
15. **CA1068 exemptions** (api :117). The Learn page's two cases are confirmed; the sentence is incomplete (G2).
16. **FDG overloading** (api :115). The page reprints the 2nd edition (2008) and says it may be out of date. It says "DO use member overloading rather than defining members with default arguments" and "Default arguments are not CLS compliant". Confirmed.
17. **Random seeds across versions** (testing :132). The Random API page says the generator "isn't guaranteed to remain the same across major versions of .NET". Confirmed.
18. **Stream.CopyTo buffer** (io :49, :101, io/index.md :15). `Stream.cs` on release/10.0:
    - `GetCopyBufferSize` is 81,920, capped at the remaining length when the stream can seek, and 1 at the end;
    - `CopyTo` calls `ArrayPool.Shared.Rent(bufferSize)` and then `Read(buffer, 0, buffer.Length)`.

    My probe: a stream that cannot seek got 131,072-byte reads from both `CopyTo` and `CopyToAsync`; a 1,000-byte seekable stream got 1,024-byte reads. Confirmed.
19. **EventPipe sampling rate** (tracing :76, :142–143). Checked the dotnet-trace page, `ep-sample-profiler.c` line 19, `ep.c` lines 1484–1497, and `clrconfigvalues.h` line 603 (`EventPipeThreadSamplingRate`, in milliseconds). Also checked the tool's text history (N5). Confirmed.
20. **NonBacktracking and incompatible options** (regex :16, :49, :91–92, :103–105). On 10.0.15, `ECMAScript|NonBacktracking` and `RightToLeft|NonBacktracking` both threw `ArgumentOutOfRangeException`. The options page confirms that NonBacktracking can't be combined with those options. The best-practices page confirms linear time, that patterns must be trusted, that these features are "not intended as a security boundary", and `Regex.Escape`. Confirmed.
21. **IANA IDs on Windows, NLS and invariant mode** (dates :55, :81, :106, :114–116). The FindSystemTimeZoneById page says IANA IDs work on Windows from .NET 6, and only when neither NLS nor invariant mode is on. I ran the invariant-mode probe in Linux on 11.0.0 and on macOS 10.0.15 with the same results. The ConvertTimeToUtc page states the ambiguous and invalid time rules. The TimeZoneInfo class page does not state them, which justifies moving that claim from `[^tzi]` to `[^tz-toutc]`. Confirmed.
22. **HttpClient listener and `traceparent`** (tracing :16, :59, :127, :133). `DiagnosticsHandler.cs` on release/10.0 confirms the logic, and my .NET 11 probe confirmed the behaviour (N6).
23. **Meter, instrument and tag naming** (tracing :60). Checked against the metrics-instrumentation page. Confirmed, except the "are unique" wording (N4).
24. **`Lazy` race varies by run** (caching :55, :100, :132). My 10.0.15 re-run: `Lazy` ran 1–6 times per round, and a plain factory 8 times every round. Confirmed (G3).
25. **Retained megabytes in `CS-A3`** (async :16, :92, :199). I re-ran `leak.cs`:

    | Runtime | Undisposed registrations | Undisposed linked sources | Disposed |
    |---|---|---|---|
    | 10.0.15 (macOS) | 15.3 MB | 27.5 MB | 0.0 MB |
    | 11.0.0 (Linux) | 7.6 MB | 13.7 MB | 0.0 MB |

    Confirmed.
26. **Regex timings** (regex :16, :36, :49, :65–66, :76, :100). I re-ran `regex.cs` on 10.0.15:
    - construction: 3.60 ms interpreted, 4.01 ms compiled, 14.04 ms NonBacktracking;
    - first `Count` with NonBacktracking: 6.59 ms;
    - backtracking: 26, 103, 374 and 1,465 ms;
    - NonBacktracking: 0.76 ms (24 `a`s) and 0.89 ms (10,000 `a`s).

    All of these fall in or next to the stated re-run ranges, and the doc says the timings vary. The one mismatch is N1.
27. **CA2016/CA2012 in build output** (async :181, :199). The severity table text is confirmed; the build-output claim is wrong (E2).
28. **Expression trees "50–100 times slower"** (expression-trees :113). From the doc's own lab table: 63/1.34 ≈ 47 and 101/0.95 ≈ 106. Consistent.
29. **learning-path "first 3 docs"** (:58–60). Matches the order of the runtime, performance and metaprogramming `index.md` tables: in each, the 4th doc is listed on its own row.
30. **Signaling, "measured with `Pulse` and a turn flag"** (signaling :107). Matches `pingpong.cs` in the earlier review's copy of the lab probes.
31. **Body numbers against the re-run records.** In threads (`CS-T3`, `CS-T9`) and async (`CS-A6`) every body number appears in the re-run record, except the arithmetic in N3.

## Not checked

- The Stopwatch `Count`/`Any` timings in perf, and the BenchmarkDotNet figures: I checked the arithmetic only (E3).
- Re-runs of the threads probes (`readmostly.cs`, `safety.cs`, `parallel.cs`, round trip) and the async `Progress<T>` counts: I checked these values only against their re-run records.
- The regex re-run on .NET 11, and the caching `Lazy` race on .NET 11.
- The two-line IDE0161 project's "0, 0 and 2 warnings" in naming's re-run record. A one-warning build prints each warning twice (once during the build, once in the summary), so the "2" may be a line count. I did not settle this.
- The original 2026-12-01 results on SDK 10.0.401 / runtime 10.0.12, because that SDK is not installed. This matters for N10.
- `pnpm run test-tools` (the cucumber scenarios), and `validate-docs-urls`: I fetched the 13 new URLs by hand instead.

Probes and saved pages are in `/tmp/kb-review/vnet/` (`probes/`, `c11/`, `pages/`). The containers were named `kbrev4-net-verify1` to `kbrev4-net-verify4` and ran with `--rm --network none`. Host runs used `sandbox-exec` with network denied.
