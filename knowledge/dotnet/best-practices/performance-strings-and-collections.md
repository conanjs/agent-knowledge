---
schema: knowledge-doc/v1
type: reference
topic: dotnet/best-practices
status: verified
applies-to: [".NET 10 (runtime 10.0.12, SDK 10.0.401), macOS 26.1 arm64, Apple M2", "C# 14", "BenchmarkDotNet 0.15.8, two runs on 2026-12-01 on a shared machine", "performance analyzer rules as shipped in SDK 10.0.401", "re-run 2026-12-02: SDK 10.0.404 (runtime 10.0.15) on macOS 26.1 arm64, without BenchmarkDotNet", "x64 re-run 2026-12-02: BenchmarkDotNet 0.15.8, .NET 10.0.12 (SDK 10.0.401) on an Intel Core i7-10750H, in the mcr.microsoft.com/dotnet/sdk:10.0.401 linux/amd64 container on Windows 11 (Docker Desktop WSL2 VM), two runs on a quiet machine", "Windows 11 x64 native (Smart App Control off) re-run 2026-12-03: the same BenchmarkDotNet project, .NET 10.0.12 (SDK 10.0.401), same CPU, two runs alone on a quiet machine", "M2 quiet re-run 2026-12-03: the same rebuilt BenchmarkDotNet project, BenchmarkDotNet 0.15.8, .NET 10.0.15 (SDK 10.0.404) on the same Apple M2, macOS 26.1 arm64, two runs, each class started at a one-minute load average below 2"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [dotnet, csharp, best-practices, performance, strings, stringbuilder, dictionary, hashset, linq, analyzers, benchmarkdotnet, allocations]
ranked-sources: true
---

# C# best practices: performance of strings, collections and calls

## Summary
**TL;DR:** Fifteen practices, `CS-P1` to `CS-P15`, each measured twice with BenchmarkDotNet on .NET 10, most of them tied to one of Microsoft's performance analyzer rules (code-analysis rules numbered CA18xx). Eleven pay off: for example `ToLower()` comparisons took 43–45 ns and 96 bytes where `StringComparison.OrdinalIgnoreCase` took 8–9 ns and none ✅[^lab], 10,000 `+=` appends allocated 191 MB where a `StringBuilder` allocated 87 KB ✅[^lab], and 1,000 `List.Contains` probes took 317–324 µs where a `HashSet` took 1.8–1.9 µs ✅[^lab]. Four practices record popular rewrites that measured no useful difference on .NET 10: `Contains(char)` for a one-character string, the `Count` property instead of LINQ (Language-Integrated Query)'s `Count()` or `Any()` on a `List<T>`, `MinBy` instead of `OrderBy().First()`, and concrete types instead of interfaces for local variables (CA1859) ✅[^lab]. An x64 rerun (an Intel i7-10750H, in a Linux container on Windows) confirmed every payoff, and found one difference: there the concrete-type local of CA1859 was 1.4–1.6 times faster than the interface one ✅[^x64]. Run natively on Windows on the same CPU, the suite confirmed every payoff again, mostly 10–25% faster than in the container, with hashing 35–39% faster ✅[^winnative]. Re-run with that rebuilt project on the same M2, quiet and on runtime 10.0.15, the suite confirmed every payoff and the M2's `CS-P15` result (the interface local was as fast as the concrete one); only `MinBy` moved, 21–22% faster than `OrderBy().First()` in both runs ✅[^m2quiet]. Almost all of these rules are only IDE (integrated development environment) suggestions by default, so a build never reports them ✅[^lab].
**Use this when:** you review hot code that builds strings, compares text, looks up dictionaries, checks membership, drains lists or formats bytes, or you decide which CA18xx rules to raise to warnings.
**Not this doc:** how to benchmark (warm-up, Release, BenchmarkDotNet) → `dotnet/performance/measuring-and-reducing-allocations.md`; spans and slicing instead of `Substring`/`Split` → `dotnet/performance/span-and-memory.md`; capacity hints, hash codes and collection choice → `dotnet/collections-and-linq/collections.md`; deferred execution and multiple enumeration → `dotnet/collections-and-linq/linq.md`; boxing and `Enum.HasFlag` → `dotnet/runtime/object-layout-and-boxing.md`; regular-expression engines → `dotnet/fundamentals/regular-expressions.md`; string comparison correctness and culture → `dotnet/fundamentals/strings-and-text.md`.

## Scope
Fifteen practices, `CS-P1` to `CS-P15`. The first M2 column comes from one BenchmarkDotNet 0.15.8 project on 2026-12-01 (the quiet M2 column is described below): .NET 10.0.12 (RyuJIT, the JIT (just-in-time compiler); Arm64), SDK (software development kit) 10.0.401, macOS 26.1, Apple M2 with 8 cores; Release build; a job of 3 warm-up and 10 measured iterations in one process; `[MemoryDiagnoser]` for allocated bytes per operation ✅[^lab]. The whole suite ran twice, back to back: the one-minute load average was 4.6–5.8 during the first run and 5.3–3.2 during the second, because other jobs shared the machine ✅[^lab]. Each Evidence cell gives both runs as a range. Allocated bytes were identical in both runs; times moved by up to about 2× for the slowest cases. Read the ratios and the bytes, not the absolute times. The analyzer defaults come from each rule's page.

The x64 column comes from a rebuilt copy of the project (the macOS source was not kept), run twice on 2026-12-02 with the same job: BenchmarkDotNet 0.15.8, .NET 10.0.12 (RyuJIT x86-64-v3), SDK 10.0.401, an Intel Core i7-10750H (6 cores, 12 threads, AVX2) ✅[^x64]. Each class started only when the Windows host's mean processor time was below 10% and its processor queue length below 2 over 10 seconds ✅[^x64]. Smart App Control on that host blocked locally built .NET code (a probe's apphost `.exe`, and its `.dll` with `UseAppHost=false`), so the suite ran in a Linux container and no native Windows timings were taken ✅[^x64]. Allocated bytes matched the M2's for every benchmark except `CS-P6` (248 B against 240 B) and `CS-P8` (102,136 B against 102,216 B) ✅[^x64].

The native Windows column comes from the same project and job, run twice on 2026-12-03 natively on that Windows 11 host after Smart App Control was turned off, alone on the machine, with the same quiet check before each class ✅[^winnative]. Allocated bytes equalled the container's for every benchmark. Times differed from the container's on the same CPU:
- **Faster natively, most benchmarks.** Typically 10–25%, up to 29%, for example `CS-P1` `ToLower()` 49.5–55.2 ns against 62.2–62.3 ns, and `CS-P2` `IndexOf` 76.9–80.4 ns against 107.9–108.2 ns ✅[^winnative].
- **Hashing, much faster natively.** `CS-P6`: 832–868 ns against 1,363–1,365 ns with `Create` plus `ComputeHash`, and 570–606 ns against 930–931 ns with `HashData` ✅[^winnative]. .NET hash classes call the operating system's cryptography libraries, CNG (Cryptography API: Next Generation) on Windows and OpenSSL on Linux ✅[^crossplat], so this row compares two hash implementations, not only two operating systems.
- **Slower natively, two benchmarks.** `CS-P12` `Contains` 30.3–31.9 ns against 27.9–28.8 ns, and `CS-P10` `RemoveAt(0)` 2.63–2.68 ms against 2.45–2.51 ms ✅[^winnative].
- **A smaller `CS-P15` gap.** The interface local was 1.27–1.30 times slower than the concrete one natively, against 1.46–1.50 in the container ✅[^winnative].

The quiet M2 column comes from the same rebuilt project and job, run twice on 2026-12-03 on the lab's M2 with SDK 10.0.404 and runtime 10.0.15 (10.0.12 in the first M2 column), each class started at a one-minute load average below 2 ✅[^m2quiet]. It compares like with like with the x64 and Windows columns; against the first M2 column, the source, the runtime version and the load all changed. Allocated bytes equalled the first M2 column's except in `CS-P8`, and three rows add to the comparisons above:
- **Bytes.** `CS-P6` allocated 240 B, as in the first M2 column, so the x64's 248 B does not come from the rebuilt source. `CS-P8` allocated 102,136 B for three of its forms, as on x64, and 102,216 B for `GetValueRefOrAddDefault`, as in the first M2 column ✅[^m2quiet].
- **`CS-P9` moved with the re-run.** `List.Contains` took 474–476 µs against 317–324 µs in the first M2 column, about 1.5 times, while `HashSet.Contains` stayed at 1.8 µs ✅[^m2quiet]; the source, the runtime version and the load all changed, and this pass does not separate them. The x64 and Windows columns come from the rebuilt project too, so compare that row across platforms only among those three columns.
- **`CS-P15` holds with the same source.** The interface local took 0.98 and 1.00 times the concrete local's time, where the same project gave 1.46–1.50 times in the x64 container, so the M2's "no gain" is not an artefact of the original project ✅[^m2quiet].

How to read the **Applies** column: `always` (the better form is as clear as the other: use it by default), `hot path` (only in code that runs per request, per element of a large collection or in a loop a profile points at), `large data` (only above the size the note gives), `no gain` (the lab measured no useful difference: there is no reason to rewrite code for it). In the **Check** column, `—` means that no analyzer or compiler rule finds the practice.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| ns, µs, ms | Nanosecond (a billionth of a second), microsecond (a millionth), millisecond (a thousandth) | Blinking takes about 100 ms |
| Allocated bytes | Memory requested from the garbage-collected heap per operation; every byte must later be collected | Packaging that someone must throw away |
| O(n), O(1) | Cost that grows with the size n, and cost that does not | Searching every shelf versus going to a labelled drawer |
| Ordinal comparison | Comparing strings code unit by code unit, without culture rules | Comparing two keys by their cut, not by their colour |
| B, KB, MB | Bytes, kilobytes and megabytes of allocated memory | Grams, kilograms and tonnes of packaging |

Already covered elsewhere, not repeated here: benchmarking method, `ArrayPool<T>` and `string.Create` (`dotnet/performance/measuring-and-reducing-allocations.md`); `AsSpan` and `SearchValues` (`dotnet/performance/span-and-memory.md`); `GetValueRefOrAddDefault` semantics and its "no add or remove while holding the reference" rule (`dotnet/collections-and-linq/collections.md`); `Any()` versus `Count() > 0` on lazy sequences (`dotnet/collections-and-linq/linq.md`).

## Catalog
| Id | Situation in the code | Practice | Applies | Check | Evidence, M2 (arm64), macOS | Evidence, M2 (arm64), macOS, quiet re-run with the rebuilt project | Evidence, x64 (i7-10750H), Linux container on Windows 11, Docker Desktop WSL2 VM | Evidence, Windows 11 x64 native (Smart App Control off), same CPU |
|---|---|---|---|---|---|---|---|---|
| `CS-P1` | `a.ToLower() == b.ToLower()` | `string.Equals(a, b, StringComparison.OrdinalIgnoreCase)` for identifiers and protocol text; a culture-aware `IgnoreCase` comparison where culture rules matter | always | `CA1862`, IDE suggestion | 43.0–44.6 ns, 96 B → 7.9–8.6 ns, 0 B ✅[^lab] | 40.1–41.3 ns, 96 B → 7.2 ns, 0 B ✅[^m2quiet] | 62.2–62.3 ns, 96 B → 12.4–12.5 ns, 0 B ✅[^x64] | 49.5–55.2 ns, 96 B → 9.8–10.3 ns, 0 B ✅[^winnative] |
| `CS-P2` | `s.IndexOf(prefix, StringComparison.Ordinal) == 0` | `s.StartsWith(prefix, StringComparison.Ordinal)`, keeping the same comparison | always | `CA1858`, IDE suggestion | 1,000-char string without the prefix: 90–92 ns → 0.1–0.2 ns ✅[^lab] | 88.1–88.6 ns → 0.11–0.12 ns ✅[^m2quiet] | 107.9–108.2 ns → 0.6–0.9 ns ✅[^x64] | 76.9–80.4 ns → 0.60–0.62 ns ✅[^winnative] |
| `CS-P3` | `s += part` inside a loop | `StringBuilder` | always | — | 10,000 appends: 8.0–15.3 ms and 191 MB → 11–15 µs and 87 KB ✅[^lab] | 7.68 ms and 191 MB → 10.6–10.8 µs and 87 KB ✅[^m2quiet] | 14.5–14.8 ms and 191 MB → 23–25 µs and 87 KB ✅[^x64] | 12.0–14.3 ms and 191 MB → 19 µs and 87 KB ✅[^winnative] |
| `CS-P4` | `string.Format(fmt, …)` repeated with the same run-time `fmt` | Parse once: `CompositeFormat.Parse(fmt)` | hot path | `CA1863`, off | 56–57 ns, 136 B → 36–37 ns, 88 B ✅[^lab] | 59.3–62.1 ns, 136 B → 37.6 ns, 88 B ✅[^m2quiet] | 119.7–120.9 ns, 136 B → 68.9–79.7 ns, 88 B ✅[^x64] | 102.0–106.4 ns, 136 B → 59.6–62.2 ns, 88 B ✅[^winnative] |
| `CS-P5` | `BitConverter.ToString(bytes).Replace("-", "")` | `Convert.ToHexString(bytes)` | always | `CA1872`, IDE suggestion | 32 bytes: 455–465 ns, 368 B → 14–20 ns, 152 B ✅[^lab] | 420–422 ns, 368 B → 12.5–12.7 ns, 152 B ✅[^m2quiet] | 695–698 ns, 368 B → 27–28 ns, 152 B ✅[^x64] | 607–630 ns, 368 B → 21–24 ns, 152 B ✅[^winnative] |
| `CS-P6` | `using var sha = SHA256.Create(); sha.ComputeHash(data)` | `SHA256.HashData(data)` | always | `CA1850`, IDE suggestion | 100 bytes: 278–279 ns, 240 B → 154–155 ns, 56 B ✅[^lab] | 235–264 ns, 240 B → 147–164 ns, 56 B ✅[^m2quiet] | 1,363–1,365 ns, 248 B → 930–931 ns, 56 B ✅[^x64] | 832–868 ns, 248 B → 570–606 ns, 56 B ✅[^winnative] |
| `CS-P7` | `if (d.ContainsKey(k)) x = d[k];` | `if (d.TryGetValue(k, out var x))` | always | `CA1854`, IDE suggestion | 1,000 hits: 8.8–9.6 µs → 4.7–4.8 µs ✅[^lab] | 6.6–6.7 µs → 3.6 µs ✅[^m2quiet] | 14.3–14.6 µs → 7.6–7.7 µs ✅[^x64] | 12.1–12.4 µs → 6.3–7.6 µs ✅[^winnative] |
| `CS-P8` | `if (!d.ContainsKey(k)) d.Add(k, v);`; `d[k] = d.TryGetValue(k, out var c) ? c + 1 : 1;` | `d.TryAdd(k, v)`; `CollectionsMarshal.GetValueRefOrAddDefault(d, k, out _)++` | hot path | `CA1864`, IDE suggestion | add-if-absent 31.5–32.1 → 23.2–24.7 µs; counters 32.1–36.2 → 16.4–16.5 µs ✅[^lab] | add-if-absent 24.1–24.4 → 19.5–19.8 µs; counters 26.6–27.3 → 14.7–14.8 µs ✅[^m2quiet] | add-if-absent 46.8–48.0 → 39.0–40.2 µs; counters 54.5–54.6 → 41.8–43.0 µs ✅[^x64] | add-if-absent 40.8–41.9 → 36.0–36.3 µs; counters 46.1–47.9 → 36.5–37.7 µs ✅[^winnative] |
| `CS-P9` | `list.Contains(x)` inside a loop | Build a `HashSet<T>` once, then `Contains` | large data | — | 1,000 probes into 10,000 items: 317–324 µs → 1.8–1.9 µs ✅[^lab] | 474–476 µs → 1.8 µs ✅[^m2quiet] | 472–477 µs → 4.3–4.8 µs ✅[^x64] | 432–464 µs → 3.5–3.6 µs ✅[^winnative] |
| `CS-P10` | `list.RemoveAt(0)` in a loop | `Queue<T>.Dequeue()` | large data | — | Draining 10,000 items: 2.7–3.8 ms → 24–31 µs ✅[^lab] | 2.53–2.54 ms → 21.0–21.1 µs ✅[^m2quiet] | 2.45–2.51 ms → 24.9–25.0 µs ✅[^x64] | 2.63–2.68 ms → 22.0–22.1 µs ✅[^winnative] |
| `CS-P11` | `s.Split(new[] { ',', ';' })` or another constant array per call | A `static readonly` array, or the `Split(',', ';')` overload | hot path | `CA1861`, IDE suggestion | 312 B → 280 B per call; times within noise ✅[^lab] | 312 B → 280 B; 68.0–68.3 ns → 64.9–67.9 ns ✅[^m2quiet] | 312 B → 280 B; 136–140 ns → 129–133 ns ✅[^x64] | 312 B → 280 B; 102.8–113.5 ns → 98.7–108.1 ns ✅[^winnative] |
| `CS-P12` | `s.Contains("x")` with one character; `s == ""` | Either form | no gain | `CA1847`, `CA1820` | 52.8–56.0 ns for both `Contains` forms; both empty tests under 0.2 ns ✅[^lab] | 51.6–53.3 ns for both `Contains` forms; both empty tests under 0.5 ns ✅[^m2quiet] | 27.9–28.8 ns for both `Contains` forms; both empty tests under 0.8 ns ✅[^x64] | 30.3–31.9 ns for both `Contains` forms; both empty tests under 0.9 ns ✅[^winnative] |
| `CS-P13` | `list.Count()`, `list.Any()` on a `List<T>` or array | Either form | no gain | `CA1829`, `CA1860` | All four forms under 0.5 ns, 0 B ✅[^lab] | All four forms under 0.2 ns, 0 B ✅[^m2quiet] | All four forms under 0.6 ns, 0 B ✅[^x64] | All four forms under 0.5 ns, 0 B ✅[^winnative] |
| `CS-P14` | `items.OrderBy(x => x).First()` to find the smallest | `Min()` when you need the value; `OrderBy().First()` and `MinBy` took similar time on a non-empty array in the first M2 column and on x64 (`MinBy` was 21–22% faster in the quiet M2 re-run), but differ on empty input | no gain | — | `OrderBy().First()` 9.3–11.0 µs, `MinBy` 7.3–12.2 µs, `Min()` 1.9–2.5 µs ✅[^lab] | `OrderBy().First()` 8.9–9.0 µs, `MinBy` 7.1 µs, `Min()` 1.46–1.47 µs ✅[^m2quiet] | `OrderBy().First()` 16.5–17.4 µs, `MinBy` 15.2–16.7 µs, `Min()` 0.45–0.47 µs ✅[^x64] | `OrderBy().First()` 14.8–14.9 µs, `MinBy` 14.2–14.3 µs, `Min()` 0.41 µs ✅[^winnative] |
| `CS-P15` | Local variables typed as interfaces (`IList<int> l = list;`) | On the M2, for locals like the measured loop, whichever type reads best; on x64, the concrete type in hot loops | no gain on the M2; hot path on x64 | `CA1859`, IDE suggestion | 10,000-element indexer loop: interface 6.3–6.8 µs, concrete 6.8–6.9 µs ✅[^lab] | interface 5.96 µs, concrete 5.96–6.05 µs ✅[^m2quiet] | interface 8.7–9.2 µs, concrete 5.8–6.3 µs ✅[^x64] | interface 6.8–6.9 µs, concrete 5.3–5.4 µs ✅[^winnative] |

## Lookup notes
### `CS-P1` Case-insensitive comparison without new strings
**Seen in code as:** `a.ToLower() == b.ToLower()`, `header.ToUpperInvariant() == "CONTENT-TYPE"`, `list.Any(x => x.ToLower() == key)`.
**Prefer:** `string.Equals(a, b, StringComparison.OrdinalIgnoreCase)` for identifiers, keys and protocol text; `StringComparer.OrdinalIgnoreCase` for dictionaries and sets.
**Why:** `ToLower`, `ToLowerInvariant`, `ToUpper` and `ToUpperInvariant` allocate a new string, which is unnecessary when the only purpose is a case-insensitive comparison ✅[^ca1862]. `ToLower()` uses the casing rules of the current culture ✅[^tolower], so the rewrite to an ordinal comparison can change results: CA1862 warns of subtle behaviour changes and suggests `OrdinalIgnoreCase` only when the strings need no culture-sensitive comparison ✅[^ca1862]. Which comparison is correct for which text is in `dotnet/fundamentals/strings-and-text.md`.
**Evidence:** two 37-character strings differing only in case: 43.0 ns and 96 B (run 1), 44.6 ns and 96 B (run 2) with `ToLower()`; 8.6 ns and 7.9 ns, 0 B, with `OrdinalIgnoreCase` ✅[^lab]. On x64: 62.3 ns and 62.2 ns, 96 B, with `ToLower()`; 12.4 ns and 12.5 ns, 0 B, with `OrdinalIgnoreCase` ✅[^x64].
**Exceptions:** text shown to people and compared with culture rules on purpose, where a culture-aware comparison such as `StringComparer.CurrentCultureIgnoreCase` (CA1862's own fix, there for a `ToUpper()` comparison) avoids the allocation ✅[^ca1862]. It is not identical to `ToLower() ==` either: under `en-VN`, `"A\u030A"` (A followed by a combining ring) and `"\u00E5"` (å) were different after `ToLower()` but equal under `CurrentCultureIgnoreCase` ✅[^rerun], so test the change, as CA1862's note asks ✅[^ca1862]. Also LINQ queries that EF Core translates to SQL, where `string.Equals` with a `StringComparison` throws instead of being translated, so CA1862 should be suppressed there ✅[^ca1862].
**Check it:** `CA1862` is enabled only as an IDE suggestion in .NET 10 ✅[^ca1862].

### `CS-P2` Prefix tests use `StartsWith`
**Seen in code as:** `if (path.IndexOf("/api", StringComparison.Ordinal) == 0)`, or `if (path.IndexOf("/api") == 0)`.
**Prefer:** `path.StartsWith("/api", StringComparison.Ordinal)`, with the same `StringComparison` as the `IndexOf` it replaces.
**Why:** `IndexOf` searches the whole string, while `StartsWith` only compares the start ✅[^ca1858]. `IndexOf(string)` without a comparison argument uses the current culture, so first decide which comparison the check needs (`dotnet/fundamentals/strings-and-text.md`): under `en-US`, `"Åb".IndexOf("A\u030A") == 0` (a precomposed Å against A plus a combining ring) was `True`, while the ordinal `IndexOf` and `StartsWith` returned `False` ✅[^lab].
**Evidence:** a 1,000-character string that does not contain the prefix: `IndexOf(…, Ordinal) == 0` took 92.3 ns and 90.2 ns, `StartsWith(…, Ordinal)` 0.1 ns and 0.2 ns ✅[^lab]; on x64, 107.9 ns and 108.2 ns against 0.6 ns and 0.9 ns ✅[^x64]. The gap grows with the string length, because only `IndexOf` reads it all.
**Exceptions:** none once both calls use the same comparison.
**Check it:** `CA1858`, an IDE suggestion in .NET 10 ✅[^ca1858].

### `CS-P3` Strings built in loops use `StringBuilder`
**Seen in code as:** `foreach (var line in lines) report += line + "\n";`.
**Prefer:**
```csharp
var sb = new StringBuilder();
foreach (var line in lines) sb.Append(line).Append('\n');
string report = sb.ToString();
```
**Why:** strings are immutable, so each `+=` copies everything built so far; the mechanism and `StringBuilder`'s growth are in `dotnet/fundamentals/strings-and-text.md`, How it works 13.
**Evidence:** appending `"ab"` N times:

| N | `+=` time, M2 | `+=` allocated | `StringBuilder` time, M2 | `StringBuilder` allocated | `+=` time, x64 (i7-10750H), Linux container on Windows 11, Docker Desktop WSL2 VM | `StringBuilder` time, x64 (same) |
|---|---|---|---|---|---|---|
| 100 | 1.5 µs | 22.2 KB | 0.19–0.20 µs | 1.3 KB | 2.4–2.5 µs | 0.36–0.39 µs |
| 1,000 | 106–121 µs | 1,980 KB | 1.3–1.5 µs | 8.5 KB | 150–151 µs | 2.6–2.7 µs |
| 10,000 | 8.0–15.3 ms | 195,586 KB | 11–15 µs | 87 KB | 14.5–14.8 ms | 23–25 µs |

The `+=` cost grows with the square of N: ten times the appends cost 70 to 127 times the time (106–121 µs over 1.5 µs; 8.0–15.3 ms over 106–121 µs) ✅[^lab]; on x64, 61 to 99 times, with the same allocated bytes ✅[^x64]. Natively on Windows the `+=` times were 1.8–2.0 µs, 119–143 µs and 12.0–14.3 ms for N = 100, 1,000 and 10,000, and the `StringBuilder` times 0.30 µs, 2.1–2.2 µs and 19 µs: 65 to 100 times per tenfold N ✅[^winnative]. On the quiet M2 re-run with the rebuilt project they were 1.43–1.55 µs, 91.4–92.9 µs and 7.68 ms, and 0.18 µs, 1.23–1.24 µs and 10.6–10.8 µs, with the same allocated bytes as the table: 60 to 84 times per tenfold N ✅[^m2quiet].
**Exceptions:** a fixed, small number of pieces joined once (`a + b + c`, or an interpolated string), where no loop repeats the copying.
**Check it:** search loops for `+=` on a `string` variable.

### `CS-P4` A run-time format string is parsed once
**Seen in code as:** `string.Format(CultureInfo.InvariantCulture, template, a, b, c)` in a loop, where `template` comes from configuration or resources.
**Prefer:**
```csharp
private static readonly CompositeFormat s_template = CompositeFormat.Parse(Resources.OrderShipped);
string text = string.Format(CultureInfo.InvariantCulture, s_template, id, city, day);
```
**Why:** parsing a format string at run time is expensive; a `CompositeFormat` instance parses it once and is reused ✅[^ca1863].
**Evidence:** a three-placeholder template: `string.Format` 56.3–57.1 ns and 136 B; with a cached `CompositeFormat` 36.3–37.1 ns and 88 B ✅[^lab]. On x64: 120.9 ns and 119.7 ns, 136 B, against 79.7 ns and 68.9 ns, 88 B ✅[^x64].
**Exceptions:** format strings known at compile time, which string interpolation already handles efficiently.
**Check it:** `CA1863` is not enabled by default in .NET 10 ✅[^ca1863].

### `CS-P5` Bytes become hex with `Convert.ToHexString`
**Seen in code as:** `BitConverter.ToString(hash).Replace("-", "")`, `.ToLowerInvariant()` appended.
**Prefer:** `Convert.ToHexString(hash)`, or `Convert.ToHexStringLower(hash)` for lower case.
**Why:** both are more efficient and allocate less than call chains built on `BitConverter.ToString` ✅[^ca1872].
**Evidence:** 32 bytes: 465.4 ns and 455.5 ns, 368 B, for `BitConverter.ToString().Replace`; 19.8 ns and 13.8 ns, 152 B, for `Convert.ToHexString` ✅[^lab]. On x64: 694.7 ns and 698.1 ns against 27.8 ns and 27.3 ns, with the same bytes ✅[^x64].
**Exceptions:** output that must keep the dashes.
**Check it:** `CA1872`, an IDE suggestion in .NET 10 ✅[^ca1872].

### `CS-P6` One-shot hashes use the static `HashData`
**Seen in code as:** `using var sha = SHA256.Create(); var h = sha.ComputeHash(data);`.
**Prefer:** `byte[] h = SHA256.HashData(data);` (static `HashData` methods exist since .NET 5 ✅[^ca1850]).
**Evidence:** 100 bytes: 279.4 ns and 277.6 ns, 240 B, with `Create` plus `ComputeHash`; 155.4 ns and 154.2 ns, 56 B, with `HashData` ✅[^lab]. On x64, in the Linux container: 1,365.4 ns and 1,362.7 ns, 248 B, against 931.2 ns and 929.5 ns, 56 B ✅[^x64]. Natively on Windows, same CPU: 868.0 ns and 831.7 ns, 248 B, against 605.6 ns and 570.5 ns, 56 B ✅[^winnative]; the gain from `HashData` held on both, while the absolute times depend on the operating system's hash library (Scope) ✅[^crossplat].
**Exceptions:** incremental hashing of a stream in pieces (`IncrementalHash`).
**Check it:** `CA1850`, an IDE suggestion in .NET 10 ✅[^ca1850].

### `CS-P7` One lookup with `TryGetValue`
**Seen in code as:** `if (cache.ContainsKey(id)) return cache[id];`.
**Prefer:** `if (cache.TryGetValue(id, out var value)) return value;`.
**Why:** the indexer already checks for the key, so `ContainsKey` plus the indexer performs two lookups where one is needed ✅[^ca1854].
**Evidence:** 1,000 hits in a 1,000-entry `Dictionary<string,int>`: 8.8–9.6 µs with `ContainsKey` plus the indexer, 4.7–4.8 µs with `TryGetValue` ✅[^lab]; on x64, 14.6 µs and 14.3 µs against 7.6 µs and 7.7 µs ✅[^x64].
**Exceptions:** none.
**Check it:** `CA1854`, an IDE suggestion in .NET 10 ✅[^ca1854].

### `CS-P8` Add-or-update in one lookup
**Seen in code as:** `if (!d.ContainsKey(k)) d.Add(k, v);`; `counts[w] = counts.TryGetValue(w, out var c) ? c + 1 : 1;`.
**Prefer:** `d.TryAdd(k, v);` and, for counters in hot code, `CollectionsMarshal.GetValueRefOrAddDefault(counts, w, out _)++;` (its safety rule is in `dotnet/collections-and-linq/collections.md`).
**Why:** `ContainsKey` and `Add` both perform a lookup, and `Add` also throws if the key exists ✅[^ca1864].
**Evidence:** 2,000 add-if-absent calls on 1,000 keys: 31.5–32.1 µs with `ContainsKey` plus `Add`, 23.2–24.7 µs with `TryAdd`. 2,000 counter updates: 32.1–36.2 µs with `TryGetValue` plus the indexer, 16.4–16.5 µs with `GetValueRefOrAddDefault`; all four allocated the same 102,216 B for the dictionary itself ✅[^lab]. On x64: 48.0 µs and 46.8 µs against 40.2 µs and 39.0 µs; 54.5 µs and 54.6 µs against 43.0 µs and 41.8 µs; 102,136 B each ✅[^x64].
**Exceptions:** code where `Add` throwing on a duplicate is the intended check.
**Check it:** `CA1864`, an IDE suggestion in .NET 10 ✅[^ca1864].

### `CS-P9` Repeated membership tests use a set
**Seen in code as:** `orders.Where(o => allowedIds.Contains(o.CustomerId))` with `allowedIds` a `List<int>`.
**Prefer:** `var allowed = allowedIds.ToHashSet();` once, then `allowed.Contains(id)`.
**Why:** `List<T>.Contains` is a linear search, O(n) ✅[^list-contains]; `HashSet<T>.Contains` is O(1) ✅[^hashset-contains].
**Evidence:** 1,000 probes into 10,000 integers: 316.6–323.8 µs with `List<int>.Contains`, 1.8–1.9 µs with `HashSet<int>.Contains` ✅[^lab]; on x64, 471.9 µs and 476.6 µs against 4.3 µs and 4.8 µs ✅[^x64].
**Exceptions:** a handful of items or a single test, where building the set costs more than it saves.
**Check it:** look for `Contains` calls on a `List` inside a loop or a LINQ predicate.

### `CS-P10` Queues are not drained from the front of a list
**Seen in code as:** `while (pending.Count > 0) { var x = pending[0]; pending.RemoveAt(0); … }`.
**Prefer:** `var queue = new Queue<T>(items); while (queue.TryDequeue(out var x)) { … }`.
**Why:** `List<T>.RemoveAt(index)` is O(n − index), so removing at 0 shifts every remaining element ✅[^list-removeat]; `Queue<T>.Dequeue` is O(1) ✅[^queue-dequeue].
**Evidence:** draining 10,000 integers: 2.7–3.8 ms with `RemoveAt(0)`, 24–31 µs with `Dequeue`, the same 40 KB allocated for the copy ✅[^lab]; on x64, 2.51 ms and 2.45 ms against 25.0 µs and 24.9 µs ✅[^x64].
**Exceptions:** short lists.
**Check it:** search for `RemoveAt(0)` and `Insert(0,`.

### `CS-P11` Constant arrays are not rebuilt on every call
**Seen in code as:** `line.Split(new[] { ',', ';' })`, `text.Trim(new[] { ' ', '\t' })` in a method that runs often.
**Prefer:** `private static readonly char[] s_separators = [',', ';'];` and `line.Split(s_separators)`, or `line.Split(',', ';')`, which allocated no extra array in the lab; `String.Split` has a `ReadOnlySpan<char>` separator overload ✅[^split-span].
**Why:** a constant array passed as an argument is created again on every call; a `static readonly` field avoids that when the callee does not change the array ✅[^ca1861].
**Evidence:** `Split` of a 15-character line: 312 B per call with `new[] { ',', ';' }`, 280 B with the static array and with `Split(',', ';')`; the 32 B difference is the array, and the three times overlapped (67–88 ns) across the runs ✅[^lab]. On x64, with the same bytes, the `new[]` form was 4–7 ns slower in both runs: 139.9 ns and 136.0 ns, against 129.2–133.1 ns for the other two ✅[^x64].
**Exceptions:** code that runs rarely.
**Check it:** `CA1861`, an IDE suggestion in .NET 10 ✅[^ca1861].

### `CS-P12` Single-character and empty-string tests: no rewrite needed
**Seen in code as:** review comments or rules asking to change `s.Contains("x")` to `s.Contains('x')`, or `s == ""` to `s.Length == 0`, for speed.
**Prefer:** either; choose by clarity. `string.IsNullOrEmpty(s)` still matters when `s` may be null.
**Why:** CA1847 says the `char` overload of `Contains` performs better, and CA1820 that `Length` or `IsNullOrEmpty` are faster than `Equals` ✅[^ca1847] ✅[^ca1820].
**Evidence:** on a 1,000-character string without the character: `Contains("y")` 53.4–56.0 ns, `Contains('y')` 52.8–52.9 ns; `s == ""` 0.11 ns and `s.Length == 0` below the measurable minimum, in both runs ✅[^lab]. On x64: `Contains("y")` 28.8 ns and 28.2 ns, `Contains('y')` 28.3 ns and 27.9 ns; `s == ""` 0.73 ns and 0.68 ns, `s.Length == 0` 0.03 ns and 0.02 ns ✅[^x64]. These are differences of nanoseconds or less.
**Exceptions:** a string that may be null: `s.Length == 0` threw `NullReferenceException` for a null `s`, where `s == ""` returned `False` and `string.IsNullOrEmpty(s)` returned `True` ✅[^lab]; the two empty tests are interchangeable only when `s` cannot be null.
**Check it:** keep `CA1847` and `CA1820` off unless a profile points at these lines.

### `CS-P13` `Count()` and `Any()` on materialized collections: no rewrite needed
**Seen in code as:** `if (orders.Count() > 0)` or `orders.Any()` where `orders` is a `List<T>` or an array, flagged for replacement by `Count`/`Length`.
**Prefer:** either on a `List<T>` or array; on a lazy `IEnumerable<T>`, the rules in `dotnet/collections-and-linq/linq.md` apply.
**Why:** when the source implements `ICollection<T>`, `Enumerable.Count` uses that implementation to get the count instead of enumerating ✅[^enumerable-count].
**Evidence:** on a 10,000-element `List<int>`: `Count()` 0.00–0.14 ns, `Count` 0.00 ns, `Any()` 0.10–0.40 ns, `Count > 0` 0.00–0.01 ns, all with 0 B allocated ✅[^lab]; on x64, `Count()` 0.38 ns in both runs, `Count` 0.01–0.03 ns, `Any()` 0.51–0.59 ns, `Count > 0` 0.01–0.04 ns, 0 B ✅[^x64]. These sub-nanosecond values are not per-call costs: a Stopwatch loop that called each form through a non-inlined method 200 million times measured, after a warm-up round, `Count()` 1.22–1.23 ns, `Count` 0.96–0.97 ns, `Any()` 1.44–1.59 ns and `Count > 0` 1.11–1.13 ns including the call, so the forms differed by at most about 0.6 ns per call (`Any()` against `Count`), and `Count()` from `Count` by about 0.26 ns ✅[^rerun].
**Exceptions:** sequences that are not collections, where `Count()` enumerates everything.
**Check it:** `CA1829` and `CA1860` are IDE suggestions in .NET 10 ✅[^ca1829] ✅[^ca1860]; treat them as style.

### `CS-P14` Finding the smallest value
**Seen in code as:** `items.OrderBy(x => x.Price).First()`, rewritten to `MinBy(x => x.Price)` "for speed".
**Prefer:** `Min()` (or `Max()`) when you need the value itself; `MinBy` for readability when you need the element; no speed reason to rewrite `OrderBy().First()` (`Min()` was 2.9–39 times faster than either in every column, a far larger gap than the one between them ✅[^lab] ✅[^x64] ✅[^winnative] ✅[^m2quiet]).
**Evidence:** 10,000 random integers in an array: `OrderBy(x => x).First()` 11.0 µs and 9.3 µs (88 B), `MinBy(x => x)` 12.2 µs and 7.3 µs (0 B), `Min()` 1.9 µs and 2.5 µs (0 B). `MinBy` was slower than `OrderBy().First()` in one run and faster in the other; `Min()` was 2.9–6.5 times faster than either (for example 11.0 µs ÷ 1.9 µs and 7.3 µs ÷ 2.5 µs) ✅[^lab]. On x64: `OrderBy(x => x).First()` 17.4 µs and 16.5 µs (88 B), `MinBy(x => x)` 16.7 µs and 15.2 µs (0 B), `Min()` 0.47 µs and 0.45 µs (0 B); `MinBy` was 4–8% faster than `OrderBy().First()` in both runs, and `Min()` 33–39 times faster than either ✅[^x64]. On the quiet M2 re-run with the rebuilt project: `OrderBy(x => x).First()` 9.0 µs and 8.9 µs (88 B), `MinBy(x => x)` 7.1 µs in both runs (0 B), `Min()` 1.47 µs and 1.46 µs (0 B); `MinBy` was 21–22% faster than `OrderBy().First()` in both runs, so the first M2 column's "slower in one run" did not recur, and `Min()` was 4.8–6.1 times faster than either ✅[^m2quiet].
**Exceptions:** empty input: `OrderBy().First()` threw `InvalidOperationException` for an empty `int[]` and an empty `string[]`, while `MinBy` threw for the `int[]` and returned `null` for the `string[]` ✅[^lab]; and `OrderBy().First()` allocated 88 B per call where `MinBy` allocated none (Evidence). Other element types and sizes were not timed.
**Check it:** benchmark your own types before switching, and keep the empty-input behaviour your callers expect.

### `CS-P15` Concrete versus interface types for locals: no gain on the M2, a gain on x64
**Seen in code as:** CA1859 suggesting `List<int>` instead of `IList<int>` for a local, field or return type that only ever holds a `List<int>`.
**Prefer:** for local variables like the one measured, whichever reads best on arm64 like the M2; in hot loops that run on x64, the concrete type, which was 1.4–1.6 times faster there in a Linux container ✅[^x64] and 1.3 times natively on Windows ✅[^winnative]. For fields, parameters and return types, which this lab did not measure, measure before deciding.
**Why:** CA1859 says concrete types let the compiler generate better code by avoiding virtual or interface dispatch ✅[^ca1859]; on .NET 10, tiered compilation with Dynamic PGO (profile-guided optimization) can remove much of that cost at run time (`dotnet/runtime/jit-tiering-and-aot.md`).
**Evidence:** summing a 10,000-element `List<int>` through its indexer: 6.3 µs and 6.8 µs through an `IList<int>` local, 6.9 µs and 6.8 µs through a `List<int>` local ✅[^lab]. On x64: 9.2 µs and 8.7 µs through the `IList<int>` local, 6.3 µs and 5.8 µs through the `List<int>` local, so the interface local was 1.46 and 1.50 times slower in the two runs ✅[^x64]. Natively on Windows, same CPU: 6.8 µs and 6.9 µs through the `IList<int>` local, 5.4 µs and 5.3 µs through the `List<int>` local, 1.27 and 1.30 times ✅[^winnative]. On the quiet M2 re-run of that same project: 5.96 µs in both runs through the `IList<int>` local, 6.05 µs and 5.96 µs through the `List<int>` local, 0.98 and 1.00 times ✅[^m2quiet]. Why the machines differ was not investigated.
**Exceptions:** fields, parameters and return types, Native AOT (ahead-of-time) builds, and code where a profile shows interface dispatch, none of which this lab measured.
**Check it:** `CA1859`, an IDE suggestion in .NET 10 ✅[^ca1859].

## Takeaways
- Raise CA1862, CA1858, CA1872, CA1850, CA1854 and CA1864 to warnings: each paid off in the lab, on the M2 and on x64, and in .NET 10 each is only an IDE suggestion ✅[^lab] ✅[^x64]. [rule-candidate]
- Use a `StringBuilder` when a loop appends more than a handful of pieces; 10,000 `+=` appends allocated 191 MB, and even 100 allocated 22.2 KB against 1.3 KB ✅[^lab]. [rule-candidate]
- Use a `HashSet<T>` for repeated membership tests and a `Queue<T>` for first-in first-out work over more than a handful of items ✅[^lab]. [rule-candidate]
- Do not rewrite for speed alone: `Contains(char)`, `Count` versus `Count()`/`Any()` on lists and `MinBy` for `OrderBy().First()` (they differ on empty input) measured no useful difference on .NET 10, on either machine ✅[^lab] ✅[^x64]; the one exception is the quiet M2 re-run, where `MinBy` was 21–22% faster than `OrderBy().First()` in both runs ✅[^m2quiet]. CA1859 on local variables measured none on the M2 ✅[^lab], but on x64 the concrete local was 1.4–1.6 times faster in a hot loop ✅[^x64].

## Verification status
- Verified: 174 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, Apple M2, 8 cores) where every measurement marked with this note ran on 2026-12-01: a BenchmarkDotNet 0.15.8 project (restored into a lab `NUGET_PACKAGES` folder) with the classes `Strings`, `Concat`, `Lookups` and `Sequences`, plus the file-based probe `review-probe.cs` for the culture, empty-input and null checks, job warm-up 3, iterations 10, launch 1, `[MemoryDiagnoser]`; the suite ran twice, with load averages 4.6–5.8 and 5.3–3.2; both runs' values are quoted in each note. [^lab]
- `dotnet/lab-setup.md` — review re-run on 2026-12-02 on .NET SDK 10.0.404 (runtime 10.0.15, macOS 26.1 arm64, Apple M2, outbound network blocked, load average 4–9): `review-probe.cs` reproduced the culture, empty-input and null results; a file-based app built with `dotnet run -c Release` timed `l.Count()`, `l.Count`, `l.Any()` and `l.Count > 0` on 64 `List<int>` instances of about 10,000 items, each form called through a `[MethodImpl(MethodImplOptions.NoInlining)]` method 200,000,000 times per round with `Stopwatch`, three rounds (the first one warm-up). The BenchmarkDotNet suite itself was not re-run. A file-based app on the same runtime compared `"A\u030A"` with `"\u00E5"` under the machine's `en-VN` culture: `ToLower() ==` `False`, `CurrentCultureIgnoreCase` `True`, `OrdinalIgnoreCase` `False`; and `"I"` with `"i"` under `tr-TR`: `ToLower() ==` `False`, `CurrentCultureIgnoreCase` `False`, `OrdinalIgnoreCase` `True`. [^rerun]
- `dotnet/lab-setup.md` Step 13 method — x64 re-run on 2026-12-02 on an Intel Core i7-10750H laptop (Comet Lake, 6 cores and 12 threads, AVX2, no AVX-512) on AC power, Windows 11 Pro build 26300, power plan "Performance". Smart App Control blocked the locally built probe natively there, both its apphost `.exe` and, with `UseAppHost=false`, its `.dll` (`FileLoadException`, 0x800711C7), so native Windows timings were not taken. The macOS project was not kept, so a BenchmarkDotNet 0.15.8 project with the same classes (`Strings`, `Concat`, `Lookups`, `Sequences`) and the same job (warm-up 3, iterations 10, launch 1, `[MemoryDiagnoser]`, the user's power plan) was rebuilt from this doc's Evidence text, with inputs chosen to match the M2's allocated bytes. It ran in the `mcr.microsoft.com/dotnet/sdk:10.0.401` linux/amd64 container (.NET 10.0.12, RyuJIT x86-64-v3, Ubuntu 24.04.5) in Docker Desktop 29.9.2's WSL2 VM (12 virtual CPUs), with `--network none`, one container per class, twice. Each class started only when the host's mean `\Processor(_Total)\% Processor Time` was below 10% and its mean `\System\Processor Queue Length` below 2 over 10 one-second `Get-Counter` samples; the passing checks read 6.2–9.1% and 0–0.1, and the container's 1-minute load average was 0.43–0.96. Both runs' values are quoted in each note. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-timing/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-timing/README.md) (`results/phase2-20261202-182817/` in its `out.tar.gz`). [^x64]
- `dotnet/lab-setup.md` Windows section (Steps 20–22), native timing pass on 2026-12-03, 00:45–01:23 UTC+7, run alone on the machine by `run-phase2-native.ps1`: the same laptop, Windows 11 Pro build 26300 (BenchmarkDotNet reported `Windows 11 (10.0.26300.9974)`), on AC power, power plan "Performance", Smart App Control off, labelled "Windows 11 x64 native (Smart App Control off)". The container project's sources, copied and built natively with SDK 10.0.401 (packages restored from nuget.org into a separate lab folder), ran with `dotnet bin\Release\net10.0\Bench.dll --filter *<class>*` on .NET 10.0.12 (RyuJIT x86-64-v3), the same job, one process per class, twice. Each class started only after the same quiet check as the container run; the passing checks read 6.1–9.2% and 0–0.2. Both runs' values are quoted. A bug in that pass's driver left each `DOTNET_*` variable it had set before (`DOTNET_ReadyToRun`, `DOTNET_EnableHWIntrinsic`, `DOTNET_EnableAVX2`) defined as an empty string, and the benchmark processes inherited them. A clean re-run of the suite with the fixed driver, the same night at 02:20–02:50 with every variable unset and the same quiet check (6.4–9.9%, 0–0.3), matched: the same allocated bytes, and times within the spread of the two passes, for example `HashData` 578–587 ns, `Create` plus `ComputeHash` 851–868 ns, `Contains` 30.4–31.4 ns, `RemoveAt(0)` 2.70–2.71 ms, and the `CS-P15` interface local 1.29–1.31 times slower; every comparison above holds for it. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-timing/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-timing/README.md) (`results/phase2-native-20261203-004557/` in its `out.tar.gz`). [^winnative]
- `research/dotnet/m2-timing-2026-12-03/` — quiet M2 timing pass on 2026-12-03, BenchmarkDotNet classes at 21:19–21:51 UTC+7, run alone on the machine with OrbStack and every container stopped: the lab's Apple M2 (8 cores, 16 GiB), macOS 26.1 (25B78), on AC power, labelled "quiet re-run with the rebuilt project". The BenchmarkDotNet project of the x64 and native Windows entries above (sources in `research/dotnet/windows-lab-2026-12-02/dotnet-timing/bdn-native/`; the original macOS project of the first M2 column was not kept), built with SDK 10.0.404 offline against BenchmarkDotNet 0.15.8 from the local NuGet cache, ran with `dotnet bin/Release/net10.0/Bench.dll --filter *<class>*` on .NET 10.0.15 (Arm64 RyuJIT armv8.0-a), the same job (warm-up 3, iterations 10, launch 1, `[MemoryDiagnoser]`), one process per class, twice. Each class started only once the one-minute load average was below 2 (`quiet.sh`, `LOAD_LIMIT=2.0`): all eight gates were reached, at loads 1.82–1.98, and the readings taken when each class finished were 2.14–2.96. Both runs' values are quoted; the reports are `bdn-<class>-<n>/results/*-report-github.md` in that folder's `out.tar.gz`. [^m2quiet]
- [CA1862: Use the 'StringComparison' method overloads to perform case-insensitive string comparisons](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1862) — Microsoft, living. Rank 1. Backs: `ToLower`/`ToUpper` allocate; an IDE suggestion by default in .NET 10; `StringComparison` overloads may change behaviour subtly, `OrdinalIgnoreCase` when no culture-sensitive comparison is needed; the `StringComparer.CurrentCultureIgnoreCase` example; suppress for EF Core queries. [^ca1862]
- [String.ToLower Method](https://learn.microsoft.com/en-us/dotnet/api/system.string.tolower) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-P1` (`ToLower()` takes into account the casing rules of the current culture). [^tolower]
- [CA1858: Use StartsWith instead of IndexOf](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1858) — Microsoft, living. Rank 1. Backs: `IndexOf` searches the whole string; an IDE suggestion by default. [^ca1858]
- [CA1863: Use 'CompositeFormat'](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1863) — Microsoft, living. Rank 1. Backs: parsing format strings at run time is expensive; not enabled by default. [^ca1863]
- [CA1872: Prefer 'Convert.ToHexString' and 'Convert.ToHexStringLower' over call chains based on 'BitConverter.ToString'](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1872) — Microsoft, living. Rank 1. Backs: more efficient and allocation-friendly; an IDE suggestion by default. [^ca1872]
- [CA1850: Prefer static HashData method over ComputeHash](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1850) — Microsoft, living. Rank 1. Backs: static `HashData` since .NET 5; an IDE suggestion by default. [^ca1850]
- [CA1854: Prefer the 'IDictionary.TryGetValue(TKey, out TValue)' method](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1854) — Microsoft, living. Rank 1. Backs: two lookups where one is needed; an IDE suggestion by default. [^ca1854]
- [CA1864: Prefer the 'Dictionary.TryAdd(TKey, TValue)' method](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1864) — Microsoft, living. Rank 1. Backs: `ContainsKey` and `Add` both look up; `Add` throws on duplicates; an IDE suggestion by default. [^ca1864]
- [CA1861: Avoid constant arrays as arguments](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1861) — Microsoft, living. Rank 1. Backs: a new array on every call; `static readonly` fields; an IDE suggestion by default. [^ca1861]
- [CA1847: Use char literal for a single character lookup](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1847) — Microsoft, living. Rank 1. Backs: the rule's performance claim. [^ca1847]
- [CA1820: Test for empty strings using string length](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1820) — Microsoft, living. Rank 1. Backs: the rule's performance claim. [^ca1820]
- [CA1829: Use Length/Count property instead of Enumerable.Count method](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1829) — Microsoft, living. Rank 1. Backs: an IDE suggestion by default in .NET 10. [^ca1829]
- [CA1860: Avoid using 'Enumerable.Any()' extension method](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1860) — Microsoft, living. Rank 1. Backs: an IDE suggestion by default in .NET 10. [^ca1860]
- [CA1859: Use concrete types when possible for improved performance](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1859) — Microsoft, living. Rank 1. Backs: concrete types reduce virtual or interface dispatch; an IDE suggestion by default. [^ca1859]
- [Cross-platform cryptography](https://learn.microsoft.com/en-us/dotnet/standard/security/cross-platform-cryptography) — Microsoft, updated 2026-11-25. Rank 1. Backs: hash classes defer to the operating system's libraries; Windows CNG and Linux OpenSSL. [^crossplat]
- [List&lt;T&gt;.Contains(T) Method](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.list-1.contains) — Microsoft, living. Rank 1. Backs: linear search, O(n). [^list-contains]
- [HashSet&lt;T&gt;.Contains(T) Method](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.hashset-1.contains) — Microsoft, living. Rank 1. Backs: O(1). [^hashset-contains]
- [List&lt;T&gt;.RemoveAt(Int32) Method](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.list-1.removeat) — Microsoft, living. Rank 1. Backs: O(Count − index). [^list-removeat]
- [Queue&lt;T&gt;.Dequeue Method](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.queue-1.dequeue) — Microsoft, living. Rank 1. Backs: O(1). [^queue-dequeue]
- [String.Split Method](https://learn.microsoft.com/en-us/dotnet/api/system.string.split) — Microsoft, living. Rank 1. Backs: the `Split(ReadOnlySpan<char>)` overload. [^split-span]
- [Enumerable.Count Method](https://learn.microsoft.com/en-us/dotnet/api/system.linq.enumerable.count) — Microsoft, living. Rank 1. Backs: `ICollection<T>` sources are counted through their own implementation. [^enumerable-count]

## Related
- `dotnet/performance/measuring-and-reducing-allocations.md` — how to measure before and after.
- `dotnet/collections-and-linq/collections.md` and `dotnet/collections-and-linq/linq.md` — the collections and operators measured here.
- `dotnet/fundamentals/strings-and-text.md` — string correctness before string speed.
- `performance/code-review/problem-classes-language-runtimes.md` — the same kinds of costs across languages, for code review.
