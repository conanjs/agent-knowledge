---
schema: knowledge-doc/v1
type: concept
topic: go/packages-modules
status: verified
applies-to: ["Go ≥ 1.18 (go.work)", "Go 1.21–1.27", "go.dev/doc/modules/layout (2023, living)"]
last-verified: 2026-12-12
last-updated: 2026-12-15
tags: [go, golang, project-layout, packages, cmd, internal, dependency-injection, wiring, modules, architecture]
ranked-sources: true
---

# Go project layout, package organization, and application wiring

## Summary
**TL;DR:** Official Go module layout (`go.dev/doc/modules/layout`) starts flat at the repository root and introduces only two conventional directories as complexity grows: `internal/` for compiler-enforced private packages and `cmd/<binary>/` for executables in multi-command or server repositories — never a speculative `pkg/` tree or horizontal `models/`/`controllers/`/`services/` layers. Production applications wire dependencies explicitly in a thin `main()` that delegates to `run(ctx, args, getenv, stdin, stdout, stderr) error` and constructor functions (`NewServer(...) http.Handler`), keeping `defer` cleanups intact, avoiding `init()` and mutable globals, and making the whole program testable in parallel.
**Use this when:** creating a new Go library, CLI, or service repository; refactoring a codebase that suffers from import cycles or `util`/`models` dumping grounds; or designing startup, dependency injection, and graceful shutdown wiring.
**Not this doc:** `package` clause, `internal/` compiler rules, and exact `init` ordering → `go/packages-modules/packages-and-initialization.md`; `go.mod`, MVS, and `go.work` mechanics → `go/packages-modules/modules-and-dependencies.md`; shutdown ordering (`Shutdown` before `db.Close`) → `go/best-practices/services-and-operations.md` (`GB-O7`); `flag` and `signal.NotifyContext` CLI mechanics → `go/standard-library/command-line-programs.md`.

## Problem
Developers coming from Java, C#, or Node.js often scaffold Go repositories with deep, empty trees (`pkg/`, `models/`, `controllers/`, `services/`, `repositories/`) or copy unofficial boilerplate templates before writing any logic. Because Go forbids import cycles and treats every directory as a distinct package namespace, horizontal technical layers quickly produce stuttering names (`model.User`, `controller.UserController`), wide exported APIs, circular-import workarounds, and `common/` dumping grounds. Meanwhile, wiring dependencies through package-level globals or `init()` functions hides startup order, breaks `t.Parallel()` tests, and causes `log.Fatal` or `os.Exit` calls deep in the app to skip deferred cleanups.

## Mental model
**Analogy:** Organize a Go repository like a workshop rather than a department store. Start with one workbench (files at the module root). When you build tools only your own workshop should touch, lock them in the back room (`internal/`). When you ship multiple finished machines or keep blueprints alongside them, give each machine its own front bay (`cmd/<name>/`). Every machine is assembled on the workbench at startup from explicit parts handed in by constructor — never pulled secretly from shared wall hooks (`init()` and globals).

**Artifact:** Official server repository layout from `go.dev/doc/modules/layout` paired with `main` → `run` wiring ✅[^layout]:
```text
project-root/
├── go.mod
├── cmd/
│   ├── api-server/
│   │   └── main.go          # thin main() -> run(ctx, args, getenv, stdin, stdout, stderr)
│   └── worker/
│       └── main.go
├── internal/
│   ├── auth/                # vertical capability packages (private to this module)
│   ├── billing/
│   └── postgres/            # infrastructure adapters depending inward on domain types
└── deployments/             # non-Go assets stay cleanly separated from cmd/ and internal/
```

## How it works
1. **Start flat and follow the seven official layouts.** The Go team's layout guide defines a progression that adds directories only when a concrete need appears ✅[^layout]:
   - **Basic package** or **basic command:** `go.mod` and all `.go` files directly in the repository root.
   - **Supporting private packages:** add `internal/` so the Go compiler prevents external modules from importing private helpers, letting you refactor freely ✅[^layout].
   - **Multiple public packages:** place each public library package in its own subdirectory directly under the root (`auth/`, `metrics/`) ✅[^layout]. None of the guide's layouts uses a `pkg/` directory; the guide gives no reason, it simply never introduces one ✅[^layout]. (An extra `pkg/` element lengthens every import path and the compiler attaches no meaning to it — this doc's reasoning, not a statement from the guide.)
   - **Multiple commands** or **packages + commands:** place each `package main` in `cmd/<binary>/main.go` and share private code via `internal/` ✅[^layout].
   - **Server project:** keep server implementation packages inside `internal/` and entry points in `cmd/<name>/`, separating Go code from non-Go deployment/config directories; if a package becomes broadly reusable, extract it into its own library module rather than turning the server repo into a mixed library ✅[^layout].
2. **Default to one module per repository.** The Go module source guide recommends one `go.mod` at the repository root as the simplest model to maintain ✅[^managing-source] ✅[^wiki-mod]. Multi-module repositories (nested `go.mod` files versioned with directory-prefixed Git tags such as `sub/dir/v1.2.3`) are justified only when submodules genuinely need independent release lifecycles or isolated dependency graphs ✅[^managing-source] ✅[^wiki-mod].
3. **Size packages by cohesion and domain, not horizontal layers.** Group tightly coupled types in one package so they share unexported internals without bloating the exported surface. Google's Go Style Best Practices offers what this doc calls the **two-package test**: if callers must import both packages to use either in any meaningful way, combining them is usually right ✅[^google-bp]. Name packages for what they *provide* (not `util`, `common`, `types`, or `interfaces`) and avoid names that collide with common local variables (prefer `usercount` over `count`) ✅[^blog-pkg] ✅[^google-decisions] ✅[^crc].
4. **Keep dependency arrows acyclic and pointing inward.** Organize `internal/` packages either vertically by business capability (`internal/orders/`, `internal/auth/`) or with a dependency-driven split where pure domain types sit at the core with zero infrastructure imports and adapter packages (`internal/postgres/`, `internal/httpapi/`) depend inward on the domain; consumers declare small interfaces for only the methods they call (`GB-A1`) ✅[^crc] ✅[^google-decisions].
5. **Wire the application explicitly via `main` → `run` → `NewServer`.** Keep `cmd/<app>/main.go` minimal: `main()` calls `run(ctx, os.Args, os.Getenv, os.Stdin, os.Stdout, os.Stderr)` (or a `lookupEnv func(string) (string, bool)` matching `os.LookupEnv`), prints any returned error to `os.Stderr`, and calls `os.Exit(1)` once at the very end ✅[^ryer]. Inside `run`, register `signal.NotifyContext`, open dependencies, construct the top-level `http.Handler` via an explicit `NewServer(logger, cfg, stores...)` function that takes every dependency as an argument and returns an `http.Handler` ✅[^ryer] (instead of global state that clients cannot control ✅[^google-bp]), start the server, and shut it down gracefully when the context is cancelled ✅[^ryer]; the order of shutdown steps is `GB-O7`.

## Worked example
A minimal `cmd/orders-api/main.go` demonstrating `main` → `run` → explicit constructor wiring with `defer` safety and parallel testability ✅[^ryer]:

```go
package main

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
)

func main() {
	ctx := context.Background()
	if err := run(ctx, os.Args[1:], os.LookupEnv, os.Stdin, os.Stdout, os.Stderr); err != nil {
		fmt.Fprintf(os.Stderr, "orders-api: %v\n", err)
		os.Exit(1)
	}
}

func run(
	ctx context.Context,
	args []string,
	lookupEnv func(string) (string, bool),
	stdin io.Reader,
	stdout, stderr io.Writer,
) error {
	ctx, stop := signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)
	defer stop()

	addr, ok := lookupEnv("LISTEN_ADDR")
	if !ok || addr == "" {
		addr = ":8080"
	}
	logger := slog.New(slog.NewJSONHandler(stderr, nil))
	// Construct concrete dependencies explicitly; no globals, no init():
	// db, err := openDB(ctx, dsn); if err != nil { return err }; defer db.Close()
	// srv := newServer(logger, addr, db)
	// Serve, await ctx.Done(), call srv.Shutdown(shutdownCtx), then return so defers run.
	logger.Info("configured", "addr", addr, "argc", len(args))
	_ = stdin
	_ = stdout
	return nil
}
```

Why every piece pays off:
- If `openDB` or config parsing fails, `run` returns an `error`, every `defer` inside `run` executes before `main` calls `os.Exit(1)`, which itself would skip deferred functions ✅[^google-decisions] ✅[^ryer].
- An integration test can call `run(t.Context(), []string{}, fakeEnv, ...)` inside `t.Parallel()` without mutating process-global environment variables (unlike `t.Setenv`, which forbids `t.Parallel()`) ✅[^ryer].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Copying the unofficial `golang-standards/project-layout` template (`pkg/`, `init/`, `build/`, etc.) | Bloats import paths and creates speculative empty folders with no compiler benefit | Russ Cox opened an issue on that repository titled "this is not a standard Go project layout" and noted that Go repositories tend to be much simpler ✅[^issue-117]; `go.dev/doc/modules/layout` omits `pkg/` entirely ✅[^layout] |
| Naming a binary directory `cmd/main/` or `cmd/cmd/` | `go build ./cmd/main` writes an executable literally named `main` | `go build` names the executable after the last non-major-version element of the package import path ✅[^cmd-go-build] |
| Putting a shared helper in `foo/internal/bar` and importing it from `baz/` | Compile error: `use of internal package ... not allowed` | `internal/` restricts imports to the tree rooted at its immediate parent directory, not the entire module (`go/packages-modules/packages-and-initialization.md`); the layout guide states the outer limit: other projects cannot import code from an `internal` directory ✅[^layout] |
| Calling `log.Fatal` or `flag.ExitOnError` inside `run()` | Deferred cleanups (`db.Close`, `stop()`) are skipped immediately | `os.Exit` terminates the process without running deferred functions ✅[^google-decisions] |
| Placing every application struct into one `internal/model/` package | Every package imports `internal/model`, creating a high-fan-in coupling hub and wide rebuilds | Horizontal grouping scatters domain behavior away from its data; prefer domain-owned types inside capability packages |
| Tagging a nested module in a multi-module repo as `v1.2.0` instead of `submod/v1.2.0` | Consumers requesting `example.com/repo/submod@v1.2.0` cannot resolve it | Subdirectory modules require tags prefixed with the module's relative directory path ✅[^managing-source] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Flat root layout vs. `cmd/` + `internal/` | Flat root gives zero nesting and shortest `go install` paths for small tools/libraries ✅[^layout] | Server repos with non-Go files or multiple binaries become cluttered without `cmd/` + `internal/` ✅[^layout] |
| Vertical capability packages (`internal/orders/`) vs. dependency-driven adapters (`internal/postgres/`) | Vertical slices keep feature edits in one package; adapter packages isolate infrastructure cleanly | Mixing both without a clear dependency direction risks circular imports |
| Explicit constructor wiring in `run()` vs. DI frameworks (`wire`, `fx`) | Explicit wiring is done "without any magic", and a forgotten or misordered dependency shows up as a Go type error ✅[^ryer]; it needs no framework dependency | Very large applications with dozens of services accumulate wiring boilerplate in `run()` |
| Single-module repo vs. multi-module repo | Single `go.mod` gives atomic refactors, one tag series, and simpler CI ✅[^managing-source] ✅[^wiki-mod] | All packages share one version series and `go.mod` dependency graph ✅[^managing-source] |

## Takeaways
- Follow `go.dev/doc/modules/layout`: start flat at the root, put private packages in `internal/`, put executables in `cmd/<name>/`, and omit `pkg/`. [rule-candidate]
- Default to one `go.mod` per repository unless submodules genuinely require independent versioning. [rule-candidate]
- Organize packages by domain capability and cohesion (the two-package test) rather than horizontal `models/`/`controllers/`/`services/` layers. [rule-candidate]
- Keep `main()` thin by delegating to `run(ctx, args, lookupEnv, stdin, stdout, stderr) error` and explicit constructors, keeping `os.Exit` strictly in `main()` and avoiding `init()` and mutable globals. [rule-candidate]

## Verification status
- Verified: 37 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- [Organizing a Go module](https://go.dev/doc/modules/layout) — Go team, 2023 (living). Rank 1. Backs: Mental model, How it works 1, Edge cases, Trade-offs. [^layout]
- [Command go: Compile packages and dependencies](https://pkg.go.dev/cmd/go#hdr-Compile_packages_and_dependencies) — Go team, Go 1.27. Rank 1. Backs: Edge cases (executable named after the last import-path element). [^cmd-go-build]
- [Managing module source](https://go.dev/doc/modules/managing-source) — Go team, living. Rank 1. Backs: How it works 2, Edge cases (multi-module tags), Trade-offs. [^managing-source]
- [Go Wiki: Modules](https://go.dev/wiki/Modules) — Go Wiki, living. Rank 3. Backs: How it works 2, Trade-offs (single-module vs multi-module repos). [^wiki-mod]
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments) — Go Wiki, living. Rank 3. Backs: How it works 3–4 (package naming, consumer-side interfaces). [^crc]
- [Package names](https://go.dev/blog/package-names) — Sameer Ajmani, Go blog, 2015. Rank 4. Backs: How it works 3 (naming packages for what they provide). [^blog-pkg]
- [Go Style Decisions](https://google.github.io/styleguide/go/decisions) — Google, living (2022). Rank 4. Backs: How it works 3–4 (package naming, interfaces), Worked example and Edge cases (`os.Exit` skips deferred functions, "Don't panic"). [^google-decisions]
- [Go Style Best Practices](https://google.github.io/styleguide/go/best-practices) — Google, living (2022). Rank 4. Backs: How it works 3 (package size: the two-package test), How it works 5 (global state). [^google-bp]
- [How I write HTTP services in Go after 13 years](https://grafana.com/blog/2024/02/09/how-i-write-http-services-in-go-after-13-years/) — Mat Ryer, Grafana Labs blog, 2024. Rank 4. Backs: How it works 5, Worked example, Trade-offs (`main` → `run` → `NewServer` wiring). [^ryer]
- [Issue #117: this is not a standard Go project layout](https://github.com/golang-standards/project-layout/issues/117) — Russ Cox (`rsc`), GitHub issue, 2021. Rank 6. Backs: Edge cases (status of `golang-standards/project-layout`). [^issue-117]

## Related
- `go/packages-modules/packages-and-initialization.md` — package visibility, `internal/` mechanics, and initialization order.
- `go/packages-modules/modules-and-dependencies.md` — `go.mod`, MVS, `/v2` paths, and `go.work`.
- `go/best-practices/services-and-operations.md` — graceful shutdown order (`GB-O7`) and debug listeners (`GB-O5`).
- `go/standard-library/command-line-programs.md` — `flag.FlagSet`, exit codes, and `signal.NotifyContext`.
- `go/best-practices/style-guides-comparison.md` — package naming, `init()`, and global-state rules across style guides.
- `go/packages-modules/starting-a-new-project.md` — the day-one checklist for a new module.
- `go/packages-modules/service-with-internal-modules.md` — one service whose `internal/` holds many business modules.
- `go/packages-modules/service-structure-deep-dive.md` — how that layout is chosen: each rejected option and what it cost in a lab.
- `go/packages-modules/service-transports-and-integrations.md` and `go/packages-modules/service-messaging-and-outbox.md` — where handlers, WebSocket, brokers, external APIs and a second binary go.
- `go/packages-modules/service-configuration.md` — configuration loaded once in `run`, one struct per owner.
