# Go API compatibility lab: SA1019 across packages and modules, and apidiff

Two checks for tracker item T-82 (Go API design):
1. Does staticcheck's SA1019 ("using a deprecated function, variable, constant or field") report a use of a function marked `Deprecated:` when the caller sits in the same package, in another package of the same module, or in a second module?
2. What does `golang.org/x/exp/cmd/apidiff` report for common breaking and non-breaking API changes, and does its verdict match what a client module's compiler says?

## Versions and machine

| Item | Value |
|---|---|
| Go | 1.27.4, official image `golang:1.27.4` (`golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`), linux/amd64 |
| staticcheck | 2026.2.2 (module `honnef.co/go/tools` v0.8.2), installed with `go install honnef.co/go/tools/cmd/staticcheck@2026.2.2` |
| apidiff | `golang.org/x/exp/cmd/apidiff` at `v0.0.0-20261201173642-769317750722` (the module's `latest` on 2026-12-02) |
| Machine | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), Docker Desktop 29.9.2 linux/amd64 engine: x86-64 Linux containers, not the arm64 macOS lab of the other Go docs |
| Run | 2026-12-02 08:18:37–08:19:28 UTC, with no network (`--network none`) |

## How to run

From the repository root, build the image of `Dockerfile` (the pinned Go image plus the two tools; it needs the module proxy once), then run the lab with no network:

```sh
docker build -t lab-go-tools:1 research/go/api-compat-lab
docker run --rm --network none -v "$PWD/research/go/api-compat-lab:/lab:ro" lab-go-tools:1 sh /lab/run.sh
```

On Windows PowerShell, give the mount as `-v "${PWD}\research\go\api-compat-lab:/lab:ro"`.

`run.sh` copies the folder to `/tmp/work` and never writes to the mount. Every module is local: `replace` directives, or a `go.work` that `run.sh` creates in the copy.

## Layout

| Path | What it is |
|---|---|
| `deprecation/lib` | Module `example.com/lib`: `Old` is marked `// Deprecated: use New, ...`; `Both` calls `Old` from inside package `lib`; package `lib/internalcaller` calls `lib.Old` from another package of the same module |
| `deprecation/importer` | Module `example.com/importer`: `main` calls `lib.Old`; `replace example.com/lib => ../lib` |
| `apidiff/old`, `apidiff/new` | Two versions of module `example.com/api`, one package per change |
| `apidiff/client` | Module `example.com/client`: one package per change that uses the API the way a caller would; `run.sh` points its `replace` at `old`, then at `new`, and builds each package |
| `Dockerfile` | `golang:1.27.4` pinned by digest, plus staticcheck and apidiff at the versions above |
| `run.sh` | Every check below, in order, inside the container |
| `out/run-amd64.txt` | Full output of the run above, with its UTC start and end added by the host |

## Results (2026-12-02, linux/amd64)

### SA1019

| Where the caller is | staticcheck 2026.2.2 |
|---|---|
| Same package as `Old` (`lib.Both`) | No report |
| Another package of the same module (`lib/internalcaller`) | `internalcaller/caller.go:7:33: example.com/lib.Old is deprecated: use New, which takes the name to greet.  (SA1019)` |
| Second module, through a `replace` directive (`importer`) | `main.go:11:14: example.com/lib.Old is deprecated: ...  (SA1019)` |
| Second module, both modules in one `go.work` (`importer`) | The same `main.go:11:14` report |
| `go vet ./...` on `importer` | No report, exit 0: vet has no deprecation check |
| Client module of `apidiff/new`, calling `deprecated.Old` | `deprecated/use.go:7:33: example.com/api/deprecated.Old is deprecated: use New.  (SA1019)` |

So the boundary is the **package**, not the module. The SA1019 source at tag 2026.2.2 skips an object whose package is the package being checked ("A package is allowed to use its own deprecated objects"), and also uses from the package's external test package `foo_test` and from the generated `foo.test` main package. A check that puts the deprecated function and its caller in one package sees nothing; a second package in the same module is enough for a report. staticcheck exited 1 whenever it reported.

### apidiff, compared with the compiler

| Change (old → new) | apidiff report | Client build against `new` |
|---|---|---|
| Interface `Store` gains `Put(key, value string) error` | Incompatible: `Store.Put: added` | Fails: `mem does not implement ... Store (missing method Put)` |
| `Fetch(url string)` gains a leading `ctx context.Context` | Incompatible: `Fetch: changed from func(string) ([]byte, error) to func(context.Context, string) ([]byte, error)` | Fails: `not enough arguments in call to addparam.Fetch` |
| `Dial(addr string)` gains `opts ...Option` | Incompatible: `Dial: changed from func(string) error to func(string, ...Option) error`; compatible: `Option: added` | The call `Dial("localhost:1")` still compiles; storing `Dial` in a `func(string) error` variable fails: `cannot use variadic.Dial (value of type func(addr string, opts ...Option) error) as func(string) error value` |
| Function `Legacy` removed | Incompatible: `Legacy: removed` | Fails: `undefined: removefunc.Legacy` |
| Struct `Config` gains `Timeout time.Duration` | Compatible: `Config.Timeout: added` | The keyed literal `Config{Addr: ...}` compiles; the unkeyed `Config{"localhost:1"}` fails: `too few values in struct literal` |
| Struct type `Client` gains method `Close` | Compatible: `Client.Close: added` | Compiles |
| `Old` marked `Deprecated:`, `New` added | Compatible: `New: added` (nothing about the deprecation) | Compiles; staticcheck reports SA1019 (table above) |

Every client package built against `old` (exit 0). With `-incompatible`, apidiff printed only the incompatible lines, and nothing for the three compatible cases.

apidiff **exited 0 in every case**, also when it printed incompatible changes. Its `main.go` at the pinned version writes the report and returns; it exits 1 only through `die` (an error) and 2 on a usage error. A CI step therefore has to test the output, for example fail when `apidiff -incompatible OLD NEW` prints anything. The struct-field row is a documented exception: the apidiff README lists unkeyed struct literals among five ways client code can stop compiling that apidiff deliberately does not report.

## Not covered

- `apidiff -m` (whole-module mode), and changes to generic types or methods.
- A library fetched from a module proxy instead of a `replace` or `go.work`; both local forms already make the library a separate module from the caller's.
- The same run on arm64: these results come from linux/amd64 only and were not re-checked on the arm64 macOS lab.

## References

- [SA1019 - Using a deprecated function, variable, constant or field](https://staticcheck.dev/docs/checks/#SA1019) — Staticcheck, living. Backs: what SA1019 reports; the standard-library Go-version rule.
- [sa1019.go at tag 2026.2.2](https://github.com/dominikh/go-tools/blob/2026.2.2/staticcheck/sa1019/sa1019.go) — Staticcheck source. Backs: own package, `foo_test` and `foo.test` are skipped.
- [Go Doc Comments: Deprecations](https://go.dev/doc/comment#deprecated) — Go project, living. Backs: a paragraph starting with `Deprecated:` is a deprecation notice that tools may warn about.
- [apidiff command](https://pkg.go.dev/golang.org/x/exp/cmd/apidiff) — Go project, living. Backs: usage (`-w`, `-incompatible`, `-m`).
- [apidiff main.go at 769317750722](https://github.com/golang/exp/blob/769317750722/cmd/apidiff/main.go) — Go project source. Backs: exit codes.
- [apidiff README at 769317750722](https://github.com/golang/exp/blob/769317750722/apidiff/README.md) — Go project. Backs: incompatible means "could cause client code to stop compiling", with five ignored ways, unkeyed struct literals among them.
