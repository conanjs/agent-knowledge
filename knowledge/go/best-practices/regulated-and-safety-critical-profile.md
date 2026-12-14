---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4), reproducible-build check of 2026-12-14, linux/amd64 in the golang:1.27.4 image", "TinyGo v0.45.0 (documentation only, not run)", "IEC 61508-3:2010, DO-178C and DO-330 as described by their publishers' pages on 2026-12-14", "web search for a qualified Go toolchain on 2026-12-14"]
last-verified: 2026-12-14
last-updated: 2026-12-14
tags: [go, golang, best-practices, regulated, safety-critical, functional-safety, iso-26262, iec-61508, do-178c, do-330, tool-qualification, fips-140-3, govulncheck, reproducible-builds, trimpath, tinygo, embedded]
ranked-sources: true
---

# Go best practices: a profile for regulated, safety-critical and embedded work

## Summary
**TL;DR:** Four decisions for Go under regulation. For a certified safety function (ISO 26262, IEC 61508, DO-178C) Go is **Not Applicable**: these regimes put requirements on the tools that build the software ✅[^iec] ✅[^rtca], a Rust compiler holds such a qualification ✅[^ferrocene], and a search on 2026-12-14 found no qualified Go toolchain, an unconfirmed absence ✅[^search]. Regulated work that is not safety-certified can use what Go ships: FIPS 140-3 mode, govulncheck, and reproducible builds; `CGO_ENABLED=0 go build -trimpath` gave the same SHA-256 from two folders in Go 1.27.4 ✅[^lab]. For microcontrollers, TinyGo is the Go compiler to look at, from its documentation only ✅[^tinygo-home].
**Use this when:** someone proposes Go for automotive, industrial, medical or avionics software, an audit asks how a Go binary was built and what it contains, or a project wants Go on a microcontroller.
**Not this doc:** FIPS 140-3 switches and module versions → `go/standard-library/fips-140-3-mode.md`; vulnerability scanning → `go/tooling/vulnerability-scanning-with-govulncheck.md`; release build flags → `go/best-practices/tooling-and-ci.md` (`GB-L8`, `GB-L9`); the garbage collector → `go/runtime/memory-allocation-and-gc.md`.

## Scope
The profile covers four practices, `GB-R1` to `GB-R4`. "Not Applicable" means that nothing in this knowledge base is a route to certifying Go code: a team that must certify either picks a language with a qualified toolchain or qualifies a toolchain itself, which these docs do not cover. The reproducible-build check ran on 2026-12-14 in the `golang:1.27.4` image, offline ✅[^lab]; the safety standards are described from their publishers' pages, not from the standards' texts, which are sold. TinyGo was not run.

How to read the **Applies** column: `safety` (a function certified under a functional-safety or airworthiness standard), `regulated` (audited, not safety-certified: cryptography rules, supply-chain evidence), `embedded` (a microcontroller target).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Tool qualification | Evidence, accepted by an assessor, that a tool such as a compiler can be trusted in a safety-related build | A calibration certificate for the torque wrench used on an aircraft |
| Qualified toolchain | A compiler sold with that evidence, for example a certificate from a certification body | A wrench delivered with its calibration certificate |
| Reproducible build | The same sources give byte-identical output every time | Two bakers following one recipe and producing identical loaves |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| `GOFIPS140` at build time, `GODEBUG=fips140=on` or `only`, the module versions and their certificates | `go/standard-library/fips-140-3-mode.md`; `GB-X12` in `go/best-practices/security.md` |
| govulncheck, pinned, in CI | `go/tooling/vulnerability-scanning-with-govulncheck.md` |
| `-trimpath`, `-ldflags '-X …'`, `-s -w`, static binaries | `go/best-practices/tooling-and-ci.md` (`GB-L8`, `GB-L9`) |
| Report the module version and `vcs.revision` from `debug.ReadBuildInfo` | `go/best-practices/services-and-operations.md` (`GB-O9`) |
| Tune `GOGC` and `GOMEMLIMIT` | `go/runtime/memory-allocation-and-gc.md` |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-R1` | A safety function to certify under ISO 26262, IEC 61508 or DO-178C | Not Applicable for Go: choose a language with a qualified toolchain, or plan and fund the qualification of a Go toolchain before writing the code | safety | IEC 61508-3 sets requirements for support tools, language translators included ✅[^iec]; RTCA lists DO-330, on tool qualification, beside DO-178C ✅[^rtca]; Ferrocene, a Rust toolchain, was qualified by TÜV SÜD ✅[^ferrocene]; no qualified Go toolchain found as of 2026-12-14, an unconfirmed absence ✅[^search] |
| `GB-R2` | Cryptography that an audit requires to be FIPS 140-3 validated | Build and run in Go's FIPS 140-3 mode, as `go/standard-library/fips-140-3-mode.md` describes | regulated | The switches, module versions and the calls that fail under `fips140=only` are in that doc and in `GB-X12` |
| `GB-R3` | An audit asks what is in a binary, whether it has known vulnerabilities, and whether it can be rebuilt | Build pure-Go binaries with `CGO_ENABLED=0 go build -trimpath` from a clean tagged checkout; keep the `go version -m` output and a govulncheck report with each release | regulated | The same module built from two folders: identical SHA-256 with `CGO_ENABLED=0 go build -trimpath`, different with a plain `go build` ✅[^lab]; the Go toolchain is perfectly reproducible since Go 1.21 ✅[^rebuild] |
| `GB-R4` | Go wanted on a microcontroller | Evaluate TinyGo: check the board, the packages and the memory and scheduler options first; not for certified safety functions (`GB-R1`) | embedded | A separate compiler and runtime built on LLVM ✅[^tinygo-what], for over 150 boards ✅[^tinygo-home]; all major language features with some details missing, and many standard packages do not compile ✅[^tinygo-lang] |

## Lookup notes

### `GB-R1` Certified safety functions: Not Applicable
**Why:** functional-safety and airworthiness standards regulate the tools as well as the code. IEC 61508-3:2010, the software part of IEC 61508, applies to software used to develop a safety-related system as well as software inside one, and sets requirements for the support tools used to develop and configure such a system, language translators among them ✅[^iec]. For airborne software, RTCA's DO-178 page says DO-178C is referenced for use by the FAA's Advisory Circular AC 20-115D, and lists DO-330, *Software Tool Qualification Considerations*, under its software supplemental documents ✅[^rtca]. A qualified toolchain is something a vendor announces: Ferrous Systems reported on 2023-11-08 that TÜV SÜD had certified its Rust toolchain Ferrocene as qualified under ISO 26262, for systems up to ASIL D, and IEC 61508, calling it the first qualification of a Rust compiler ✅[^ferrocene].
**Evidence:** no qualified Go toolchain found as of 2026-12-14. Three web searches for a Go or TinyGo compiler qualified or certified under ISO 26262, IEC 61508 or DO-178C returned pages on qualified Ada and C/C++ toolchains, on validating a toolchain, on Go's garbage collector and on Ferrocene, and none naming a qualified Go or TinyGo toolchain; a counter-check for Ferrocene found its qualification at once ✅[^search]. This is an **unconfirmed absence**: certificate databases of certification bodies were not searched, and a vendor or user may hold a qualification that is not public ✅[^search].
**What the runtime adds:** the program text does not show everything that runs. Go's garbage collector is not part of the language specification, which only says that storage is managed by the language ✅[^gc-guide]; the standard collector runs mostly concurrently, but still has brief stop-the-world pauses between its phases, takes 25% of CPU during marking, and makes allocating goroutines assist it ✅[^gc-guide]; `GOMEMLIMIT` is a soft limit that the runtime does not guarantee under all circumstances ✅[^gc-guide]. TinyGo does not change the conclusion: its home page names no safety standard, and the search found no qualification for it ✅[^search] ✅[^tinygo-home].
**Exceptions:** whether a program written in Go falls inside a certification's scope (a test harness, a back-office service) is the assessor's decision; this profile does not make it.
**Check it:** ask the toolchain vendor for the certificate, its standard, level and qualified targets; with none, the row stands.
**Mechanism:** `go/runtime/memory-allocation-and-gc.md` (the collector).

### `GB-R3` Evidence an auditor can check
**Prefer:**
```sh
CGO_ENABLED=0 go build -trimpath -o app ./cmd/app   # from a clean, tagged checkout
go version -m app > app.buildinfo.txt
govulncheck -mode binary app > app.govulncheck.txt
```
**Why:** since Go 1.21 the Go toolchain is perfectly reproducible, its only relevant input being the source code; for a program without cgo, `CGO_ENABLED=0 go build -trimpath` gives a reproducible build, while a cgo program also needs a fixed host C toolchain; the Go project runs `gorebuild` nightly to rebuild its toolchain releases and posts the results at go.dev/rebuild ✅[^rebuild].
**Evidence:** one `package main` copied into two folders and built in each ✅[^lab]:

| Build | From folder `a` | From folder `b` | Folder path inside the binary |
|---|---|---|---|
| `go build`, no flags | `4fa2ecbc…` | `4f2efd77…` | found in `a`'s binary (`grep -c`: 1) |
| `CGO_ENABLED=0 go build -trimpath` | `e417fbf9…` | `e417fbf9…` | not found (`grep -c`: 0); `go version -m` shows `-trimpath=true` and `CGO_ENABLED=0` |

**Exceptions:** cgo programs (see Why); VCS stamping records `vcs.modified=true` for an unclean tree (`GB-O9`).
**Check it:** rebuild the tagged release on a second machine and compare `sha256sum` of the two binaries.
**Mechanism:** `go/best-practices/tooling-and-ci.md` (`GB-L8`).

### `GB-R4` TinyGo for microcontrollers
**Why:** TinyGo is a new compiler and runtime: it parses Go mostly with the standard library, optimizes and generates code with LLVM, and has its own memory allocator and scheduler ✅[^tinygo-what]; it targets embedded systems and WebAssembly and runs on over 150 microcontroller boards ✅[^tinygo-home].
**Limits to check first** (documentation only, not run):

| Area | What TinyGo documents |
|---|---|
| Language | All major features, some details missing ✅[^tinygo-lang] |
| Standard library | Many packages do not compile yet, and a package that compiles may not work entirely ✅[^tinygo-lang] |
| `reflect`, cgo | `reflect` re-implemented, partly; some cgo features unsupported or different ✅[^tinygo-lang] |
| `recover` | Not on WebAssembly; runtime panics cannot be recovered ✅[^tinygo-lang] |
| Memory | `-gc=none` (no memory manager: every allocation becomes a link error), `leaking` (never frees), `conservative` (mark/sweep, on all platforms) ✅[^tinygo-opts]; the collector is considerably slower than the standard Go one ✅[^tinygo-lang] |
| Goroutines | `-scheduler=none` removes goroutines and channels; `tasks` is an RTOS-like scheduler for non-WebAssembly targets; the default depends on the platform ✅[^tinygo-opts] |
| Panics | `-panic=abort` (default) prints and aborts, `trap` hits a trap instruction ✅[^tinygo-opts] |
| Version | v0.45.0 requires Go 1.26 or newer ✅[^tinygo-release] |

**Exceptions:** certified safety functions (`GB-R1`).
**Check it:** build the real program for the real `-target` and run it on the board; a list of compiling packages is not a list of working ones ✅[^tinygo-lang].
**Mechanism:** `go/low-level/webassembly.md` (the other small-target route).

## Takeaways
- Do not plan certified safety functions (ISO 26262, IEC 61508, DO-178C) in Go unless a vendor shows a toolchain qualification for your standard, level and target. [rule-candidate]
- For audited, not safety-certified, Go: FIPS 140-3 mode for cryptography, `CGO_ENABLED=0 go build -trimpath` from a tagged checkout, and the `go version -m` and govulncheck reports kept with each release. [rule-candidate]
- Treat TinyGo as a separate compiler with its own limits: test the real program on the real board.

## Verification status
- Verified: 40 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-14

## References
- `research/go/go-api-evolution-comments-2026-12-14/` — Part C of the lab of 2026-12-14 in `golang:1.27.4` (`golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, Go 1.27.4 linux/amd64), Docker Desktop 29.9.2 on Windows 11 x64, `--network none`: one module built in two folders, plain and with `CGO_ENABLED=0 go build -trimpath`, then `sha256sum`, `grep -c` for the folder path and `go version -m`. Script `scripts/run-repro.sh`, output `out/run-repro.txt`. [^lab]
- `research/go/go-api-evolution-comments-2026-12-14/README.md`, section "Search for a qualified Go toolchain (2026-12-14)" — the four web searches (queries, what came back), the pages opened, and what was not searched. [^search]
- [IEC 61508-3:2010](https://webstore.iec.ch/en/publication/5517) — IEC, 2010 (edition 2.0). Rank 1. Backs: `GB-R1` (applies to software used to develop a safety-related system; requirements for support tools, language translators among them). [^iec]
- [DO-178()](https://www.rtca.org/do-178/) — RTCA, living. Rank 1. Backs: `GB-R1` (DO-178C, referenced by FAA AC 20-115D; DO-330 Software Tool Qualification Considerations). [^rtca]
- [A Guide to the Go Garbage Collector](https://go.dev/doc/gc-guide) — Go team, living. Rank 1. Backs: `GB-R1` (the GC is not guaranteed by the specification; pauses, 25% CPU in marking, assists; `GOMEMLIMIT` is soft). [^gc-guide]
- [TinyGo](https://tinygo.org/) — TinyGo project, living. Rank 1. Backs: Summary (headline "A Go Compiler For Small Places"), `GB-R1` (no safety standard named), `GB-R4` (embedded systems and WebAssembly, over 150 boards). [^tinygo-home]
- [What is TinyGo exactly?](https://tinygo.org/docs/concepts/faq/what-is-tinygo/) — TinyGo project, living. Rank 1. Backs: `GB-R4` (new compiler and runtime, LLVM). [^tinygo-what]
- [Go language features](https://tinygo.org/docs/reference/lang-support/) — TinyGo project, living. Rank 1. Backs: `GB-R4` (features, standard library, `reflect`, cgo, `recover`, GC speed). [^tinygo-lang]
- [Important Build Options](https://tinygo.org/docs/reference/usage/important-options/) — TinyGo project, living. Rank 1. Backs: `GB-R4` (`-gc`, `-scheduler`, `-panic`). [^tinygo-opts]
- [Release 0.45.0](https://github.com/tinygo-org/tinygo/releases/tag/v0.45.0) — TinyGo project, 2026. Rank 1. Backs: `GB-R4` (requires Go 1.26 or newer). [^tinygo-release]
- [Perfectly Reproducible, Verified Go Toolchains](https://go.dev/blog/rebuild) — Russ Cox, Go blog, 2023. Rank 4. Backs: Summary, `GB-R3` (toolchain reproducible since Go 1.21; `CGO_ENABLED=0 go build -trimpath`; cgo needs a fixed C toolchain; gorebuild). [^rebuild]
- [Officially Qualified - Ferrocene](https://ferrous-systems.com/blog/officially-qualified-ferrocene/) — Ferrous Systems, 2023. Rank 4. Backs: `GB-R1` (ISO 26262, up to ASIL D, and IEC 61508 qualification certified by TÜV SÜD; first qualification of a Rust compiler). [^ferrocene]

## Related
- `go/standard-library/fips-140-3-mode.md` — FIPS 140-3 mode in detail.
- `go/tooling/vulnerability-scanning-with-govulncheck.md` — govulncheck.
- `go/best-practices/security.md` — the security catalog (`GB-X`).
- `go/best-practices/tooling-and-ci.md` — release builds.
