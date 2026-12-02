# Fixes applied from verify-net.md (2026-12-02)

Root: `knowledge/dotnet/`. All the evidence below comes from sources I opened or from re-runs recorded in each doc's `[^rerun]` entry. No `/tmp` paths in the docs. No git state changes.

## Applied

- **E1** → `best-practices/threads-and-synchronization.md:134`, `:244–246`, plus the `[^rerun]` entry.
  - The text still says Microsoft's breaking-change page tells readers to pass `NamedWaitHandleOptions.None`. It now also says that member does not exist: reflection on 10.0.15 and 11.0.0 found only `CurrentUserOnly` and `CurrentSessionOnly`, and `NamedWaitHandleOptions.None` fails to compile with CS0117 on SDK 10.0.404 and 11.0.100.
  - What works instead: a `NamedWaitHandleOptions` with `CurrentUserOnly = false`, or `UnsafeDefaultMutexScopeGlobal = true`.
  - New reference `[^mutex-src]`: `Mutex.Unix.cs`, release/10.0. The `[^mutex-scope]` Backs now names the page's `.None` advice as the page's.
- **E2** → `best-practices/async-and-tasks.md:181`, `:199`. A plain `dotnet build` shows neither rule at any verbosity. With `-p:ErrorLog`, both appear as `note` entries in the log file and as `info` lines at `-v:detailed`/`-v:diag`. The second build matrix is recorded in `[^rerun]`.
- **E3** → `best-practices/performance-strings-and-collections.md:171`. "Differed by 0.3–0.5 ns" became "at most about 0.6 ns (`Any()` against `Count`), `Count()` from `Count` about 0.26 ns".
- **E4** → `performance-strings-and-collections.md:60`, plus `[^rerun]`.
  - The fix is now described as CA1862's own `StringComparer.CurrentCultureIgnoreCase` (shown there for a `ToUpper()` comparison).
  - It is not identical to `ToLower() ==`. Example under en-VN: `"Å"` (A plus a combining ring) and `"å"` (å) are different after `ToLower()` but equal under `CurrentCultureIgnoreCase`. So the text says to test the change.
  - The EF Core clause is kept.
  - The tr-TR probe is recorded in `[^rerun]`. The `[^ca1862]` Backs now lists what it backs.
- **G1** → `performance-strings-and-collections.md:58`. `✅[^tolower]` added, with a new String.ToLower reference (`:203`).
- **G2** → `best-practices/api-and-type-design.md:117`. CA1068 also skips a trailing `params` array, caller-information parameters and one trailing `IProgress<T>`. Backed by the new source reference `[^ca1068-src]` (`:188`, dotnet/sdk analyzer) and by the case list recorded in `[^rerun]`.
- **G3** → `app-model/caching.md:55`. `✅[^cache-ext-src]` added, with a new reference to `MemoryCacheExtensions.cs` release/10.0 (`:134`).
- **G4** → `last-verified` set to 2026-12-02 (front matter `:7` and the Verification status line) in caching, tracing, dates, regex and io.
- **G5** → `threads-and-synchronization.md:68–69`. `Lazy<Task<T>>` keeps a faulted task because a `Lazy<T>` always returns the value it was initialized with: `✅[^lazy-init]`, new reference "Lazy Initialization". `✅[^mutex-scope]` added to the mutex cell.
- **N1** → `fundamentals/regular-expressions.md:66`. "0.9–1.2 ms" became "0.9–1.0 ms".
- **N2** → `fundamentals/dates-times-and-time-zones.md:81` and `:106`. The row now says the invariant-mode failure was seen on macOS (.NET 10.0.15) and in the Linux container (.NET 11.0.0). The macOS run is recorded in `[^rerun]`.
- **N3** → `threads-and-synchronization.md:231` now reads "lost two runs and won three". `:41` adds the Linux result: 10.9 M against 12.4 M.
- **N4** → `app-model/tracing-metrics-and-diagnostic-tools.md:60`. "Should be unique… assembly or namespace name is usually a good choice"; instrument and tag names "should follow".
- **N5** → `tracing:76`. The 1 ms default holds in multithreaded builds (`✅[^dotnet-trace]`). Builds without threads sample every 5 ms (`✅[^ep-src]`, new `ep.c` release/10.0 reference at `:144`).
- **N6** → `tracing:16`, `:59`, plus the `[^diaghandler]` Backs. `HttpHandlerDiagnosticListener` being enabled also makes `HttpClient` start an activity.
- **N7** (optional) → `best-practices/naming-and-code-style.md:85`. One clause added: the code is in Roslyn's Text.Analyzers, which lists both rules as unshipped (`✅[^text-analyzers]`, new reference at `:183`).
- **N8** → `best-practices/secure-coding.md:127`. The race now has its own sentence: a check before the open leaves a gap (`✅[^cwe367]`, new reference "CWE-367", MITRE, Rank 3, `:242`). Where users can replace links, only a folder in which no link can be created removes the risk.
- **N9** → `regular-expressions.md:92` now says "never build one from unescaped user input".
  - `:49` adds: .NET 11's `AnyNewLine` can't be combined with `NonBacktracking` either. This is backed by the options page (`✅[^options]`) and a probe: on .NET 11.0.0 the combination threw `ArgumentOutOfRangeException`; on .NET 10.0.15 the option does not exist. Both are recorded in `[^rerun]`.
  - The `[^options]` Backs now includes `AnyNewLine`.

New counts:

| File | Before | After |
|---|---|---|
| threads | 65 | 70 |
| perf | 75 | 79 |
| api | 61 | 63 |
| caching | 68 | 69 |
| tracing | 76 | 78 |
| regex | 55 | 57 |
| secure | 77 | 78 |
| naming | 67 | 68 |

Async, dates and io are unchanged. The ✅ count in every changed file matches its status line.

## Not applied

- **N10**: no doc edit; the coordinator puts the reason in the commit message.

## Validator

`PASS (5 warning(s))`. All 5 warnings are in other docs (KD-6 and DD-4).

The first run also gave a KB-16 warning on the new `[^ca1068-src]` entry. A colon right after the citation made the validator read it as a footnote definition; I rephrased the sentence and the warning went away.
