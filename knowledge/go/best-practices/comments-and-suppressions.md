---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-12-14, linux/amd64 in the golang:1.27.4 image", "staticcheck 2026.2.2 (v0.8.2)", "golangci-lint v2.15.0 (nolintlint, godox, linters.exclusions.generated)", "Go Doc Comments, Go Code Review Comments, Google Go Style Guide and Uber Go Style Guide as of 2026-12-14"]
last-verified: 2026-12-14
last-updated: 2026-12-14
tags: [go, golang, best-practices, comments, todo, notes, bug-notes, go-doc, nolint, nolintlint, lint-ignore, staticcheck, golangci-lint, godox, generated-code, suppressions]
ranked-sources: true
---

# Go best practices: comments, notes and suppressions

## Summary
**TL;DR:** Six practices for comments that readers and tools act on: why-comments, `TODO(uid):` notes, and the directives that silence linters. Of the Go docs and style guides checked, only Go Doc Comments defines a note format, `MARKER(uid): body`; Code Review Comments, the Google guide and the Uber guide define no TODO convention ✅[^doc-comment] ✅[^crc] ✅[^google-guide] ✅[^uber]. In Go 1.27.4, `go/doc` collected 4 of 7 candidate notes and `go doc` printed only the `BUG` one ✅[^lab]. staticcheck rejected a `//lint:ignore` without a reason and flagged one that matched nothing, while golangci-lint v2.15.0 accepted an unused `//nolint` in silence until nolintlint was enabled, a bare `//nolint` until nolintlint's `require-specific` and `require-explanation` were set, and ignored staticcheck's own directives ✅[^lab].
**Use this when:** you write or review a comment, a `TODO`, a `//nolint` or `//lint:ignore` line, or set up how CI treats suppressions and generated files.
**Not this doc:** doc-comment syntax (headings, links, lists, `Deprecated:`) → `go/tooling/doc-comments-and-godoc.md`; deprecating an API → `go/best-practices/package-and-api-design.md` (`GB-A6`); how staticcheck and golangci-lint work and the directive basics → `go/tooling/static-analysis-and-linters.md`; writing the generated-code header → `go/tooling/code-generation-and-ast.md`; doc comments in other languages → `code-documentation/doc-comments.md`.

## Scope
The catalog covers six practices, `GB-CM1` to `GB-CM6`. The tool behaviour ran on 2026-12-14 in the `golang:1.27.4` image (Go 1.27.4, linux/amd64, `--network none`) with staticcheck 2026.2.2 and golangci-lint v2.15.0, on one module `example.com/supp`; every golangci-lint configuration set `issues.uniq-by-line: false`, so two issues on one line both show ✅[^lab]. `GB-CM1` rests on the style guides alone.

How to read the **Applies** column: `always` (use it by default), `ci` (when you configure the linters that gate a merge).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Note | A comment of the form `MARKER(uid): body`, such as `// TODO(alice): accept a context`, that doc tools collect | A sticky note signed with the writer's initials |
| Suppression directive | A comment a linter reads to hide one finding: `//nolint:errcheck // reason`, `//lint:ignore SA4017 reason` | An "accepted risk, signed by X" stamp on one line of an inspection report |
| Unused directive | A suppression with nothing left to suppress | A "wet paint" sign left up after the paint dried |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| Doc comments are full sentences that start with the name; `Deprecated:` paragraphs; `# ` headings, lists and `[links]` | `go/tooling/doc-comments-and-godoc.md`; `GB-A6` in `go/best-practices/package-and-api-design.md` |
| Basic syntax of `//lint:ignore Check reason` and `//nolint:<linter>`, `//nolint:all` | `go/tooling/static-analysis-and-linters.md` |
| An explicit `_ = f()` with a comment saying why the error does not matter, instead of a directive | `go/best-practices/error-handling.md` (`GB-E1`) |
| The generated-file header `^// Code generated .* DO NOT EDIT\.$` before `package`, and `go fix` skipping generated files | `go/tooling/code-generation-and-ast.md`, `go/tooling/static-analysis-and-linters.md` |
| Regenerate in CI and fail on a diff | `go/best-practices/tooling-and-ci.md` (`GB-L6`) |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-CM1` | `// increment i`, or a line whose reason nobody can see (`err == nil`, a discarded result, a magic `+1`) | Let names say what the code does; comment why: the nuance, the constraint, the deliberate oddity | always | Google: it is often better for comments to explain why something is done, not what the code is doing ✅[^google-guide]; boost an unusual line with a comment ✅[^google-bp] |
| `GB-CM2` | `// TODO fix later`, `// FIXME`, notes nobody can follow up | Write notes as `TODO(uid): body`, `uid` a person or issue to ask; `BUG(uid):` for a known defect users should read | always | Go Doc Comments defines notes `MARKER(uid): body` ✅[^doc-comment]; `go/doc` collected `TODO(alice)`, `BUG(bob)`, `FIXME(carol)` and a `TODO(frank)` inside a function, not `TODO:`, `todo(dave)` or `X(erin)`; `go doc` printed only the `BUG` ✅[^lab] |
| `GB-CM3` | `//nolint`, `//nolint:errcheck` or `//lint:ignore SA4017` with no name or no reason | Name the check and give the reason on the line: `//nolint:<linter> // reason`, `//lint:ignore <check> <reason>`; enforce it with nolintlint `require-specific` and `require-explanation` | ci | staticcheck rejected the reasonless directive (`malformed linter directive`) and kept reporting the line; golangci-lint accepted `//nolint` and `//nolint:errcheck` until nolintlint with both settings reported them ✅[^lab] |
| `GB-CM4` | Suppressions that outlived their finding; a misspelled linter name | Let the tools report unused directives: staticcheck does for line directives, golangci-lint only through nolintlint; fail CI on golangci-lint's unknown-linter warning | ci | staticcheck: `this linter directive didn't match anything; should it be removed?`; golangci-lint said nothing until nolintlint printed `is unused for linter "errcheck"`; `//nolint:errchek` only logged a warning ✅[^lab] |
| `GB-CM5` | `//lint:ignore` written for staticcheck in a project linted by golangci-lint, or the reverse | Use the directive of the tool that runs: `//nolint:staticcheck // reason` under golangci-lint, `//lint:ignore` under standalone staticcheck | ci | golangci-lint reported `SA4017` under `//lint:ignore SA4017 <reason>` and `//lint:file-ignore SA4017 <reason>`, and standalone staticcheck reported it under `//nolint:staticcheck // <reason>` ✅[^lab] |
| `GB-CM6` | Generated files with a loose header, or `//nolint` lines added to generated output | Emit the exact `// Code generated … DO NOT EDIT.` header and keep golangci-lint's generated-file exclusion at its default, `strict`; fix the generator, not its output | ci | Default: `// Code generated by labgen. DO NOT EDIT.` excluded, `// Code generated by hand; do not edit.` reported; `lax` excluded both; `disable` reported both ✅[^lab] |

## Lookup notes

### `GB-CM1` Comment why, not what
**Prefer:**
```go
// Retry 409 too: the upstream answers 409 while a replica catches up.
if resp.StatusCode == http.StatusConflict || resp.StatusCode >= 500 {
```
**Avoid:** `// Check if the status code is 409 or 500 or more.` above the same line.
**Why:** the Google guide says names usually carry the rationale and, where they do not, a comment should; comments that restate the code or contradict it obscure the purpose and must be kept up to date, and it is often better for comments to explain why something is done, not what the code is doing ✅[^google-guide]. Its simplicity principle lists comments that explain why, not what ✅[^google-guide]. Google's best practices add "signal boosting": a comment on a line that looks common but is not, such as an `err == nil` check ✅[^google-bp]; its decisions ask for a comment explaining why a discarded error is safe ✅[^google-decisions].
**Evidence:** documentation only. Code Review Comments has no why-versus-what rule; its comment sections are about doc comments, full sentences that start with the name of the thing described ✅[^crc]. Effective Go's Commentary section covers comment syntax and doc comments only ✅[^effective-go].
**Exceptions:** a doc comment on an exported name says what the API does and is written for anyone using the package ✅[^google-decisions]; its form is in `go/tooling/doc-comments-and-godoc.md`.
**Check it:** review; no linter judges why against what.
**Mechanism:** `go/tooling/doc-comments-and-godoc.md`.

### `GB-CM2` Notes in the `TODO(uid):` form
**Prefer:**
```go
// TODO(alice): accept a context so callers can cancel the cleanup.
// BUG(bob): Trim ignores Unicode spaces outside Latin-1.
```
**Avoid:** `// TODO: fix`, `// todo(dave): …`, `// FIXME later`.
**Why:** Go Doc Comments defines notes as `MARKER(uid): body`: `MARKER` is 2 or more upper-case letters naming the kind of note, `uid` is at least 1 character, usually the username of someone who can tell more, the colon after it is optional, and pkg.go.dev renders notes in a section of their own ✅[^doc-comment]. `go/doc` collects them into `Package.Notes`, by marker; `Package.Bugs` is deprecated in favour of `Notes` ✅[^go-doc]. That is the whole official convention: the text of Code Review Comments ✅[^crc] and of the Google guide's three pages ✅[^google-guide] ✅[^google-decisions] ✅[^google-bp] has no "TODO" at all, and the Uber guide's only TODOs are four editor's notes in HTML comments of its Markdown source ✅[^uber]. Effective Go states no rule either; its unused-imports example writes `// TODO: use fd.`, with no uid ✅[^effective-go].
**Evidence:** seven candidates, each in its own comment group ✅[^lab]:

| Comment | `go/doc` note | `go doc` (with or without `-all`) | godox (golangci-lint, default keywords) |
|---|---|---|---|
| `// TODO(alice): …` | TODO, uid `alice` | not shown | reported |
| `// BUG(bob): …` | BUG, uid `bob` | `BUG: Trim ignores Unicode spaces outside Latin-1.` | reported |
| `// FIXME(carol) …` (no colon) | FIXME, uid `carol` | not shown | reported |
| `// TODO: …` (no uid) | none | not shown | reported |
| `// todo(dave): …` | none | not shown | reported |
| `// X(erin): …` (one letter) | none | not shown | not reported |
| `// TODO(frank): …` inside a function body | TODO, uid `frank` | not shown | reported |

**Exceptions:** an issue number works as the `uid`, since any string of 1 or more characters is accepted ✅[^doc-comment]. godox, whose default keywords are `TODO`, `BUG` and `FIXME` ✅[^golangci-linters], reported well-formed notes and the `BUG` documentation too (`6 issues`, exit 1) ✅[^lab]: enable it only to forbid notes, not to check their form.
**Check it:** `go doc <package>` lists the `BUG` notes; a short `go/doc` program lists all of them (the lab's `scripts/notes`), and `grep -rnE '// [A-Z]{2,}\(' .` lists candidates without one.
**Mechanism:** `go/tooling/doc-comments-and-godoc.md`.

### `GB-CM3` Every suppression names the check and gives the reason
**Prefer:**
```go
strings.TrimSpace(s) //nolint:staticcheck // kept to compare the two directive syntaxes
//lint:ignore SA4017 kept to show a suppression that carries its reason
```
```yaml
# .golangci.yml (v2)
linters:
  enable: [nolintlint]
  settings:
    nolintlint:
      require-explanation: true
      require-specific: true
```
For a dropped error, `_ = f() // reason` (`GB-E1`) needs no directive at all.
**Why:** golangci-lint takes an explanation after `//` on the directive's line ✅[^golangci-nolint]; nolintlint's `require-explanation` asks for a non-empty explanation after each `//nolint` and `require-specific` for the linter's name, both `false` by default ✅[^golangci-linters]. staticcheck makes the reason a required field of `//lint:ignore` ✅[^staticcheck-config]. The Google decisions ask the same of a discarded error: a comment explaining why it is safe ✅[^google-decisions].
**Evidence:** errcheck findings from `os.Remove` on `nolint.go`, under three golangci-lint configurations ✅[^lab]:

| Line | Standard set | + nolintlint, defaults | + `require-explanation`, `require-specific` |
|---|---|---|---|
| `//nolint` | suppressed | — | `should mention specific linter`; `should provide explanation` |
| `//nolint:errcheck` | suppressed | — | `should provide explanation` |
| `//nolint:errcheck // <reason>` | suppressed | — | — |
| `// nolint:errcheck // …` (space after `//`) | suppressed | `should be written without leading space` | the same |
| `//nolint:all // <reason>` | suppressed | — | `should mention specific linter` |
| Whole module | `6 issues`, exit 1 | `8 issues` | `12 issues`, 6 of them nolintlint |

golangci-lint's docs call `// nolint` with a space an invalid directive ✅[^golangci-nolint], yet v2.15.0 still suppressed the finding on that line ✅[^lab]. staticcheck on `//lint:ignore SA4017` with no reason printed `malformed linter directive; missing the required reason field? (compile)` and still reported the `SA4017` below it ✅[^lab].
**Exceptions:** nolintlint's `allow-no-explanation` lists linters exempt from the explanation ✅[^golangci-linters]; generated code is excluded instead (`GB-CM6`).
**Check it:** the configuration above in CI: nolintlint's findings count among the run's issues (`12 issues`, 6 of them nolintlint, exit 1) ✅[^lab].
**Mechanism:** `go/tooling/static-analysis-and-linters.md`.

### `GB-CM4` Remove suppressions that match nothing
**Why:** staticcheck reports an unnecessary line directive as a problem of its own, but not a file directive, and not one whose check is disabled in the configuration ✅[^staticcheck-config]. nolintlint's `allow-unused` is `false` by default, so enabling nolintlint is enough for golangci-lint to report a `//nolint` that has no effect ✅[^golangci-linters].
**Evidence:** staticcheck printed `this linter directive didn't match anything; should it be removed? (staticcheck)` for a `//lint:ignore SA4017 <reason>` above a line with no finding, and nothing for an unmatched `//lint:file-ignore SA1019 <reason>` ✅[^lab]. golangci-lint's standard set said nothing about `//nolint:errcheck // …` on a line with no finding; with nolintlint it printed that the directive `is unused for linter "errcheck" (nolintlint)` ✅[^lab]. A misspelled `//nolint:errchek // …` produced only the log line `level=warning msg="[runner/nolint_filter] Found unknown linters in //nolint directives: errchek"`: errcheck still reported the line, and nolintlint said nothing ✅[^lab].
**Exceptions:** staticcheck's file directives are never reported as unnecessary ✅[^staticcheck-config]; review them by hand.
**Check it:** nolintlint in CI, and a step that fails when the golangci-lint log contains `Found unknown linters`.
**Mechanism:** `go/tooling/static-analysis-and-linters.md`.

### `GB-CM5` One directive syntax per tool
**Prefer:** under golangci-lint, `//nolint:staticcheck // reason`; under standalone staticcheck, `//lint:ignore SA4017 reason`; a project that runs both tools needs both directives.
**Why:** staticcheck documents its own `//lint:ignore` and `//lint:file-ignore` directives ✅[^staticcheck-config], golangci-lint its `//nolint` directive ✅[^golangci-nolint], and in the lab neither honoured the other's.
**Evidence:** golangci-lint v2.15.0, whose standard set runs staticcheck, reported `SA4017: TrimSpace doesn't have side effects and its return value is ignored (staticcheck)` on a line under `//lint:ignore SA4017 <reason>` and in a file with `//lint:file-ignore SA4017 <reason>`, and printed nothing about the malformed or unmatched `//lint:ignore` lines that staticcheck reported; standalone staticcheck reported `SA4017` on a line ending in `//nolint:staticcheck // <reason>`, which golangci-lint suppressed ✅[^lab].
**Exceptions:** none found.
**Check it:** `grep -rn '//lint:' --include='*.go' .` in a repository linted only by golangci-lint should print nothing.
**Mechanism:** `go/tooling/static-analysis-and-linters.md`.

### `GB-CM6` Mark generated files exactly, and let the linter skip them
**Why:** golangci-lint v2's `linters.exclusions.generated` has three modes: `strict` excludes files that follow the Go generated-file convention, `lax` also files with lines such as `code generated` or `do not edit`, `disable` none; the default is `strict` ✅[^golangci-config]. The convention's exact header is in `go/tooling/code-generation-and-ast.md`.
**Evidence:** two files with the same dropped error ✅[^lab]:

| Header | Default | `generated: lax` | `generated: disable` |
|---|---|---|---|
| `// Code generated by labgen. DO NOT EDIT.` | excluded | excluded | reported |
| `// Code generated by hand; do not edit.` | reported | excluded | reported |

**Exceptions:** a file people edit by hand is not generated: remove its header instead of excluding it.
**Check it:** the first comment line of each generated file matches `^// Code generated .* DO NOT EDIT\.$`; `GB-L6` regenerates and diffs.
**Mechanism:** `go/tooling/code-generation-and-ast.md`.

## Takeaways
- Comment why, not what; boost the signal of a line that looks ordinary but is not.
- Write notes as `TODO(uid): body`, the only form Go defines, and `BUG(uid):` for defects users should read in `go doc`. [rule-candidate]
- Enable nolintlint with `require-explanation: true` and `require-specific: true`; give every `//lint:ignore` a reason. [rule-candidate]
- Delete directives that match nothing, and fail CI on golangci-lint's `Found unknown linters` warning. [rule-candidate]
- Under golangci-lint, write `//nolint:staticcheck // reason`: golangci-lint v2.15.0 ignored `//lint:ignore`, which only standalone staticcheck honoured. [rule-candidate]
- Emit the exact generated-code header and keep `linters.exclusions.generated` at `strict`.

## Verification status
- Verified: 55 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-14

## References
- `research/go/go-api-evolution-comments-2026-12-14/` — lab of 2026-12-14, Part B, in `golang:1.27.4` (`golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, Go 1.27.4 linux/amd64), Docker Desktop 29.9.2 on Windows 11 x64, `--network none`; staticcheck 2026.2.2 and golangci-lint v2.15.0 built beforehand from `proxy.golang.org`. Module `example.com/supp` (`supp/`): `notes.go`, `nolint.go`, `lintignore.go`, `fileignore.go`, `nolintsc.go`, `gen.go`, `gen_lax.go` and six golangci-lint configurations, all with `issues.uniq-by-line: false`; the notes lister `scripts/notes` (`go/doc.NewFromFiles`). Script `scripts/run-comments.sh`, output `out/run-comments.txt`, tables in the README. [^lab]
- [Go Doc Comments](https://go.dev/doc/comment) — Go team, living. Rank 1. Backs: `GB-CM2` (notes: `MARKER(uid): body`, marker and uid rules, optional colon, pkg.go.dev section). [^doc-comment]
- [Effective Go](https://go.dev/doc/effective_go) — Go team, living. Rank 1. Backs: `GB-CM1` (the Commentary section covers syntax and doc comments), `GB-CM2` (no TODO rule; a uid-less `TODO` in the unused-imports example). [^effective-go]
- [doc package - go/doc](https://pkg.go.dev/go/doc) — Go team, go1.27.5. Rank 1. Backs: `GB-CM2` (`Note`, `Package.Notes`, `Package.Bugs` deprecated). [^go-doc]
- [Configuration](https://staticcheck.dev/docs/configuration/) — Staticcheck project, living. Rank 1. Backs: `GB-CM3` (the reason is required), `GB-CM4` (unnecessary line directives reported; file directives and disabled checks not), `GB-CM5`. [^staticcheck-config]
- [False Positives](https://golangci-lint.run/docs/linters/false-positives/) — golangci-lint project, v2. Rank 1. Backs: `GB-CM3` (explanation after `//`; no space allowed in `//nolint`), `GB-CM5`. [^golangci-nolint]
- [Settings](https://golangci-lint.run/docs/linters/configuration/) — golangci-lint project, v2. Rank 1. Backs: `GB-CM2` (godox default keywords), `GB-CM3` (nolintlint `require-explanation`, `require-specific`, `allow-no-explanation`), `GB-CM4` (`allow-unused` default `false`). [^golangci-linters]
- [Configuration File](https://golangci-lint.run/docs/configuration/file/) — golangci-lint project, v2. Rank 1. Backs: `GB-CM6` (`linters.exclusions.generated`: `strict`, `lax`, `disable`, default `strict`). [^golangci-config]
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments) — Go Wiki, living. Rank 3. Backs: `GB-CM1` (comment sentences; no why-versus-what rule), `GB-CM2` (no TODO rule; page text searched 2026-12-14). [^crc]
- [Go Style Guide](https://google.github.io/styleguide/go/guide) — Google, living. Rank 4. Backs: `GB-CM1` (clarity: why the code does what it does; simplicity), `GB-CM2` (no TODO rule). [^google-guide]
- [Go Style Decisions](https://google.github.io/styleguide/go/decisions) — Google, living. Rank 4. Backs: `GB-CM1` (doc comments are written for anyone using the package), `GB-CM3` (a comment says why a discarded error is safe), `GB-CM2` (no TODO rule). [^google-decisions]
- [Go Style Best Practices](https://google.github.io/styleguide/go/best-practices) — Google, living. Rank 4. Backs: `GB-CM1` (signal boosting), `GB-CM2` (no TODO rule). [^google-bp]
- [Uber Go Style Guide](https://github.com/uber-go/guide/blob/master/style.md) — Uber, living. Rank 4. Backs: `GB-CM2` (no TODO rule; four editor's notes in HTML comments of the source). [^uber]

## Related
- `go/tooling/static-analysis-and-linters.md` — how the linters and their directives work.
- `go/tooling/doc-comments-and-godoc.md` — doc-comment syntax and `go doc`.
- `go/best-practices/tooling-and-ci.md` — the CI gates these settings join.
- `go/best-practices/code-style-and-naming.md` — the other style practices.
