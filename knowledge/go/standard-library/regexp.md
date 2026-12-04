---
schema: knowledge-doc/v1
type: reference
topic: go/standard-library
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-11-30, linux/arm64 in the golang:1.27.4 image", "Regexp as a TextMarshaler/TextUnmarshaler (JSON): Go ≥ 1.21", "(?<name>re) named groups, and the invalid named capture error for (?<!…): Go ≥ 1.22", "review re-run 2026-12-02: golang:1.27.4, linux/amd64 container on an Intel i7-10750H, shared host; error texts only", "follow-up run of 2026-12-02: Windows 11 x64 native, Go 1.21.13, 1.22.0 and 1.27.4; named-group syntax only"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [go, golang, regexp, re2, regular-expressions, linear-time, submatch, replace, leftmost-first, longest, flags, unicode]
ranked-sources: true
---

# `regexp`: syntax, matching and replacing

## Summary
**TL;DR:** Go's `regexp` package accepts RE2 syntax and is guaranteed to run in time linear in the size of the input ✅[^regexp-pkg], so it has no backreferences or lookaround: `(a)\1` and `a(?=b)` fail to compile ✅[^lab]. The usual surprises are in the details: `$1x` in a replacement means the group named `1x` (empty), `\d`, `\w` and `\b` are ASCII-only, and matching is leftmost-first unless `Longest()` is called ✅[^lab] ✅[^syntax-pkg].
**Use this when:** you write or review a Go regular expression, a replacement template, or code that compiles patterns from input.
**Not this doc:** compiling once instead of per call → `go/best-practices/performance-and-memory.md` (`GB-P13`); `Must…` versus `Compile` → `go/best-practices/error-handling.md` (`GB-E6`); string functions that need no regular expression → `go/data-types/strings-bytes-and-runes.md`.

## Scope
The catalog covers the `regexp` and `regexp/syntax` behaviour a Go programmer meets most: what compiles, the `Find…` family, submatches and named groups, replacement templates, matching semantics, flags and character classes, and the linear-time guarantee. Every example ran in the `golang:1.27.4` image (Go 1.27.4, linux/arm64) ✅[^lab].

## Catalog

### What compiles

Error texts below drop Go's `error parsing regexp: ` prefix and the backticks Go puts around the offending text; for the two 3,000-level patterns they also leave out that text, which is the whole pattern ✅[^rerun].

| Pattern | Result in Go 1.27.4 | Why |
|---|---|---|
| `(a)\1` | `invalid escape sequence: \1` ✅[^lab] | No backreferences in RE2 ✅[^regexp-pkg] |
| `a(?=b)` | `invalid or unsupported Perl syntax: (?=` ✅[^lab] | No lookahead |
| `(?<!a)b` | `invalid named capture: (?<!a)b` ✅[^lab] | No lookbehind; `(?<name>re)` is a named group ✅[^syntax-pkg] since Go 1.22 ✅[^syntax-122-src]. Go 1.21.13 rejected both `(?<!a)b` and `(?<year>\d{4})` with `invalid or unsupported Perl syntax: (?<`, and Go 1.22.0 accepted the named group ✅[^followup] |
| `a{1001}` | `invalid repeat count: {1001}` ✅[^lab] | Counted repetitions above 1,000 are rejected ✅[^syntax-pkg] |
| Thousands of nested, balanced `(…)` | `expression nests too deeply` ✅[^lab] ✅[^rerun] | Nesting limit; 3,000 `(` with no `)` give `missing closing )` instead ✅[^rerun] |
| `(` with `Compile` / `MustCompile` | error `missing closing ): (` / panic whose message ends with the same text ✅[^lab] ✅[^rerun] | `MustCompile` panics on a parse error ✅[^regexp-pkg] |

### Finding

| Call on `"ann@example.com, bob@test.com"` with `(\w+)@(\w+)\.com` | Result ✅[^lab] |
|---|---|
| `FindString(s)` | `"ann@example.com"` |
| `FindAllString(s, -1)` | `["ann@example.com" "bob@test.com"]` |
| `FindAllString(s, 1)` | `["ann@example.com"]` |
| `FindStringSubmatch(s)` | `["ann@example.com" "ann" "example"]` |
| `FindAllStringSubmatchIndex(s, -1)` | `[[0 15 0 3 4 11] [17 29 17 20 21 25]]` (pairs of start and end) |
| `FindString` with no match | `""` |
| `FindStringSubmatch` with no match | `nil` |
| `MatchString("[0-9]+", "abc123def")` / `"^[0-9]+$"` | `true` / `false` (unanchored by default) |

### Named groups

| Call, pattern `(?P<year>\d{4})-(?<month>\d{2})` on `"2026-12"` (both named-group forms; `(?<month>…)` needs Go 1.22 or later) | Result ✅[^lab] |
|---|---|
| `SubexpNames()` | `["" "year" "month"]` |
| `NumSubexp()` | `2` |
| `SubexpIndex("month")` | `2` → `"12"` |
| `SubexpIndex("day")` | `-1` |

### Replacing

| Template (pattern `(\w+)@\w+\.com`) | Result ✅[^lab] | Rule |
|---|---|---|
| `ReplaceAllString(s, "$1x")` | `", "` | `$1x` means `${1x}`, a group that does not exist, so it is empty ✅[^regexp-pkg] |
| `ReplaceAllString(s, "${1}x")` | `"annx, bobx"` | Braces end the name |
| `"${month}/${year}"` on `"2026-12"` with the named-group pattern | `"12/2026"` | Names work like numbers |
| `ReplaceAllLiteralString(s, "$1")` | `"$1, $1"` | No template expansion |
| `\d+` on `"costs 5"` with `"$$$0"` | `"costs $5"` | `$$` is a literal `$`, `$0` the whole match ✅[^regexp-pkg] |
| `\d+` on `"a1 b22"` with `ReplaceAllStringFunc(…, strings.ToUpper)` | `"a1 b22"` | The function receives each match (digits have no upper case) |

### Matching semantics, flags and classes

| Case | Result ✅[^lab] | Rule |
|---|---|---|
| `a(\|b)` on `"ab"` | `"a"` | Leftmost-first: the match a backtracking search would find first ✅[^regexp-pkg] |
| The same after `re.Longest()` | `"ab"` | Leftmost-longest ✅[^regexp-pkg] |
| `a+?` on `"aaa"` | `"a"` | Non-greedy |
| `(?i)go` on `"GoLang"` | `true` | Flag `i`: case-insensitive ✅[^syntax-pkg] |
| `\d` on `"٣3"` (Arabic-Indic three, ASCII 3) | `["3"]` | `\d` is `[0-9]` (ASCII only) ✅[^syntax-pkg] |
| `\pN` on `"٣3"` | `["٣" "3"]` | Unicode number class |
| `\bcaf\b` on `"un café"` | `["caf"]`: a "word" ending inside `café` | `\b` is an ASCII word boundary, and `é` is not an ASCII word character ✅[^syntax-pkg] |
| `a.b` on `"a\nb"`, then `(?s)a.b` | `""`, then `"a\nb"` | Flag `s` lets `.` match `\n` ✅[^syntax-pkg] |
| `^\w+` on `"one\ntwo"`, then `(?m)^\w+` | `["one"]`, then `["one" "two"]` | Flag `m`: `^` and `$` at line boundaries ✅[^syntax-pkg] |
| `QuoteMeta("1.5+2*[x]")` | `1\.5\+2\*\[x\]` | Escapes metacharacters for literal use |
| `Split("a1b22c", -1)` on `[0-9]+` | `["a" "b" "c"]` | |

### Cost and safety

| Fact | Value |
|---|---|
| Time | Linear in the input size ✅[^regexp-pkg]; `(a+)+$` on 100,000 `a`s and a `!` returned `false` in 4 ms (catastrophic in backtracking engines) ✅[^lab] |
| Concurrency | A `*Regexp` is safe for concurrent use, except configuration methods such as `Longest` ✅[^regexp-pkg] |
| Invalid UTF-8 in the input | Each bad byte is treated as U+FFFD ✅[^regexp-pkg] |
| JSON | A `*Regexp` decoded from `"^v[0-9]+$"` matched; a bad pattern returned `missing closing )`; `String()` returned the source pattern ✅[^lab] |

## Lookup notes
- Write a replacement as `${1}x` whenever a group number or name is followed by a letter, digit or underscore.
- For Unicode text, use `\pL`, `\pN` and explicit classes instead of `\w`, `\d` and `\b`.
- Call `Longest()` once, before sharing the `*Regexp` between goroutines.
- Untrusted patterns are safe from exponential blow-ups, but a pattern still costs memory and compile time: limit its length before `Compile`.

## Takeaways
- Expect no backreferences or lookaround; restructure the match or post-process in Go code.
- Use `${n}` in replacement templates followed by word characters. [rule-candidate]
- Treat `\d`, `\w` and `\b` as ASCII-only.
- Call configuration methods such as `Longest` before the `*Regexp` is shared.

## Verification status
- Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-11-30. Programs, scripts and outputs: `research/go/lab-2026-11/services-stdlib/` (folders mapped in that lab's README.md). [^lab]
- Review re-run, 2026-12-02 — a new program compiling the "What compiles" patterns, run in `golang:1.27.4` (digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64) on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, shared machine. Result: `regexp.Compile("(")` returned `` error parsing regexp: missing closing ): `(` ``; `MustCompile("(")` panicked with `` regexp: Compile(`(`): error parsing regexp: missing closing ): `(` ``; 3,000 balanced `(…)` around `a` gave `expression nests too deeply: ` followed by the whole pattern in backticks; 3,000 `(` alone gave `missing closing ): ` followed by the whole pattern in backticks. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- Follow-up run on 2026-12-02 — Windows 11 x64 native, Intel i7-10750H, shared machine: one program compiled `(?P<year>\d{4})`, `(?<year>\d{4})` and `(?<!a)b` under Go 1.27.4 (official `go1.27.4.windows-amd64.zip`, SHA-256 `178ab98950ac69ab25069307dc6ade79f3816e414cce95b4da166a115cde1e7e`) and, through `GOTOOLCHAIN`, the official go1.21.13 and go1.22.0 toolchains for windows/amd64 (downloaded by the go command and checked against the Go checksum database). Program and output: `research/_audit/windows-review-2026-12-02/go-followup-lab/` (`n15`). Result: go1.21.13 → `(?P<year>…)` ok; `(?<year>…)` and `(?<!a)b` both `` error parsing regexp: invalid or unsupported Perl syntax: `(?<` ``; go1.22.0 and go1.27.4 → both named forms ok with `SubexpNames ["" "year"]`, `(?<!a)b` → `` error parsing regexp: invalid named capture: `(?<!a)b` ``. [^followup]
- [Package regexp](https://pkg.go.dev/regexp) — Go team, Go 1.27. Rank 1. Backs: Summary; Catalog (RE2 syntax, linear time, `$1x`, `$$`, leftmost-first, `Longest`, concurrency, UTF-8). [^regexp-pkg]
- [Package regexp/syntax](https://pkg.go.dev/regexp/syntax) — Go team, Go 1.27. Rank 1. Backs: Summary; Catalog (repeat limit, named groups, flags, ASCII classes, `\b`). [^syntax-pkg]
- [regexp/syntax/doc.go at go1.22.0](https://github.com/golang/go/blob/go1.22.0/src/regexp/syntax/doc.go) — Go team, 2024. Rank 1. Backs: Catalog (`(?<name>re)` listed as a "named & numbered capturing group" next to `(?P<name>re)`; the same file at [go1.21.13](https://github.com/golang/go/blob/go1.21.13/src/regexp/syntax/doc.go) lists only `(?P<name>re)`). [^syntax-122-src]

## Related
- `go/best-practices/performance-and-memory.md` — compile once (`GB-P13`).
- `go/best-practices/error-handling.md` — `MustCompile` only for constants (`GB-E6`).
- `go/data-types/strings-bytes-and-runes.md` — the `strings` package.
