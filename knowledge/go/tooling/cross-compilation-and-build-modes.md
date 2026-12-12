---
schema: knowledge-doc/v1
type: reference
topic: go/tooling
status: verified
applies-to: ["Go 1.21–1.27 (GOPPC64=power10: Go ≥ 1.21; GOARM softfloat/hardfloat: Go ≥ 1.22; GOARM64 and GORISCV64: Go ≥ 1.23; GORISCV64=rva23u64: Go ≥ 1.25)"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [go, golang, cross-compilation, goos, goarch, goamd64, goarm64, buildmode, plugin, embed, cgo, reproducible-builds]
ranked-sources: true
---

# Go cross-compilation, microarchitecture targets, build modes, and go:embed

## Summary
**TL;DR:** Exact lookup tables for cross-compiling Go (`GOOS`/`GOARCH`, `go tool dist list`, and the rule that `CGO_ENABLED` defaults to `0` whenever target differs from host), CPU microarchitecture environment variables (`GOAMD64`, `GOARM64`, `GOARM`, `GO386`, `GOPPC64`, `GORISCV64`), all eight `-buildmode` outputs (with `plugin`'s strict build-identity and non-unloading constraints), and `//go:embed` compile-time rules (`all:`, forbidden symlinks/`..`/nested `go.mod`).
**Use this when:** setting target CPU instruction levels in release pipelines, choosing a `-buildmode` (`pie`, `c-shared`, `c-archive`, `plugin`), diagnosing cross-compilation cgo failures, or embedding files with `//go:embed`.
**Not this doc:** general `go` subcommands, `-ldflags`, `-trimpath`, `//go:build` constraints, `go vet`, and `go fix` → `go/tooling/go-command-and-build-reference.md`; CI static-binary practices (`CGO_ENABLED=0`, `-tags netgo,osusergo`, `-trimpath`) → `go/best-practices/tooling-and-ci.md` (`GB-L8`, `GB-L9`); cgo pointer rules → `go/low-level/unsafe-and-cgo.md`; `embed.FS` consumption through `io/fs` → `go/standard-library/files-and-filesystems.md`.

## Scope
Covers Go's cross-compilation defaults (`cmd/go`, `cmd/cgo`, `cmd/dist`), microarchitecture environment variables (`cmd/go`, Go Wiki Minimum Requirements, Go 1.21–1.25 release notes), all eight `-buildmode` modes (`cmd/go`, `plugin`), and `//go:embed` rules (`embed`) as of Go 1.27, with `dist list`, `CGO_ENABLED` cross-compile defaults, `-buildmode=pie`, and `//go:embed` vs `all:` also run offline in `golang:1.27.4` (`research/go/go-expansion-2026-12-12/`) on 2026-12-12 ✅[^lab].

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Cross-compilation | Building an executable for a different OS or CPU (`GOOS`/`GOARCH`) than the build machine (`GOHOSTOS`/`GOHOSTARCH`) | Printing a book in one country using another country's paper size |
| Microarchitecture level | A minimum baseline of CPU instruction-set extensions (for example, AVX2 in `GOAMD64=v3`) | Requiring a kitchen to have a convection oven before using a recipe |
| PIE | Position Independent Executable, allowing the OS to randomize its memory address (ASLR) | A modular stage that can be placed anywhere in the hall |

## Catalog

### Cross-compilation & `CGO_ENABLED` defaults

| Setting / Command | Value / Rule | Effect |
|---|---|---|
| `go tool dist list` | Lists all supported `GOOS/GOARCH` pairs ✅[^cmd-dist]; `-json` prints `GOOS`, `GOARCH`, `CgoSupported`, `FirstClass` (and `Broken` when set) per port, and `-broken` also lists ports marked broken ✅[^dist-src] | Authoritative list for the installed Go toolchain |
| `CGO_ENABLED` (native build) | Defaults to `1` when `GOOS == GOHOSTOS && GOARCH == GOHOSTARCH`, cgo is supported, and a C compiler is found (else `0`) ✅[^cmd-go-env] ✅[^cmd-cgo] | Enables cgo and race detector natively |
| `CGO_ENABLED` (cross-compile) | Defaults to `0` whenever `GOOS != GOHOSTOS \|\| GOARCH != GOHOSTARCH` ✅[^cmd-go-env] ✅[^cmd-cgo] | Pure-Go cross-compilation works out of the box; enabling cgo requires `CGO_ENABLED=1` plus a target C cross-compiler in `CC` (and `CXX` for C++) ✅[^cmd-cgo] |

### Microarchitecture target environment variables

| Variable | Target `GOARCH` | Valid Values | Default | Build Tags & Notes |
|---|---|---|---|---|
| `GOAMD64` | `amd64` | `v1`, `v2`, `v3`, `v4` ✅[^cmd-go-env] ✅[^min-req] | `v1` ✅[^cmd-go-env] | `v2` (adds, among others, SSE4.2/POPCNT/CMPXCHG16B), `v3` (adds, among others, AVX2/BMI2/FMA/LZCNT), `v4` (AVX-512); the binary checks the level at startup and fails on older CPUs ✅[^min-req]; `v1`–`v3` set the `amd64.v1`–`amd64.v3` feature tags (each level also sets the lower ones) ✅[^cmd-go-bc] |
| `GOARM64` | `arm64` | `v8.0`–`v8.9`, `v9.0`–`v9.5`, optional `,lse` and/or `,crypto` (Go 1.23+) ✅[^cmd-go-env] ✅[^go123] | `v8.0` ✅[^cmd-go-env] | Enables ARMv8/v9 features, Large System Extensions, and crypto instructions ✅[^cmd-go-env]; sets `arm64.vN.M` feature tags ✅[^cmd-go-bc] |
| `GOARM` | `arm` (32-bit) | `5`, `6`, `7`, optional `,softfloat` or `,hardfloat` (Go 1.22+) ✅[^cmd-go-env] ✅[^go122] | `7` when the Go tools are not built on an arm system (a cross-compiler); auto-detected otherwise ✅[^cmd-go-env] ✅[^go121] | `5` software FP, `6` VFPv1, `7` VFPv3 ✅[^min-req]; sets `arm.5`/`arm.6`/`arm.7` feature tags ✅[^cmd-go-bc] |
| `GO386` | `386` | `sse2`, `softfloat` ✅[^cmd-go-env] | `sse2` ✅[^cmd-go-env] | `softfloat` emulates floating point in software ✅[^min-req]; `sse2` sets the `386.sse2` feature tag ✅[^cmd-go-bc] |
| `GOPPC64` | `ppc64`, `ppc64le` | `power8`, `power9`, `power10` (Go 1.21+) ✅[^cmd-go-env] ✅[^go121] | `power8` ✅[^cmd-go-env] | `power10` enables Power10 prefixed/PC-relative instructions on Linux ✅[^go121] |
| `GORISCV64` | `riscv64` | `rva20u64`, `rva22u64` (Go 1.23+), `rva23u64` (Go 1.25+) ✅[^cmd-go-env] ✅[^go123] ✅[^go125] | `rva20u64` ✅[^cmd-go-env] | Selects RISC-V user-mode application profile ✅[^go123] ✅[^go125] |

### Build modes (`go build -buildmode=<mode>`)

| Mode | Input Packages | Output | Key Constraints |
|---|---|---|---|
| `default` | `main` and non-`main` | Executables for `main`, `.a` archives (cached) for non-`main` ✅[^cmd-go-bm] | Standard `go build` behavior |
| `archive` | Non-`main` (`main` ignored) | Go `.a` package archive files ✅[^cmd-go-bm] | For Go compiler consumption only |
| `exe` | `main` (non-`main` ignored) | Standard executables ✅[^cmd-go-bm] | Non-`main` packages are ignored ✅[^cmd-go-bm] |
| `pie` | `main` (non-`main` ignored) | Position Independent Executables (supports full ASLR) ✅[^cmd-go-bm] | May require external linker/cgo on some targets |
| `c-archive` | Exactly one `main` package | C static library (`.a`/`.lib`) + `.h` header exposing cgo `//export` functions ✅[^cmd-go-bm] | Requires cgo ✅[^cmd-go-bm] |
| `c-shared` | Exactly one `main` package | C shared library (`.so`/`.dylib`/`.dll`) + `.h` header exposing `//export` (on `wasip1`, WASI reactor with `//go:wasmexport`) ✅[^cmd-go-bm] | Requires cgo on OS targets ✅[^cmd-go-bm] |
| `shared` | Non-`main` (`main` ignored) | Single Go shared library consumed via `-linkshared` ✅[^cmd-go-bm] | Supported only on `linux/386`, `linux/amd64`, `linux/arm`, `linux/arm64`, `linux/ppc64`, `linux/ppc64le`, `linux/s390x` (gc compiler) ✅[^platform-src] |
| `plugin` | `main` (non-`main` ignored) | Dynamically loadable Go plugin (`.so`) opened via `plugin.Open` ✅[^cmd-go-bm] | Linux, FreeBSD, macOS only (not Windows); cannot be unloaded; strict toolchain/flag/dep identity required ✅[^plugin-pkg] |

### `//go:embed` compile-time rules (`embed` package)

| Aspect | Rule | Notes |
|---|---|---|
| Target variable types | Package-level `var` (never `const`, never function-local) of type `string`, `[]byte`, or `embed.FS` (or alias) ✅[^embed-pkg] | `string` and `[]byte` require `import _ "embed"` and must match **exactly one file** ✅[^embed-pkg] |
| Multiple patterns | Supported on `embed.FS` via space-separated patterns or multiple `//go:embed` lines on one `var` ✅[^embed-pkg] | Patterns always use forward slashes `/` even on Windows ✅[^embed-pkg] |
| Dotfiles and `_` entries | Excluded by default when embedding a directory; prefix pattern with `all:` (e.g. `//go:embed all:assets`) to include them ✅[^embed-pkg] | Empty directories are never embedded ✅[^embed-pkg] |
| Forbidden paths | Cannot start/end with `/`, contain `.` or `..`, escape the module root, match `.git` or `vendor`, cross into a subdirectory with its own `go.mod`, or match symlinks / irregular files ✅[^embed-pkg] | Violations fail compilation (`cannot embed irregular file`, etc.) ✅[^embed-pkg] |
| Mutability & concurrency | `embed.FS` is read-only, immutable, and goroutine-safe (`fs.FS`, `fs.ReadFileFS`, `fs.ReadDirFS`) ✅[^embed-pkg] | An embedded `[]byte` var is a normal mutable slice at runtime — copy before mutating |

## Lookup notes
- **`plugin` package fragility in production:** The `plugin` package documentation warns that runtime crashes are likely unless the host binary and every `.so` plugin are built with the **exact same Go toolchain version, build tags, `-trimpath`/flags, and identical versions of all shared packages**; moreover, a loaded plugin is initialized once and can never be closed or unloaded ✅[^plugin-pkg]. For extensible architectures, prefer separate processes over RPC/gRPC or WebAssembly (`go/low-level/webassembly.md`).
- **Reproducible cross-compiled builds:** Combine `CGO_ENABLED=0` (when no C libraries are needed) with `-trimpath` (strips local filesystem paths) and explicit `-buildvcs` handling (`go/best-practices/tooling-and-ci.md`, `GB-L8`, `GB-L9`).
- **Checking CPU level compatibility:** Raising `GOAMD64=v3` or `GOARM64=v8.2` can speed up crypto, math, and vectorizable loops on modern cloud CPUs, but a binary built with `v3` checks the level at startup and fails on a `v1`/`v2` host ✅[^min-req].
- **`GOARM` default when cross-compiling — the Go Wiki is stale:** Go Wiki: Minimum Requirements (Rank 3) still lists `GOARM=6` as the default when cross compiling ✅[^min-req]. The Rank 1 sources govern: `cmd/go` gives `7` for a toolchain not built on an arm system ✅[^cmd-go-env], and the Go 1.21 release notes say the cross-compiler default became `7` in Go 1.21 ✅[^go121]. Set `GOARM=6` (or `5`) explicitly for ARMv6 targets such as the original Raspberry Pi.
- **Observed Go 1.27.4 lab checks (`linux/amd64`):** `go tool dist list` returned `47` supported `GOOS/GOARCH` pairs; native `go env CGO_ENABLED` printed `1` while `GOOS=linux GOARCH=arm64 go env CGO_ENABLED` printed `0`; `go build -buildmode=pie` exited `0`; and `//go:embed assets` embedded only `[assets/visible.txt]` while `//go:embed all:assets` embedded `[assets/.hidden.txt assets/_under.txt assets/visible.txt]` ✅[^lab].

## Takeaways
- Rely on `CGO_ENABLED=0` being automatic when cross-compiling pure Go; set `CGO_ENABLED=1` and `CC=<cross-gcc>` only when cgo is genuinely required. [rule-candidate]
- Match `GOAMD64` / `GOARM64` strictly to the oldest CPU in your deployment fleet, because binaries built for a higher level fail at startup on older CPUs. [rule-candidate]
- Avoid `-buildmode=plugin` for third-party or independently released extensions; use out-of-process RPC or WebAssembly (`wasip1` / `-buildmode=c-shared`) instead. [rule-candidate]
- Remember `//go:embed` skips dotfiles/underscores unless prefixed with `all:`, rejects symlinks and nested `go.mod` directories at compile time, and produces a mutable slice for `[]byte` targets.

## Verification status
- Verified: 66 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- `go/lab-setup.md` — offline Go 1.27.4 lab (`golang:1.27.4`, `linux/amd64`, `--network none`, 2026-12-12). Programs and captured output: `research/go/go-expansion-2026-12-12/out/run.txt`. [^lab]
- [Command go: Environment variables](https://pkg.go.dev/cmd/go#hdr-Environment_variables) — Go team, Go 1.27. Rank 1. Backs: `CGO_ENABLED` defaults and microarchitecture variables (`GOAMD64`, `GOARM64`, `GOARM`, `GO386`, `GOPPC64`, `GORISCV64`). [^cmd-go-env]
- [Command go: Build modes](https://pkg.go.dev/cmd/go#hdr-Build_modes) — Go team, Go 1.27. Rank 1. Backs: all eight `-buildmode` modes. [^cmd-go-bm]
- [Command go: Build constraints](https://pkg.go.dev/cmd/go#hdr-Build_constraints) — Go team, Go 1.27. Rank 1. Backs: architecture feature build tags (`amd64.vN`, `arm64.vN.M`, `arm.N`, `386.sse2`). [^cmd-go-bc]
- [Command cgo](https://pkg.go.dev/cmd/cgo) — Go team, Go 1.27. Rank 1. Backs: `CGO_ENABLED` native vs cross-compile rules and `CC`/`CXX`. [^cmd-cgo]
- [Command dist](https://pkg.go.dev/cmd/dist) — Go team, Go 1.27. Rank 1. Backs: `go tool dist list`. [^cmd-dist]
- [cmd/dist/build.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/cmd/dist/build.go) — Go team, 2026. Rank 1. Backs: `dist list` `-json` fields and `-broken` (`cmdlist`). [^dist-src]
- [internal/platform/supported.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/internal/platform/supported.go) — Go team, 2026. Rank 1. Backs: platforms supporting `-buildmode=shared` (`BuildModeSupported`). [^platform-src]
- [Package plugin](https://pkg.go.dev/plugin) — Go team, Go 1.27. Rank 1. Backs: `plugin` platform limits, non-unloading, and strict build-identity requirement. [^plugin-pkg]
- [Package embed](https://pkg.go.dev/embed) — Go team, Go 1.27. Rank 1. Backs: `//go:embed` rules, `all:`, forbidden paths/symlinks, and `embed.FS` properties. [^embed-pkg]
- [Go 1.21 Release Notes](https://go.dev/doc/go1.21) — Go team, 2023. Rank 1. Backs: `GOPPC64=power10`, cross-compiler `GOARM` default `7`. [^go121]
- [Go 1.22 Release Notes](https://go.dev/doc/go1.22) — Go team, 2024. Rank 1. Backs: `GOARM` `,softfloat`/`,hardfloat`. [^go122]
- [Go 1.23 Release Notes](https://go.dev/doc/go1.23) — Go team, 2024. Rank 1. Backs: `GOARM64` and `GORISCV64`. [^go123]
- [Go 1.25 Release Notes](https://go.dev/doc/go1.25) — Go team, 2025. Rank 1. Backs: `GORISCV64=rva23u64`. [^go125]
- [Go Wiki: Minimum Requirements](https://go.dev/wiki/MinimumRequirements) — Go Wiki, living. Rank 3. Backs: microarchitecture instruction baselines (`GOAMD64`, `GOARM`, `GO386`), startup failure on older CPUs, and the stale `GOARM=6` cross-compile default kept in Lookup notes. [^min-req]

## Related
- `go/tooling/go-command-and-build-reference.md` — `go` subcommands, `-ldflags`, `-trimpath`, and `//go:build` constraints.
- `go/best-practices/tooling-and-ci.md` — release flags (`GB-L8`) and static binaries (`GB-L9`).
- `go/low-level/unsafe-and-cgo.md` — cgo mechanics and pointer rules.
- `go/low-level/webassembly.md` — `GOOS=wasip1` and `//go:wasmexport` reactors.
- `go/standard-library/files-and-filesystems.md` — using `embed.FS` through `io/fs`.
