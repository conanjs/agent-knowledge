# net-bp fix round 3 (knowledge/dotnet/best-practices/)

Edited files: index.md and 7 of the 8 catalogs (exceptions-and-errors.md had no finding and is unchanged). Nothing was committed.

The re-runs are recorded as a new local-artifact entry `[^rerun]` (`dotnet/lab-setup.md` — review re-run on 2026-12-02) in each changed catalog's References. Each entry names:
- the probes or code in short form and the commands;
- SDK 10.0.404 / runtime 10.0.15 on macOS 26.1 arm64 (Apple M2, outbound network blocked);
- SDK 11.0.100 / runtime 11.0.0 on linux-arm64 (`mcr.microsoft.com/dotnet/sdk:11.0`, `--network none`), where a check ran there;
- the results.

No ~/.copilot or /tmp path is cited.

Front matter in each edited catalog:
- `applies-to` gained a "re-run 2026-12-02" value;
- `last-verified` and `last-updated` are 2026-12-02;
- the Verification status lines were recounted (0 ⚠️ in every doc):

| Doc | ✅ before | ✅ after |
|---|---|---|
| api-and-type-design.md | 58 | 61 |
| async-and-tasks.md | 51 | 59 |
| naming-and-code-style.md | 60 | 67 |
| performance-strings-and-collections.md | 72 | 75 |
| secure-coding.md | 73 | 77 |
| threads-and-synchronization.md | 59 | 65 |
| testing.md | 42 | 43 |

## Applied
- **E1** CA1002 reports the property: `api-and-type-design.md:39` (catalog Evidence) and `:67`.
  - Now: CA1002 reported the property, the return type and the parameter, with the quoted message, on SDK 10.0.404 and 11.0.100.
  - Removed the false "did not report the property" sentence.
  - Re-run entry at `:180`.
- **E2** CA1714 and CA1717 are not shipped: `naming-and-code-style.md:41` (Check and Evidence cells) and `:85`.
  - Now: the SDK does not ship them (absent from AnalyzerReleases.Shipped.md and from the SDK's all-rules globalconfig files); Learn documents them as off by default; CA1711 is off by default.
  - New Rank 1 reference `[^shipped]` (dotnet/sdk AnalyzerReleases.Shipped.md) at `:182`.
- **E3** `dotnet_diagnostic` versus the `:suggestion` suffix depends on the rule:
  - `naming-and-code-style.md:47` (catalog): IDE0028's line won;
  - `:117`: IDE0028 did not need the suffix switch;
  - `:141`: IDE0028 raised in either order on 10.0.404 and also on 11.0.100, while IDE0161 and IDE0019 stayed silent;
  - `:142` Exceptions: added rules like IDE0028;
  - `:155` Takeaway rewritten;
  - `index.md:18`: "some of the template's `:suggestion` options";
  - re-run entry at `:165`.
- **E4** ReaderWriterLockSlim versus `lock` is not stable:
  - `threads-and-synchronization.md:41`: re-runs 13.3–18.1 M against 12.4–13.3 M, neither wins consistently;
  - `:97`: the original numbers kept, plus macOS re-runs (ReaderWriterLockSlim ahead) and the Linux run (behind), with ranges;
  - `:231` Takeaway: "no consistent gain … lost one run and won others".
- **G1** CA2100 reports a `DbCommand`:
  - `secure-coding.md:16`: "SQL text set through the `IDbCommand` interface";
  - `:47` Check cell: silent for `IDbCommand`, reported for `DbCommand`;
  - `:110` Check it: the quoted CA2100 message on `DbCommand`;
  - `:199`, `:208`;
  - re-run entry at `:215`, with the A/B/C test.
- **G2** named Mutex scope on Unix:
  - `threads-and-synchronization.md:68`/`:69`: "could be created … user-scoped by default from .NET 10.0.13 and .NET 11";
  - `:134` Exceptions: user scope from .NET 10.0.13, 9.0.21, 8.0.32 and 11, the `NamedWaitHandleOptions.None` / `UnsafeDefaultMutexScopeGlobal` opt-ins, and that the lab did not test exclusion between processes;
  - new Rank 1 reference `[^mutex-scope]` (Learn breaking-change page) at `:244`.
- **G3** ResolveLinkTarget is not enough on the returned path: `secure-coding.md:127`. It returned null for `root/link/secret.txt`; call it on every directory below the root.
- **G4** OrdinalIgnoreCase changes behaviour: `performance-strings-and-collections.md`
  - `:38` Practice cell: ordinal for identifiers and protocol text, culture-aware `IgnoreCase` where culture matters;
  - `:57` Prefer;
  - `:58` Why: the CA1862 behaviour-change warning;
  - `:60` Exceptions: `CurrentCultureIgnoreCase` keeps `ToLower()`'s culture behaviour, and EF Core queries throw with a `StringComparison`.
- **G5** CS-A6 counts vary with timing: `async-and-tasks.md`
  - `:16` "in that run (the counts vary…)";
  - `:21` Scope: the exception for CS-A6, with the ranges, and that CS-A3 megabytes depend on runtime and platform;
  - `:45` catalog;
  - `:134`: re-run counts (0/0/0 handled with 389, 562, 369 out of order; Linux 625 handled, 127 out of order, 7 threads).
- **G6** CA1068 special cases: `api-and-type-design.md:117`. Only optional or `ref`/`out` parameters after the token are exempt; a token followed by an ordinary parameter is reported.
- **G7** seed replay is per .NET version: `testing.md:132`.
  - "…on the same .NET version; a seeded `Random` may produce a different sequence on a different version of .NET".
  - New Rank 1 reference `[^random-seed]` (Random Class) at `:165`.
- **N1** leak size depends on runtime: `async-and-tasks.md:92`. .NET 10.0.15 gave the same 15.3/27.5 MB; .NET 11.0.0 linux-arm64 gave 7.6/13.7 MB; 0.0 MB disposed on both.
- **N2** cited source does not say "not in dotnet build": `async-and-tasks.md:181`.
  - Now: Microsoft's severity table says suggestions appear as build messages, but `dotnet build` printed neither rule even at `-v:diag`; they appeared only as SARIF `note` entries.
  - New Rank 1 reference `[^ca-severity]`.
- **N3** sub-nanosecond values: `performance-strings-and-collections.md:171`. Added the non-inlined Stopwatch re-run (Count() 1.22–1.23 ns, Count 0.96–0.97, Any() 1.44–1.59, Count > 0 1.11–1.13, differences of 0.3–0.5 ns); re-run entry at `:201`.
- **N5** `threads-and-synchronization.md:68`: "with its exception caching in mind" replaced by "only when a failure is permanent, because it keeps a faulted task; otherwise a cache that replaces a faulted task (CS-A4)".
- **N6** race outcomes vary: `threads-and-synchronization.md:47` (catalog "On macOS … the outcome varies by platform and run") and `:168` (macOS IndexOutOfRangeException; Linux runs with no loss or exception; Random stuck returning 0; "A run without errors proves nothing").
- **N7** `api-and-type-design.md:115`: added that the same 2008 FDG page prefers overloads to default arguments (not CLS-compliant), and that the sample keeps a default only for the token.

## Not applied
- **N4** (IDE0041 and plain `x == null`): the IDE0041 page overview does mention the equality operator, so "IDE0041 concerns this choice" is supported. The text is not wrong.
- **N2** in `naming-and-code-style.md:31` (term table) and `performance-strings-and-collections.md:16`: these cite the lab, which the re-run confirmed. Not wrong.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → `PASS (5 warning(s))`. All 5 warnings are pre-existing and in other topics (ai-agents, documentation, software-design); none are in dotnet/best-practices.
