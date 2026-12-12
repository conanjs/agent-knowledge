---
schema: knowledge-doc/v1
type: reference
topic: go/tooling
status: verified
applies-to: ["Go ≥ 1.19 (go/doc/comment syntax and gofmt comment reformatting)", "Go 1.27 (pkg.go.dev, go doc in cmd/go, testing)"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [go, golang, doc-comments, godoc, go-doc, pkg-go-dev, examples, deprecated, gofmt, documentation]
ranked-sources: true
---

# Go doc comments, testable examples, and go doc

## Summary
**TL;DR:** Since Go 1.19, Go doc comments follow a formal, intentionally minimal syntax parsed by `go/doc/comment` and automatically reformatted by `gofmt` — supporting paragraphs, `# ` headings, bulleted and numbered lists, indented code blocks, `[Symbol]` doc links, reference links, and `Deprecated:` notices, while excluding Markdown bold/italics, inline backticks, and nested lists. Runnable `Example` functions in `*_test.go` compile under `go test`, verify stdout via `// Output:` comments, and render alongside symbols on `pkg.go.dev`.
**Use this when:** writing package or API doc comments, adding `[pkg.Name]` cross-references or headings, authoring runnable `Example` tests, or inspecting package docs from the terminal with `go doc`.
**Not this doc:** cross-language doc-comment comparison (C#, TSDoc, JSDoc, Python, Go, Rust) → `code-documentation/doc-comments.md`; `Deprecated:` linter behavior with staticcheck `SA1019` → `go/best-practices/package-and-api-design.md` (`GB-A6`); general `go test` mechanics → `go/tooling/testing-benchmarks-and-fuzzing.md`.

## Scope
Covers the Go 1.19+ doc-comment grammar (`go.dev/doc/comment`, `go/doc/comment`), `gofmt` comment normalization, testable `Example` naming and output verification (`testing`, Go blog), and `go doc` CLI flags (`go help doc` in `cmd/go`). Verified from official Go documentation and run offline in `golang:1.27.4` (`research/go/go-expansion-2026-12-12/`) on 2026-12-12 ✅[^lab].

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Doc comment | A comment directly above a package, type, function, const, or var declaration with no blank line between them | The placard mounted directly beneath a museum exhibit |
| Doc link | A bracketed Go symbol reference (`[os.File]`, `[*bytes.Buffer]`) that doc tools turn into a hyperlink | A cross-reference in an encyclopedia ("see *Buffer*") |
| Whole-file example | A `*_test.go` file with one `Example` function, no tests/benchmarks, and extra declarations, shown in full on `pkg.go.dev` | A complete worked recipe card rather than a single step |

## Catalog

### Declaration comment conventions

| Declaration | Required / standard opening | Placement & grouping rules |
|---|---|---|
| Package (`package foo`) | `// Package foo ...` ✅[^doc-comment] | Place in one file (conventionally `doc.go`) for multi-file packages; doc tools concatenate package comments across files ✅[^doc-comment] |
| Command (`package main`) | Capitalized command name (`// Gofmt formats Go programs.`) ✅[^doc-comment] | Describes program behavior, flags, and usage rather than Go API symbols ✅[^doc-comment] |
| Types, funcs, methods | Complete sentence starting with the exact symbol name (`// A Buffer is...`, `// NewReader returns...`) ✅[^doc-comment] | Directly precedes declaration with no intervening blank line ✅[^doc-comment] |
| Constructors | Top-level func returning `T` or `*T` (optionally with `error`) | Automatically grouped under type `T` alongside its methods in `go doc` and `pkg.go.dev` ✅[^doc-comment] |
| Constants & variables | Single doc comment above `const (...)` / `var (...)` or per entry | Individual entries inside a group may carry short end-of-line comments ✅[^doc-comment] |

### Go 1.19+ doc-comment syntax and `gofmt` normalization

| Construct | Syntax | `gofmt` & rendering behavior |
|---|---|---|
| Headings | Unindented `# Heading Text` surrounded by blank lines ✅[^doc-comment] | Single heading level only (`comment.Printer.HeadingLevel` defaults to `3` → `<h3>` / `###`) ✅[^doc-comment] ✅[^comment-pkg]; `gofmt` converts only lines that pre-1.19 Go treated as implicit headings to `# ` ✅[^doc-comment]: an unindented single-line paragraph that has a paragraph before it and an **unindented** paragraph after it, starts with an upper-case letter, ends in a letter or digit, contains none of `;:!?+*/=[]{}_^°&§~%#@<">\`, uses `'` only in `'s`, and has `.` only when followed by a non-space ✅[^comment-src] |
| Bulleted lists | Indented span starting with `*`, `+`, `-`, or `•` + space/tab; numbered markers do not start items inside a bullet list, nor bullets inside a numbered list ✅[^doc-comment] | `gofmt` normalizes bullets to `  - ` (2 spaces, hyphen, space) and continuation lines to 4 spaces ✅[^doc-comment] |
| Numbered lists | Indented span starting with digits + `.` or `)` + space/tab ✅[^doc-comment] | `gofmt` normalizes to ` 1. ` (1 space, digits, period, space) and preserves original numbers without renumbering ✅[^doc-comment] |
| Code blocks | Indented lines whose first indented line has no list marker ✅[^doc-comment] | Rendered as `<pre>` preformatted blocks; blank lines inside remain part of the block ✅[^doc-comment] |
| Doc links | `[Name]`, `[Name1.Name2]`, `[*Name]`, `[pkg]`, `[pkg.Name]`, `[pkg.Name1.Name2]`, `[*pkg.Name]` ✅[^doc-comment] | Must be bounded by punctuation, space, tab, or start/end of line (so `map[string]int` is not a link) ✅[^doc-comment] |
| External links | Raw URLs (auto-linked) or `[Link Text]` paired with unindented `[Link Text]: <URL>` definition block ✅[^doc-comment] | Link definitions are placed in a separate unindented paragraph, usually at the end of the comment ✅[^doc-comment] |
| Deprecation notice | Paragraph starting with `Deprecated:` (e.g., `// Deprecated: Use [NewFunc] instead.`) ✅[^doc-comment] | Does not have to be the final paragraph; recognized by `pkg.go.dev` and linters (`SA1019` in `GB-A6`) ✅[^doc-comment] |
| Unsupported syntax | Markdown `**bold**`, `*italic*`, inline `` `code` ``, fenced ` ``` `, raw HTML, `##` headings, nested lists | Deliberately unsupported in `go/doc/comment` to keep comments readable as plain text ✅[^doc-comment] |

### Testable `Example` functions (`*_test.go`)

| Pattern | Attaches to | Execution & display rules |
|---|---|---|
| `func Example()` | Package overview ✅[^testing-pkg] ✅[^blog-examples] | Compiled by `go test`; executed only when an output comment is present ✅[^testing-pkg] |
| `func ExampleF()` | Function `F` ✅[^testing-pkg] | Suffix variant: `func ExampleF_suffix()` where `suffix` must start with a lowercase letter ✅[^testing-pkg] |
| `func ExampleT()` | Type `T` ✅[^testing-pkg] | Suffix variant: `func ExampleT_suffix()` ✅[^testing-pkg] |
| `func ExampleT_M()` | Method `M` on type `T` ✅[^testing-pkg] | Suffix variant: `func ExampleT_M_suffix()` ✅[^testing-pkg] |
| `// Output:` | Exact stdout match (line-by-line, trimming leading/trailing whitespace) ✅[^testing-pkg] | Empty `// Output:` asserts no stdout; omitted output comment means compile-only ✅[^testing-pkg] |
| `// Unordered output:` | Multiset line match in any order ✅[^testing-pkg] | Use for map iteration or concurrent output whose line order varies ✅[^testing-pkg] |
| Whole-file example | Entire `*_test.go` file rendered on `pkg.go.dev` ✅[^testing-pkg] | File must contain exactly one `Example...` func, zero `Test`/`Benchmark` funcs, and at least one other package-level declaration ✅[^testing-pkg] |

### `go doc` CLI flags

| Flag | Effect | Notes |
|---|---|---|
| `-all` | Print package overview plus full docs for every exported symbol ✅[^cmd-doc] | Incompatible with `-short` ✅[^cmd-doc] |
| `-short` | One-line signatures only, no prose ✅[^cmd-doc] | Incompatible with `-all` ✅[^cmd-doc] |
| `-src` | Print the full Go source code of the matched declaration ✅[^cmd-doc] | Useful for inspecting struct fields or stdlib implementations locally |
| `-u` | Include unexported symbols, fields, and methods ✅[^cmd-doc] | Off by default |
| `-c` | Respect case when matching symbols ✅[^cmd-doc] | Without `-c`, lower-case letters in the query match either case and upper-case letters match exactly (`go doc json.decode` finds `Decode`; `go doc json.Decode` does not find `decode`) ✅[^cmd-doc] |
| `-cmd` | Treat a `package main` command like a library package ✅[^cmd-doc] | Shows exported symbols instead of only the package overview ✅[^cmd-doc] |

## Lookup notes
- **Preventing unintended `# ` headings under `gofmt`:** `gofmt` rewrites a one-line paragraph as a `# ` heading only when it meets every implicit-heading condition in the syntax table above ✅[^comment-src]; to keep such a line a paragraph, end it with a period or colon, or split it into two lines ✅[^doc-comment]. In the Go 1.27.4 lab, the unpunctuated line `Legacy Heading` stayed a plain paragraph because the block after it was an indented list, not an unindented paragraph ✅[^lab].
- **List item limits:** List items may contain multiple paragraphs (blank line followed by indented continuation), but cannot contain nested lists or nested code blocks ✅[^doc-comment]. The parser marks a list for blank lines between all items as soon as its span contains any blank line (`List.ForceBlankBetween`) ✅[^comment-pkg] ✅[^comment-src].
- **Doc link resolution:** `[pkg.Name]` requires `pkg` to be either a standard-library package or a package imported in the current file (or specified by full import path, such as `[encoding/json.Decoder]`) ✅[^doc-comment].
- **Compile-only vs. executed examples:** An `Example` function without an `// Output:` or `// Unordered output:` comment still compiles during `go test` — catching API drift — but never runs, so side effects or runtime panics go undetected unless an output comment is added ✅[^testing-pkg] ✅[^blog-examples]. In the Go 1.27.4 lab, `go test -v ./doclab` ran and passed `ExampleAdd` (`// Output:`) and `ExampleAdd_unordered` (`// Unordered output:`) while `ExampleAdd_noOutput` (containing `panic(...)` with no output comment) compiled without running; `gofmt -d` normalized `* bullet` lines to `  - bullet` and inserted a blank line between the two bullet items; because a bullet list does not treat `1)` as an item marker, the `1) numbered one` / `2) numbered two` lines (after a blank line) became a second paragraph of the `bullet two` item, re-indented from 2 to 4 spaces, not a numbered list ✅[^lab]; and `go doc -u ./doclab` revealed unexported `func helperHidden() int` that `go doc -short ./doclab` hid ✅[^lab].

## Takeaways
- Write Go doc comments in plain prose with Go 1.19+ syntax (`# ` headings, `[Symbol]` doc links, indented lists/code blocks) and avoid Markdown formatting such as backticks or bold markers. [rule-candidate]
- Place multi-file package comments in a single `doc.go` file so doc tools do not concatenate scattered comments. [rule-candidate]
- Add `// Output:` or `// Unordered output:` comments to `Example` functions so `go test` executes and verifies them rather than only compiling them. [rule-candidate]
- Use `go doc -src <pkg>.<Sym>` to inspect exact standard-library signatures and implementations directly from the local toolchain.

## Verification status
- Verified: 63 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- `go/lab-setup.md` — offline Go 1.27.4 lab (`golang:1.27.4`, `linux/amd64`, `--network none`, 2026-12-12). Programs and captured output: `research/go/go-expansion-2026-12-12/out/run.txt`. [^lab]
- [Go Doc Comments](https://go.dev/doc/comment) — Go team, living (Go 1.19+). Rank 1. Backs: Declaration comment conventions, Go 1.19+ syntax & `gofmt` rules, Lookup notes. [^doc-comment]
- [Package go/doc/comment](https://pkg.go.dev/go/doc/comment) — Go team, Go 1.27. Rank 1. Backs: `comment.Printer.HeadingLevel` default, `List.ForceBlankBetween`. [^comment-pkg]
- [go/doc/comment/parse.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/go/doc/comment/parse.go) — Go team, 2026. Rank 1. Backs: exact implicit-heading conditions (`isOldHeading`) and blank lines in a list span (`list`). [^comment-src]
- [Package testing](https://pkg.go.dev/testing) — Go team, Go 1.27. Rank 1. Backs: Testable `Example` naming, `Output:` / `Unordered output:`, whole-file examples. [^testing-pkg]
- [Command go: Show documentation for package or symbol](https://pkg.go.dev/cmd/go#hdr-Show_documentation_for_package_or_symbol) — Go team, Go 1.27. Rank 1. Backs: `go doc` CLI flags and symbol case matching (Go 1.27 has no separate `cmd/doc` package; `go help doc` holds this text). [^cmd-doc]
- [Testable Examples in Go](https://go.dev/blog/examples) — Andrew Gerrand, Go blog, 2015. Rank 4. Backs: `Example` conventions and compile-only vs executed examples. [^blog-examples]

## Related
- `code-documentation/doc-comments.md` — cross-language comparison of doc-comment standards and linters.
- `go/best-practices/package-and-api-design.md` — `Deprecated:` notices and staticcheck `SA1019` (`GB-A6`).
- `go/best-practices/code-style-and-naming.md` — Go naming conventions (`GB-S1`–`GB-S6`).
- `go/tooling/testing-benchmarks-and-fuzzing.md` — running `go test` and `Example` tests.
