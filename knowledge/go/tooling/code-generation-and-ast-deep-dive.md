---
schema: deep-dive/v1
topic: go/tooling
status: verified
applies-to: ["Go 1.21–1.27 (ast.IsGenerated: Go ≥ 1.21; tool directive: Go ≥ 1.24; parser.ParseDir deprecated: Go ≥ 1.25)", "golang.org/x/tools/go/packages", "golang.org/x/tools/imports"]
last-verified: 2026-12-12
last-updated: 2026-12-12
synthesized-into:
  - { path: go/tooling/code-generation-and-ast.md, on: 2026-12-12 }
tags: [go, golang, ast, code-generation, go-generate, go-parser, go-ast, go-types, go-packages, go-format, goimports, generated-code]
ranked-sources: true
---

# Go AST inspection and code generation

## Summary
**TL;DR:** Go ships its own front-end compiler packages (`go/token`, `go/parser`, `go/ast`, `go/types`, `go/format`) so tools can inspect source files, resolve types across imports, and emit canonical `gofmt`-formatted Go code without parsing text by regex. Production generators load packages with `golang.org/x/tools/go/packages` (replacing `parser.ParseDir`, deprecated in Go 1.25 for ignoring build tags), emit the exact `^// Code generated .* DO NOT EDIT\.$` header before the `package` clause, and run explicitly via `//go:generate` rather than hidden build hooks.
**Use this when:** designing a Go code generator (enum stringers, SQL/JSON/RPC bindings, boilerplate wrappers, test-double builders), choosing between syntax-only AST walking and type-checked inspection, or debugging `//go:generate` and build-tag edge cases.
**Depth:** The four-stage Go source-processing pipeline (`go/packages` → `go/ast` → `go/types` → `go/format` / `imports`), exact `//go:generate` execution rules and environment variables, the `Code generated` header standard and `ast.IsGenerated`, worked generator example, invariants, and pitfalls.

## 1. Mental model

Writing a Go code generator with regular expressions breaks the moment someone adds a type alias, generic type parameter, build tag, or multi-line comment. Go's standard library solves this by exposing the same front-end pipeline a compiler uses.

**Analogy:** Think of Go's AST and code-generation stack as a four-station factory line:
1. **Receiving (`go/packages` + `go/token`):** gathers the exact `.go` files that belong to the target package for the current `GOOS`/`GOARCH` and build tags, and stamps every byte with a source coordinate (`token.FileSet`).
2. **Blueprint inspection (`go/ast`):** reads the syntax tree (structs, fields, struct tags, `const` groups, doc comments).
3. **Engineering verification (`go/types`):** resolves every identifier to its real type across imported packages, aliases, and generic instantiations.
4. **Finishing (`text/template` + `go/format` or `x/tools/imports`):** prints valid, canonical Go source stamped with the `// Code generated ... DO NOT EDIT.` label so tools and reviewers treat it as generated output.

```text
  source files + go.mod + //go:build
                │
                ▼
     golang.org/x/tools/go/packages   (packages.Load with NeedName|NeedSyntax|NeedTypes|NeedTypesInfo)
         │                 │
         ▼                 ▼
     []*ast.File      *types.Info     (Defs, Uses, Types, Instances)
         └────────┬────────┘
                  ▼
       Extract domain model in Go
                  │
                  ▼
     bytes.Buffer / text/template     (emit "// Code generated ... DO NOT EDIT." before package)
                  │
                  ▼
     go/format.Source  or  x/tools/imports.Process
                  │
                  ▼
          *_gen.go written
```

## 2. Concept architecture

### 2.1 Syntax-only vs. type-checked loading

| Layer | Packages | What it sees | When it is enough |
|---|---|---|---|
| **Single-file syntax** | `go/token`, `go/parser`, `go/ast` | Declarations, comments (`parser.ParseComments`), struct tags, literal expressions in one file ✅[^parser-pkg] ✅[^ast-pkg] | Generating code from self-contained annotations inside one file when cross-package types are unnecessary |
| **Package & type-checked** | `golang.org/x/tools/go/packages`, `go/types` | Module/workspace graph, `//go:build` constraints, cgo preprocessing, resolved types, constants, methods, and generic instantiations ✅[^packages-pkg] ✅[^types-pkg] | Almost all production generators — required to follow type aliases, embedded fields, imported types, or `iota` constant values |

`parser.ParseDir` was **deprecated in Go 1.25** specifically because it ignores `//go:build` constraints when grouping files into packages and returns the deprecated `*ast.Package` ✅[^go125] ✅[^parser-pkg]. Official documentation directs multi-file tools to `golang.org/x/tools/go/packages` (`packages.Load`), reserving `parser.ParseFile` for single-file parsing ✅[^parser-pkg].

### 2.2 `go/analysis` vs. code generators

`go/tooling/custom-analyzers-with-go-analysis.md` covers `golang.org/x/tools/go/analysis` for static diagnostics and local `SuggestedFix` rewrites run via `go vet -vettool` / `go fix -fixtool`. A **code generator** is a standalone command invoked via `//go:generate` that writes whole new `*_gen.go` files; it uses `go/packages` + `go/ast` + `go/types` + `go/format` directly rather than the `analysis.Analyzer` driver protocol.

## 3. How it works

### 3.1 Loading packages with `go/packages`

`packages.Load(cfg *packages.Config, patterns ...string) ([]*packages.Package, error)` passes patterns to the underlying build tool — by default the `go` command — so the files it reports follow that tool's view of modules, `GOOS`/`GOARCH` (settable through `Config.Env`), build tags, and cgo preprocessing ✅[^packages-pkg]. A generator asks only for the data it needs through the `LoadMode` bitmask ✅[^packages-pkg]:

- `packages.NeedName` — populates `Name` and `PkgPath` (`ID` is always filled).
- `packages.NeedFiles` / `packages.NeedCompiledGoFiles` — source file paths.
- `packages.NeedSyntax` — parses files into `pkg.Syntax` (`[]*ast.File`).
- `packages.NeedTypes` — type-checks into `pkg.Types` (`*types.Package`).
- `packages.NeedTypesInfo` — populates `pkg.TypesInfo` (`*types.Info`).
- `packages.NeedImports` / `packages.NeedDeps` — direct and transitive imports when walking external packages.

Because `packages.Load` reports compile and type errors inside each `pkg.Errors` slice rather than returning a non-nil top-level `error`, generators must inspect `packages.PrintErrors(pkgs) > 0` before emitting code ✅[^packages-pkg].

### 3.2 Inspecting the AST and resolved types

- **`token.FileSet`:** maps compact `token.Pos` offsets on every AST node back to human-readable filenames, lines, and columns via `fset.Position(node.Pos())` ✅[^token-pkg].
- **`ast.Inspect` vs. `ast.Walk`:** `ast.Inspect(node, f)` performs a depth-first traversal calling `f(n)` (recursing when `f` returns `true`, followed by `f(nil)`) ✅[^ast-pkg]. `ast.Walk(visitor, node)` serves stateful visitors where `Visit(node)` returns the next `ast.Visitor` (or `nil` to prune a subtree) ✅[^ast-pkg].
- **Key declaration nodes:** `*ast.GenDecl` represents `import`, `const`, `type`, or `var` blocks (distinguished by `Tok`: `token.TYPE`, `token.CONST`, etc.) holding `Specs []ast.Spec` (`*ast.TypeSpec`, `*ast.ValueSpec`, `*ast.ImportSpec`) ✅[^ast-pkg]. `*ast.TypeSpec` carries `Name`, `TypeParams` (generics), `Assign` (non-zero for type aliases), `Type`, and doc comments ✅[^ast-pkg].
- **Type resolution (`go/types`):** `types.Info` maps identifiers to `types.Object` (`*Const`, `*TypeName`, `*Var`, `*Func`, `*PkgName`, etc.) through `Defs` (declarations) and `Uses` (references), maps expressions to types and compile-time constant values through `Types`, and tracks generic instantiations through `Instances` ✅[^types-pkg].
- **Skipping generated files:** `ast.IsGenerated(file)` (added in Go 1.21) reports whether a parsed `*ast.File` carries the standard generated-code header — provided the file was parsed with `parser.ParseComments` ✅[^ast-pkg] ✅[^go121]; `packages.Load`'s default parser uses `parser.AllErrors | parser.ParseComments` ✅[^packages-src].

### 3.3 Formatting and import cleanup

- **`go/format`:** `format.Source(src []byte) ([]byte, error)` formats a complete Go file in canonical `gofmt` style; `format.Node(dst, fset, node)` formats a constructed AST node directly ✅[^format-pkg]. Note that `format.Source` returns a syntax error if your template produced invalid Go — log the raw buffer on failure so the bug is immediately visible.
- **`golang.org/x/tools/imports`:** `imports.Process(filename, src, opt)` runs `goimports` programmatically, both formatting the output and automatically adding missing imports or pruning unused ones (using `filename`'s directory to resolve module packages) ✅[^imports-pkg].

### 3.4 The `Code generated` header and `//go:generate`

The `go generate` specification defines an exact machine-readable marker for generated Go files ✅[^cmd-go-gen]:

```text
^// Code generated .* DO NOT EDIT\.$
```

This line **must appear before the first non-comment, non-blank text** in the file (that is, before the `package` clause; only comments and blank lines may precede it) ✅[^cmd-go-gen]. The line exists to tell humans and machine tools that the code is generated ✅[^cmd-go-gen]; `ast.IsGenerated` is the standard library's check for it ✅[^ast-pkg], and linters that skip generated files look for the same line.

Rules for `//go:generate` directives ✅[^cmd-go-gen]:
1. **Manual invocation only:** `go build`, `go test`, and `go get` never run `go generate`; developers and CI invoke `go generate ./...` explicitly.
2. **Exact prefix:** `//go:generate command arg...` with no leading whitespace before `//` and no space between `//` and `go:generate`.
3. **No shell:** `go generate` splits arguments on spaces (honoring Go double-quoted strings) and executes the command directly without a shell — no pipes (`|`), globs (`*`), or redirection (`>`).
4. **Built-in variables:** `$NAME` expands on all operating systems (including Windows) using `$GOARCH`, `$GOOS`, `$GOFILE`, `$GOLINE`, `$GOPACKAGE`, `$GOROOT`, and `$DOLLAR` (literal `$`), with `$GOROOT/bin` prepended to `$PATH`.
5. **Shorthand aliases:** `//go:generate -command alias cmd args...` defines a file-scoped command alias.
6. **Pinning generators (Go 1.24+):** Register the generator with `go get -tool module/cmd/mygen@vX.Y.Z` and invoke `//go:generate go tool mygen ...` (`go/best-practices/tooling-and-ci.md`, `GB-L4`).

## 4. Worked examples

A complete minimal code generator that scans a package for `const` values of a named integer type (using `go/packages` and `go/types` so `iota` values resolve accurately) and emits a formatted `IsValid()` method:

```go
package main

import (
	"bytes"
	"flag"
	"fmt"
	"go/format"
	"go/types"
	"log"
	"os"
	"sort"

	"golang.org/x/tools/go/packages"
)

func main() {
	typeName := flag.String("type", "", "named integer type to generate IsValid for")
	flag.Parse()
	if *typeName == "" {
		log.Fatal("-type is required")
	}

	cfg := &packages.Config{
		Mode: packages.NeedName | packages.NeedTypes | packages.NeedSyntax | packages.NeedTypesInfo,
	}
	pkgs, err := packages.Load(cfg, ".")
	if err != nil {
		log.Fatal(err)
	}
	if packages.PrintErrors(pkgs) > 0 {
		os.Exit(1)
	}
	pkg := pkgs[0]

	var constNames []string
	for _, obj := range pkg.TypesInfo.Defs {
		c, ok := obj.(*types.Const)
		if !ok {
			continue
		}
		named, ok := c.Type().(*types.Named)
		if ok && named.Obj().Name() == *typeName && named.Obj().Pkg() == pkg.Types {
			constNames = append(constNames, c.Name())
		}
	}
	sort.Strings(constNames) // deterministic output for clean CI diffs

	var buf bytes.Buffer
	fmt.Fprintf(&buf, "// Code generated by validgen -type=%s; DO NOT EDIT.\n\n", *typeName)
	fmt.Fprintf(&buf, "package %s\n\n", pkg.Name)
	fmt.Fprintf(&buf, "func (v %s) IsValid() bool {\n\tswitch v {\n\tcase ", *typeName)
	for i, name := range constNames {
		if i > 0 {
			buf.WriteString(", ")
		}
		buf.WriteString(name)
	}
	buf.WriteString(":\n\t\treturn true\n\tdefault:\n\t\treturn false\n\t}\n}\n")

	formatted, err := format.Source(buf.Bytes())
	if err != nil {
		log.Fatalf("format generated source: %v\n%s", err, buf.String())
	}
	if err := os.WriteFile("valid_gen.go", formatted, 0o644); err != nil {
		log.Fatal(err)
	}
}
```

Key design choices shown in the example:
- `pkg.TypesInfo.Defs` inspects type-checked `*types.Const` objects instead of walking raw AST `iota` expressions ✅[^types-pkg].
- Sorting `constNames` guarantees deterministic output across runs because iterating over Go's `Defs` map is randomized.
- Printing the unformatted buffer when `format.Source` fails makes template syntax bugs trivial to diagnose ✅[^format-pkg].

## 5. Reference & invariants

| Invariant | Exact Rule | Source |
|---|---|---|
| Generated file header | Must match `^// Code generated .* DO NOT EDIT\.$` before the `package` clause (only comments and blank lines may precede it) | `cmd/go` ✅[^cmd-go-gen] |
| `ast.IsGenerated` requirement | Requires the file to be parsed with `parser.ParseComments`; returns `false` if comments were not parsed | `go/ast` ✅[^ast-pkg] |
| Package loading API | Use `golang.org/x/tools/go/packages.Load`; do not use `parser.ParseDir` (deprecated in Go 1.25 for ignoring build tags) | `go/parser` ✅[^parser-pkg], Go 1.25 ✅[^go125] |
| Error checking on `packages.Load` | Inspect `packages.PrintErrors(pkgs)` / `pkg.Errors`; `Load` returns `err == nil` for Go compile/type errors | `go/packages` ✅[^packages-pkg] |
| `//go:generate` execution | Runs only when `go generate` is invoked; never runs inside a shell; expands `$GOARCH`, `$GOOS`, `$GOFILE`, `$GOLINE`, `$GOPACKAGE`, `$GOROOT`, `$DOLLAR` | `cmd/go` ✅[^cmd-go-gen] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `go/format.Source` vs. `x/tools/imports.Process` | `format.Source` is standard library, fast, and deterministic ✅[^format-pkg] | Requires emitting exact import statements yourself; `imports.Process` adds or removes imports as needed, and the imports it can choose depend on the directory of the `filename` you pass ✅[^imports-pkg] |
| `text/template` + `format.Source` vs. building AST nodes + `format.Node` | Templates are readable and easy to maintain for whole-file output | Syntax errors surface only at `format.Source` time; constructing `*ast.File` nodes is verbose for large files |
| `go/packages` with `NeedTypes\|NeedTypesInfo` vs. `parser.ParseFile` | Correctly handles build tags, modules, aliases, embedded fields, and generics ✅[^packages-pkg] ✅[^types-pkg] | Requires the package to type-check cleanly before generation (watch bootstrap cycles!) |

### 6.2 Pitfalls & misconceptions
- **Bootstrap cycle when regenerating:** If your package fails to compile when a generated file is missing or stale (for example, another file already calls a generated method), `packages.Load` with `NeedTypes` will report type errors in `pkg.Errors`. Mitigations: (1) check `pkg.Errors` selectively or allow missing-method errors during generation, (2) generate into a separate file whose name is excluded on re-run, or (3) load with syntax-only mode when type resolution of generated symbols isn't needed.
- **Non-deterministic generated diffs:** Iterating over `pkg.TypesInfo.Defs` (a Go `map`) or map-keyed collections produces random symbol order on every run, causing flaky CI drift checks (`GB-L6`). Always sort symbols by name or `token.Pos` before writing output.
- **Placing `// Code generated` after `package` or missing the trailing period:** Even a small typo (omitting the final `.` or putting the comment below `package foo`) fails `^// Code generated .* DO NOT EDIT\.$`, causing `ast.IsGenerated` and tools that rely on the marker to treat the file as hand-written ✅[^cmd-go-gen] ✅[^ast-pkg].
- **Using shell syntax in `//go:generate`:** Writing `//go:generate mygen *.go > out.go` passes literal `"*.go"`, `">"`, and `"out.go"` as arguments to `mygen` because `go generate` does not invoke a shell ✅[^cmd-go-gen]. Accept `-o` / directory flags directly in your generator instead.

## References
- [Package go/token](https://pkg.go.dev/go/token) — Go team, Go 1.27. Rank 1. Backs: §3.2 (`FileSet`, `Pos`, `Position`). [^token-pkg]
- [Package go/parser](https://pkg.go.dev/go/parser) — Go team, Go 1.27. Rank 1. Backs: §2.1, §5 (`ParseFile`, `ParseComments`, deprecation of `ParseDir`). [^parser-pkg]
- [Package go/ast](https://pkg.go.dev/go/ast) — Go team, Go 1.27. Rank 1. Backs: §2.1, §3.2, §3.4, §5, §6.2 (`Inspect`, `Walk`, `GenDecl`, `TypeSpec`, `IsGenerated`). [^ast-pkg]
- [Package go/types](https://pkg.go.dev/go/types) — Go team, Go 1.27. Rank 1. Backs: §2.1, §3.2, §4, §6.1 (`Info`, `Object`, `Defs`, `Uses`, `Types`, `Instances`). [^types-pkg]
- [Package go/format](https://pkg.go.dev/go/format) — Go team, Go 1.27. Rank 1. Backs: §3.3, §4, §6.1 (`format.Source`, `format.Node`). [^format-pkg]
- [Package golang.org/x/tools/go/packages](https://pkg.go.dev/golang.org/x/tools/go/packages) — Go team, living. Rank 1. Backs: §2.1, §3.1, §5, §6.1 (`packages.Load`, `LoadMode`, `PrintErrors`). [^packages-pkg]
- [go/packages/packages.go](https://github.com/golang/tools/blob/master/go/packages/packages.go) — Go team, living. Rank 1. Backs: §3.2 (`newLoader`'s default `ParseFile` mode includes `parser.ParseComments`). [^packages-src]
- [Package golang.org/x/tools/imports](https://pkg.go.dev/golang.org/x/tools/imports) — Go team, living. Rank 1. Backs: §3.3, §6.1 (`imports.Process`). [^imports-pkg]
- [Command go: Generate Go files by processing source](https://pkg.go.dev/cmd/go#hdr-Generate_Go_files_by_processing_source) — Go team, Go 1.27. Rank 1. Backs: §3.4, §5, §6.2 (`Code generated` regex & placement, `//go:generate` rules and variables). [^cmd-go-gen]
- [Go 1.21 Release Notes](https://go.dev/doc/go1.21) — Go team, 2023. Rank 1. Backs: §3.2 (`ast.IsGenerated`). [^go121]
- [Go 1.25 Release Notes](https://go.dev/doc/go1.25) — Go team, 2025. Rank 1. Backs: §2.1, §5 (`parser.ParseDir` deprecation). [^go125]

## Related
- `go/tooling/code-generation-and-ast.md` — step-by-step how-to for building, pinning, and CI-gating a Go code generator.
- `go/tooling/custom-analyzers-with-go-analysis.md` — writing custom static analyzers with `go/analysis` instead of file generators.
- `go/best-practices/tooling-and-ci.md` — pinning tools with `go get -tool` (`GB-L4`) and CI regeneration drift gates (`GB-L6`).
