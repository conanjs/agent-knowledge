---
schema: knowledge-doc/v1
type: concept
topic: dotnet/fundamentals
status: verified
applies-to: [".NET 10 (runtime 10.0.12), macOS 26.1 arm64, Release builds", "C# 14", "System.Text.RegularExpressions as shipped with .NET 10"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [dotnet, csharp, regex, regular-expressions, backtracking, redos, nonbacktracking, timeout, unicode, regexoptions, span]
ranked-sources: true
---

# Regular expressions in .NET

## Summary
**TL;DR:** `Regex` has three engines: the default interpreter, `RegexOptions.Compiled` (pattern turned into code), and `RegexOptions.NonBacktracking` (.NET 7), which guarantees time linear in the input length ✅[^best-practices] but rejects backreferences, lookarounds and a few other constructs ✅[^options]. The backtracking engines can take exponential time on nested quantifiers ✅[^backtracking]: in the lab `^(a+)+$` needed 47, 195, 734 and 2,534 ms (milliseconds) for 18, 20, 22 and 24 `a`s followed by `!`, while `NonBacktracking` rejected 10,000 of them in 24 ms ✅[^lab], and in about 1 ms in reruns; these timings vary with load and with whether the regex is the first `NonBacktracking` one in the process ✅[^rerun]. A match timeout, per regex or process-wide through `REGEX_DEFAULT_MATCH_TIMEOUT`, turns such a run into a `RegexMatchTimeoutException` ✅[^lab]. Two defaults surprise: `\d` matches any Unicode decimal digit, including `٣` and `３`, and `$` matches before a final `\n` ✅[^lab]. `EnumerateMatches` and `Count` avoided almost all the allocations of a `Matches` loop (32 and 0 bytes against 6,584 bytes) ✅[^lab].
**Use this when:** you choose a regex engine or options, validate untrusted input with a pattern, see a request hang or CPU (central processing unit) spike inside `Regex`, validate digits or line ends, or match in a hot path.
**Not this doc:** `[GeneratedRegex]` and source generation → `dotnet/metaprogramming/source-generators.md`; searching without regex (`IndexOfAny`, `SearchValues`) → `dotnet/performance/span-and-memory.md`; culture and string comparison → `dotnet/fundamentals/strings-and-text.md`; the security practice that uses this doc → `dotnet/best-practices/secure-coding.md`.

## Problem
- A sign-up form's email check makes one request use a whole processor for seconds when someone submits a long, almost-matching string.
- `^\d{4}$` accepts `٢٠٢٦` (Arabic-Indic digits), and the value later fails `int.Parse` under another culture, or slips past validation meant for ASCII (the 7-bit American Standard Code for Information Interchange) digits.
- `^[A-Z]+$` accepts `"ABC\n"`, because `$` also matches before a trailing newline.
- A service creates `new Regex(pattern)` per request and spends time parsing the same pattern again and again.
- Switching to `NonBacktracking` for safety fails at start-up with `NotSupportedException`.

## Mental model
**Analogy:** the backtracking engines are a hiker at a fork who tries every path and walks back on failure; with nested choices (`(a+)+`) the number of paths explodes, so a dead end at the very last step (`!`) is discovered only after trying all of them. `NonBacktracking` is a group that walks every path at once, step by step, so the time depends only on the length of the trail.

**Artifact** (lab, .NET 10.0.12, Release ✅[^lab]):
```csharp
new Regex("^(a+)+$").IsMatch(new string('a', 24) + "!");                 // false after 2,534 ms
new Regex("^(a+)+$", RegexOptions.None, TimeSpan.FromMilliseconds(100))
    .IsMatch(new string('a', 40) + "!");                                  // RegexMatchTimeoutException
new Regex("^(a+)+$", RegexOptions.NonBacktracking)
    .IsMatch(new string('a', 10_000) + "!");                              // false after 24 ms (about 1 ms in reruns)
```

## How it works
Four actors take part in a match:
- **The parser** — its job: turn the pattern text into a tree once, when the `Regex` is constructed.
- **The engine** — its job: run the tree against the input; one of the interpreter, the compiled engine or the non-backtracking engine.
- **The cache** — its job: keep recently used patterns of the static `Regex.IsMatch`/`Match` methods.
- **The timeout** — its job: stop a run that takes too long.

1. **Construction is the expensive part.** A `Regex` object is immutable and thread safe, so it can be created once and shared between threads ✅[^regex-api]. Static methods such as `Regex.IsMatch(input, pattern)` cache the 15 most recently used patterns by default ✅[^best-practices]; the lab printed `Regex.CacheSize` 15 ✅[^lab].
2. **Interpreted versus compiled.** Without `RegexOptions.Compiled` the pattern is interpreted; with it, the pattern is compiled to code when the object is created, which typically costs more at construction and less per match ✅[^best-practices]. On a 1,040-character text with 20 email-like matches, a `Count` took 48.2 µs (microseconds) interpreted, 23.0 µs compiled and 11.6 µs with `NonBacktracking`, after warm-up ✅[^lab].
3. **Backtracking.** On failure, the backtracking engines return to earlier choices and try others; with nested quantifiers the number of comparisons can grow exponentially ✅[^backtracking]. In the lab each extra character roughly doubled the time of `^(a+)+$` on `a…a!` (Worked example) ✅[^lab].
4. **Non-backtracking.** `RegexOptions.NonBacktracking` guarantees linear-time processing in the length of the input ✅[^best-practices]. It does not support atomic groups, backreferences, balancing groups, conditionals and lookarounds, and it can't be combined with the `RightToLeft` or `ECMAScript` options ✅[^options]. In the lab a backreference `(\w)\1` and a lookahead `foo(?=bar)` each threw `NotSupportedException` at construction ✅[^lab], and `ECMAScript | NonBacktracking` threw `ArgumentOutOfRangeException` ✅[^rerun]. .NET 11 adds `RegexOptions.AnyNewLine`, which .NET 10 does not have; it can't be combined with `NonBacktracking` either ✅[^options], and on .NET 11.0.0 that combination threw `ArgumentOutOfRangeException` ✅[^rerun]. Building its state also cost more up front, by amounts that vary between runs: 59 ms to construct and 24.5 ms for the first `Count` of the email pattern, against 8–15 ms construction for the others ✅[^lab]; in reruns 13.9–25.1 ms and 6.5–9.7 ms, against 3.1–5.2 ms ✅[^rerun].
5. **Timeouts.** A `Regex` constructed with a timeout throws `RegexMatchTimeoutException` when a match runs longer. A process-wide default can be set with `SetData("REGEX_DEFAULT_MATCH_TIMEOUT", …)`, and timeouts together with `NonBacktracking` are the documented defenses against denial-of-service input ✅[^best-practices]. Both defend against expensive input, not against a hostile pattern: the engine assumes patterns are trusted, so never use user-supplied text as a pattern; pass it through `Regex.Escape` when it must become part of one ✅[^best-practices]. In the lab, `AppContext.SetData("REGEX_DEFAULT_MATCH_TIMEOUT", 200 ms)` made a static `Regex.IsMatch` throw after 224 ms ✅[^lab]: the timeout is checked as the engine runs, so it is an approximate bound. The runtime reads this setting once, into a `static readonly` field, when the `Regex` type initializes ✅[^regex-timeout-src], so set it before the first regular expression runs; a timeout passed to a `Regex` explicitly is that instance's own value, and without either the default is `InfiniteMatchTimeout` ✅[^regex-api].
6. **Character classes are Unicode.** `\d` matches any character classified as a Unicode decimal digit; with `RegexOptions.ECMAScript` it is equivalent to `[0-9]` ✅[^char-classes].
7. **Anchors.** `$` matches at the end of the string or before a `\n` at the end; `\z` matches only at the very end ✅[^anchors].
8. **Span-based APIs (application programming interfaces).** `IsMatch` over a `ReadOnlySpan<char>`, `Count` and `EnumerateMatches` (which yields `ValueMatch` structs) avoid creating `Match` objects; in the lab a `foreach` over `Matches` allocated 6,584 B for 20 matches, `EnumerateMatches` 32 B, `Count` and `IsMatch(span)` 0 B ✅[^lab].

## Worked example
`^(a+)+$` asks for one or more groups of one or more `a`s up to the end. Against `aaaa…a!` it cannot match, but the backtracking engines only learn that after trying every way to split the `a`s into groups. Lab, Release, one-minute load average 4.3 ✅[^lab]:

| Input | Engine and setting | Result | Time |
|---|---|---|---|
| 18 `a` + `!` | backtracking (default) | `false` | 47 ms |
| 20 `a` + `!` | backtracking | `false` | 195 ms |
| 22 `a` + `!` | backtracking | `false` | 734 ms |
| 24 `a` + `!` | backtracking | `false` | 2,534 ms |
| 40 `a` + `!` | backtracking, 100 ms timeout | `RegexMatchTimeoutException` | stopped at the timeout |
| 24 `a` + `!` | `NonBacktracking` | `false` | 56 ms (includes first-use cost); in reruns 0.7–1.0 ms in the same probe, and 25–29 ms when it was the process's first `NonBacktracking` regex ✅[^rerun] |
| 10,000 `a` + `!` | `NonBacktracking` | `false` | 24 ms; 0.9–1.0 ms in reruns ✅[^rerun] |

Each two extra characters multiplied the backtracking time by 3.5 to 4.1 (47 → 195 → 734 → 2,534 ms); at that rate 40 characters, eight more such steps, would take from about 16 hours (2.5 s × 3.5⁸) to 2 days (2.5 s × 4⁸). The timeout bounds the damage; the non-backtracking engine removes it.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `^\d$` against `٣` (U+0663) and `３` (U+FF13) | `True`; with `RegexOptions.ECMAScript` or `[0-9]`, `False` ✅[^lab] | `\d` is any Unicode decimal digit ✅[^char-classes] |
| `^abc$` against `"abc\n"` | `True`; `^abc\z` gives `False` ✅[^lab] | `$` also matches before a final newline ✅[^anchors] |
| `NonBacktracking` with a backreference such as `(\w)\1`, or a lookahead `(?=…)` | `NotSupportedException` at construction ✅[^lab] | Those constructs need backtracking ✅[^options] |
| Order of constructing engines in one process | The first `Regex` built (the interpreter here) took 14.6 ms, later ones 8.0 ms (compiled) ✅[^lab]; in reruns the interpreter, still built first, took 3.1–3.5 ms and `Compiled` 4.4–5.2 ms, so the effect varies by run ✅[^rerun] | The first use pays one-time start-up work; measure each engine in its own process before comparing construction times |
| Static `Regex.IsMatch` with many different patterns | Only the 15 most recent patterns stay cached by default ✅[^best-practices] | Raise `Regex.CacheSize` or keep `Regex` instances in static fields |
| A shared `Regex` instance used from many threads | Safe ✅[^regex-api] | The object is immutable |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Interpreter (default) | Typically the cheapest to construct; every construct supported | Slowest per match here (48.2 µs) ✅[^lab]; backtracking risk |
| `RegexOptions.Compiled` | 2.1 times faster per match than the interpreter here ✅[^lab] | More work at construction ✅[^best-practices]; backtracking risk |
| `[GeneratedRegex]` | The compiled code is generated at build time (see the source-generators doc) | Pattern must be known at compile time |
| `RegexOptions.NonBacktracking` | Linear time in the input ✅[^options]; fastest per match here (11.6 µs) ✅[^lab] | No backreferences, lookarounds, atomic groups, balancing groups or conditionals; higher first-use cost |
| A match timeout | An approximate bound on any engine's worst case ✅[^best-practices]; 224 ms for a 200 ms timeout here ✅[^lab] | The caller must handle `RegexMatchTimeoutException` |

## Takeaways
- Never run a backtracking pattern over untrusted input without a timeout; prefer `NonBacktracking` when the pattern allows it, and set `REGEX_DEFAULT_MATCH_TIMEOUT` as a process-wide default before the first `Regex` is used. [rule-candidate]
- Use `[0-9]` when only ASCII digits are valid, and `\z` when nothing may follow the match. `RegexOptions.ECMAScript` also narrows `\d`, but it can't be combined with `NonBacktracking` ✅[^options] ✅[^rerun]. [rule-candidate]
- Create the `Regex` for each fixed pattern once and share it; it is immutable and thread safe ✅[^regex-api]. For patterns your code builds at run time from trusted parts, keep them in a bounded cache instead of an ever-growing one; never build one from unescaped user input ✅[^best-practices]. [rule-candidate]
- In hot paths that need only whether, how many or where matches occur, use `IsMatch`, `Count` and `EnumerateMatches` instead of looping over `Matches` ✅[^lab]; keep `Matches` where the code reads groups or captures.

## Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK (software development kit) 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, Apple M2) where every behaviour marked with this note ran on 2026-12-01: the file-based app `regex.cs` in Release (load average 4.3–4.7), and the same app with the `default-timeout` argument; outputs are quoted in each section. [^lab]
- `dotnet/lab-setup.md` — re-runs on 2026-12-02 of the same `regex.cs` with `-c Release`, on .NET SDK 10.0.404 (runtime 10.0.15, macOS 26.1 arm64, load average 4.4) and in `mcr.microsoft.com/dotnet/sdk:11.0` (runtime 11.0.0, linux/arm64, `--network none`). On .NET 10.0.15 every result, `Regex.CacheSize`, exception, match and allocation matched the lab; the .NET 11 output, read up to the `NonBacktracking` checks, matched too. Timings vary: backtracking 27, 104–105, 381–403 and 1,423–1,469 ms for 18–24 `a`s; `NonBacktracking` 0.73–1.02 ms (24 `a`s) and 0.89–1.01 ms (10,000 `a`s); construction 3.1–3.5 ms interpreted (built first), 4.4–5.2 ms compiled, 13.9–25.1 ms `NonBacktracking` with a first `Count` of 6.5–9.7 ms; the default timeout fired after 210 ms (.NET 10.0.15). A second app on .NET 10.0.15 built `^(a+)+$` with `NonBacktracking` four times in a fresh process: 25.2–28.9 ms for the first (24 `a`s), then 0.12–1.19 ms. A third app showed `RegexOptions.ECMAScript | RegexOptions.NonBacktracking` throwing `ArgumentOutOfRangeException` at construction. Later the same day: on .NET 10.0.15, `RightToLeft | NonBacktracking` also threw `ArgumentOutOfRangeException` and `Enum.TryParse<RegexOptions>("AnyNewLine")` returned `false`; on .NET 11.0.0 (the container, `--network none`) it returned `true` (value 2048), and `ECMAScript`, `RightToLeft` and `AnyNewLine`, each combined with `NonBacktracking`, threw `ArgumentOutOfRangeException`. [^rerun]
- [Regex Class](https://learn.microsoft.com/en-us/dotnet/api/system.text.regularexpressions.regex) — Microsoft, living. Rank 1. Backs: immutable and thread safe; instances can be shared between threads; without a set timeout, `InfiniteMatchTimeout` applies. [^regex-api]
- [Regex.Timeout.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Text.RegularExpressions/src/System/Text/RegularExpressions/Regex.Timeout.cs) — .NET runtime team, 2025. Rank 1. Backs: `REGEX_DEFAULT_MATCH_TIMEOUT` is read once into a `static readonly` field. [^regex-timeout-src]
- [Best practices for regular expressions in .NET](https://learn.microsoft.com/en-us/dotnet/standard/base-types/best-practices-regex) — Microsoft, living. Rank 1. Backs: the 15-pattern static cache; interpreted versus compiled cost; timeouts, the process-wide `REGEX_DEFAULT_MATCH_TIMEOUT` and `NonBacktracking` against denial of service; `NonBacktracking` guarantees linear-time processing; patterns must be trusted, these features are no security boundary against malicious patterns, and `Regex.Escape` turns user text into a literal. [^best-practices]
- [Backtracking in regular expressions](https://learn.microsoft.com/en-us/dotnet/standard/base-types/backtracking-in-regular-expressions) — Microsoft, living. Rank 1. Backs: exponential growth with nested quantifiers. [^backtracking]
- [Regular expression options](https://learn.microsoft.com/en-us/dotnet/standard/base-types/regular-expression-options) — Microsoft, living. Rank 1. Backs: `NonBacktracking` (.NET 7) does not support atomic groups, backreferences, balancing groups, conditionals and lookarounds, and can't be combined with `RightToLeft`, `ECMAScript` or (in .NET 11) `AnyNewLine`. [^options]
- [Character classes in regular expressions](https://learn.microsoft.com/en-us/dotnet/standard/base-types/character-classes-in-regular-expressions) — Microsoft, living. Rank 1. Backs: `\d` as any Unicode decimal digit; `[0-9]` with ECMAScript. [^char-classes]
- [Anchors in regular expressions](https://learn.microsoft.com/en-us/dotnet/standard/base-types/anchors-in-regular-expressions) — Microsoft, living. Rank 1. Backs: `$` before a final `\n`; `\z` only at the end. [^anchors]

## Related
- `dotnet/metaprogramming/source-generators.md` — `[GeneratedRegex]`.
- `dotnet/performance/span-and-memory.md` — `SearchValues` and span searches that need no regex.
- `dotnet/best-practices/secure-coding.md` — untrusted input and denial of service.
- `dotnet/fundamentals/strings-and-text.md` — text, culture and comparison.
