# Starting and structuring a Go project: lab of 2026-12-15

The programs, scripts and raw outputs behind the `[^lab]` footnotes of:

- `knowledge/go/packages-modules/starting-a-new-project.md` (Part A),
- `knowledge/go/packages-modules/service-with-internal-modules.md` (Parts B and C),
- `knowledge/go/introduction/toolchain-and-compatibility.md`, footnote `[^15]` (Part A, section A3).

The input was a question-and-answer text drafted by another AI (Gemini) on Go and Rust project setup. It was used as
a list of claims and topics only; the table at the end gives the verdict on each Go claim. Its Rust claims are out of
scope here.

## Environment

| Item | Value |
|---|---|
| Date | 2026-12-15, from 05:01 to about 05:06 UTC (final runs) |
| Host | Windows 11, Docker 29.9.2 (Docker Desktop) |
| Go image | `golang:1.27.4` = `golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (already present; Go 1.27.4, linux/amd64) |
| Database image | `postgres:17` = `postgres@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9` (already present; PostgreSQL 17.12) |
| Modules downloaded | `github.com/lib/pq` v1.12.3; `golang.org/x/tools` v0.53.0 with `golang.org/x/mod` v0.43.0 and `golang.org/x/sync` v0.25.0; toolchains `golang.org/toolchain` go1.26.0, go1.26.12 and go1.27.0 (linux-amd64). Module cache: 962M |
| Network | Only the download step had network, with `GOPROXY=https://proxy.golang.org` (no `direct`) and the default `GOSUMDB`. Parts A and B ran with `--network none`; Part C ran on `pgo-net`, a Docker network created with `--internal` (no route outside) |

No image was pulled. Nothing was installed on the host.

## Layout

| Path | What it is |
|---|---|
| `shop/` | Module `example.com/shop`: one service with the modules `orders`, `inventory`, `payments`, a shared `kernel`, `platform/sqldb` (the `DBTX` interface and both transaction styles), a read model `queries/ordersummary`, `migrations/` with an embedding package, and `tests/integration/` |
| `scripts/lib.sh` | `run` (prints a command, its output and `[exit n]`), `section`, `show`, `commit` |
| `scripts/download.sh` | The network step |
| `scripts/run-init.sh` | Part A: a new module (sections A1 to A7) |
| `scripts/run-service.sh` | Part B: structure checks on `shop/` (B0 to B7), offline, no database |
| `scripts/run-tx.sh` | Part C: transactions, read model and database tests against PostgreSQL (C1 to C3) |
| `scripts/variants/` | Files copied into a scratch copy of `shop/` for one experiment each (cycle, nested `internal/`, `*sql.DB` for `*sql.Tx`, kernel change, JSON print, embed from above) |
| `scripts/rerun-b4.sh` | Review re-run of B4 (test cache after a change to `kernel`), offline, run twice in one container |
| `scripts/fixtures/Go.gitignore` | GitHub's Go template as read on 2026-12-15 from `github.com/github/gitignore/blob/main/Go.gitignore`, typed from the page; identical to `main` at commit `c2043973` (2026-10-10, the file's last change when checked in review) |
| `out/*.txt` | Raw output of each script (UTF-8, LF) |

Every script works on a copy under `/tmp/work` (`/tmp/s` for the B4 re-run) inside the container; the lab folder is mounted read-only, except in
the download step, which writes `shop/go.sum`.

## Commands

From a Git Bash shell on the host, with `L` set to `<REPO>/research/go/go-project-init-2026-12-15` and
`MSYS_NO_PATHCONV=1` exported:

```sh
# 1. volumes, then the network step (module cache, checksum-database state, build cache)
for v in pgo-modcache pgo-sumdb pgo-cache; do docker volume create $v; done
docker run --rm -v pgo-modcache:/go/pkg/mod -v pgo-sumdb:/go/pkg/sumdb -v pgo-cache:/root/.cache/go-build \
  -v "$L/shop:/shop-src" -v "$L/scripts:/scripts:ro" golang:1.27.4 sh /scripts/download.sh > $L/out/download.txt 2>&1

# 2. Parts A and B, offline
docker run --rm --network none -v pgo-modcache:/go/pkg/mod -v pgo-sumdb:/go/pkg/sumdb \
  -v pgo-cache:/root/.cache/go-build -v "$L:/lab:ro" golang:1.27.4 sh /lab/scripts/run-init.sh > $L/out/run-init.txt 2>&1
docker run --rm --network none -v pgo-modcache:/go/pkg/mod -v pgo-sumdb:/go/pkg/sumdb \
  -v pgo-cache:/root/.cache/go-build -v "$L:/lab:ro" golang:1.27.4 sh /lab/scripts/run-service.sh > $L/out/run-service.txt 2>&1

# 3. Part C, with PostgreSQL on an internal network (password used only inside this lab)
docker network create --internal pgo-net
docker run -d --name pgo-postgres --network pgo-net -e POSTGRES_PASSWORD=lab-only-password -e POSTGRES_DB=shop postgres:17
# wait until "docker logs pgo-postgres" shows "ready to accept connections" twice (the second is the final server)
docker run --rm --network pgo-net \
  -e DATABASE_URL='postgres://postgres:lab-only-password@pgo-postgres:5432/shop?sslmode=disable' \
  -v pgo-modcache:/go/pkg/mod -v pgo-sumdb:/go/pkg/sumdb -v pgo-cache:/root/.cache/go-build \
  -v "$L:/lab:ro" golang:1.27.4 sh /lab/scripts/run-tx.sh > $L/out/run-tx.txt 2>&1

# review re-run of B4 (2026-12-15), offline, no volumes
docker run --rm --network none -v "$L:/lab:ro" golang:1.27.4 sh /lab/scripts/rerun-b4.sh > $L/out/rerun-b4.txt 2>&1

# 4. cleanup (done on 2026-12-15, see below)
docker rm -f -v pgo-postgres
docker network rm pgo-net
docker volume rm pgo-modcache pgo-sumdb pgo-cache
```

Why `pgo-sumdb`: a toolchain selected with `GOTOOLCHAIN=go1.26.0` is a module, and the `go` command verifies it
against the checksum database even when `GOPROXY=off`. With `GOSUMDB=off` the switch failed with
`verifying module: checksum database disabled by GOSUMDB=off`; offline with the default `GOSUMDB` it failed until the
checksum database's verified state in `/go/pkg/sumdb` was kept from the network step in its own volume.

## Results

### Part A: a new module (`out/run-init.txt`)

| Section | Observed |
|---|---|
| A2 | `go mod init` with no path, outside GOPATH: `go: cannot determine module path for source directory /tmp/work/nopath (outside GOPATH, module path must be specified)`, exit 1 |
| A3 | `go` line written by `go mod init example.com/app`: go1.27.4 → `go 1.27.4`; go1.26.0 → `go 1.25.0`; go1.26.12 → `go 1.26.12`; go1.27.0 → `go 1.27.0`. No `toolchain` line in any |
| A4 | `go get go@1.26.0`: `go: downgraded go 1.27.4 => 1.26.0`; a generic method then fails `go build` (`generic method requires go1.27 or later (-lang was set to go1.26; check go.mod)`). At `go 1.25.0`, `errors.AsType` builds but `go vet` and `go test` fail (`errors.AsType requires go1.26 or later (file is go1.25)`). `go get go@1.27.4` and `go mod edit -go=1.26.0` add no `toolchain` line |
| A5 | `go get -tool golang.org/x/tools/cmd/stringer@v0.53.0` adds the `tool` line and three `// indirect` requirements; `go tool` lists `stringer (golang.org/x/tools/cmd/stringer)` and 8 distribution tools; `go generate` with `go tool stringer` writes `color_string.go`; `go install tool` puts `stringer` in `GOBIN`; `@none` removes the `tool` line, `go mod tidy` the requirements |
| A6 | After `go build ./cmd/api`, `go test -c`, `-coverprofile=cover.out`, `go work init .` and a `.env`: 5 untracked files. With GitHub's template: only `.gitignore` and `api` (extensionless binary). `go build -o bin/ ./cmd/...` adds `bin/api` and `bin/worker`; `/bin/` in `.gitignore` hides them |
| A7 | `make check` (gofmt gate, `go vet`, `go mod tidy -diff`, `go test -race -shuffle=on`): exit 0; with a misformatted file: exit 2 in `fmt`; with an unused `require`: exit 2 in `tidy`, with the diff |

### Part B: structure (`out/run-service.txt`)

| Section | Observed |
|---|---|
| B0 | Imports inside the module: `orders` → `kernel`, `platform/sqldb`; `inventory` → its `internal/stockrules`, `kernel`, `platform/sqldb`; `payments` → `kernel`; only `cmd/shopdemo` imports every module |
| B1 | `orders` ↔ `inventory`: `import cycle not allowed`, with the import chain and the file of each import, from `go build`, `go vet` and `go list -e` |
| B2 | `orders` importing `inventory/internal/stockrules`: `use of internal package … not allowed` |
| B3 | `*sql.DB` passed where `Take` wants `*sql.Tx`: `cannot use db (variable of type *sql.DB) as *sql.Tx value in argument to inventory.NewService(db).Take` |
| B4 | 5 of the other 9 packages depend on `kernel` (`go list` `Deps`, test files not counted). After an all-`(cached)` run, adding `Cents.String` re-ran only `orders`; `payments`, `platform/sqldb` and `tests/integration` stayed `(cached)`. **Confounded, see the re-run below:** the `pgo-cache` volume already held test results from earlier runs of this script, and `orders` re-ran because its test reads `testdata/response.golden` from a freshly copied tree |
| B4 re-run (`out/rerun-b4.txt`) | Review, 2026-12-15, offline, `lib/pq` imports dropped. Empty cache: after adding `Cents.String`, `orders`, `payments` and `tests/integration` (every test package that depends on `kernel`) re-ran and `platform/sqldb` stayed `(cached)`. A second fresh copy in the same container reproduced the original B4 pattern: only `orders` re-ran |
| B5 | Domain `Order` as JSON: `{"ID":7,"SKU":"pen","Qty":2,"Total":300,"PaymentToken":"tok_secret"}`; DTO: `{"id":7,"sku":"pen","qty":2,"total_cents":300}`. After renaming `Total` to `TotalCents` the domain JSON changed, the DTO did not, and the golden test passed |
| B6 | `migrations` package: `EmbedFiles=[0001_products_and_stock.sql 0002_orders.sql]`; `//go:embed ../../../migrations/*.sql` elsewhere: `invalid pattern syntax` |
| B7 | `go list ./...` skips `testdata`; `orders`: `TestGoFiles=[orders_test.go] XTestGoFiles=[orders_external_test.go]`; `inventory`: `IgnoredGoFiles=[store_integration_test.go]` (an `XTestGoFiles` entry with `-tags integration`); `tests/integration`: `GoFiles=[] XTestGoFiles=[flow_test.go]`. `go vet ./...` passes with an unparsable `testdata/notgo/broken.go`; `gofmt -l .` reports it and exits 2. A compile error in the tagged file passes `go test ./...` and `go vet ./...` and fails both with `-tags integration` |

### Part C: database (`out/run-tx.txt`)

| Section | Observed |
|---|---|
| C1 | Explicit `*sql.Tx`: declined order rolled back (`orders=1 pen_in_stock=8` before and after). Transaction in `context`, correct: rolled back (`orders=0 pen_in_stock=10`). In `context` with one call given the outer `ctx`: `orders=0 pen_in_stock=3`, 7 units taken outside the transaction. `HasTx` true for the transaction's context and for `context.WithoutCancel` of it, false for `context.Background()`. Reads: facades 5 rows with 6 queries, one JOIN 5 rows with 1 query, same rows |
| C2 | Without the tag, `go test ./...` passes. With `-tags integration`, `inventory` and `tests/integration` reset the same database in parallel: 10 of 10 runs fail (one verbose run: `pq: relation "products" does not exist (42P01)`); with `-p 1`, 10 of 10 pass. `nproc` 12; `-p` defaults to `GOMAXPROCS` |
| C3 | `-cover ./tests/integration`: `coverage: [no statements]`; `-coverpkg=./internal/...`: `coverage: 37.6% of statements in ./internal/...` |

## Sources opened while writing

Go 1.24, 1.25, 1.26 and 1.27 release notes; `cmd/go/internal/modload/init.go` at go1.26.0, go1.26.1, go1.26.2,
go1.26.12, go1.27.0 and go1.27.4 (go1.26.0 passes `DefaultModInitGoVersion()`, which uses `gover.Prev`; the later
tags pass `gover.Local()`); Go issues 77653 and 77860; Go Modules Reference; Managing dependencies; Organizing a Go
module; `cmd/go`, `cmd/gofmt`, `context`, `database/sql`, `embed` and `encoding/json` documentation; Executing
transactions; the specification (import declarations); Go Code Review Comments; Go Wiki: Modules; Google Go Style
Decisions; Effective Go (formatting); GitHub's `Go.gitignore`. Opened in review: Managing module source; Google Go
Style Best Practices (§Interfaces); the GitHub commit history of `Go.gitignore`.

## Gemini claim → verdict → evidence (Go claims only)

| Gemini claim | Verdict | Evidence |
|---|---|---|
| Start flat; add directories only when boundaries require them | confirmed | Organizing a Go module: Basic package and Basic command keep everything at the root |
| Bootstrap with `go mod init github.com/org/project` | confirmed | A2, A3; Managing dependencies §Naming a module |
| Always commit `go.mod` and `go.sum` | confirmed | Go Wiki: Modules ("typically … committed along with your go.mod") |
| Since Go 1.26, `go mod init` writes the previous release, `1.(N-1).0` | corrected | Only Go 1.26.0 does (A3: `go 1.25.0`); go1.26.12, go1.27.0 and go1.27.4 write their own version (A3); go1.26.1 source passes `gover.Local()`; issues 77653 and 77860 |
| Raise the `go` line on purpose with `go get go@version` | confirmed | A4; Go 1.26 release notes |
| Run `go get go@1.27.0` to use the newest features, because Go 1.26+ initializes one version back | corrected | Go 1.27.x already writes its own version (A3); the line matters when it is lower: A4 errors |
| `tool` directive instead of `tools.go`: `go get -tool`, `go tool`, `go install tool` (Go 1.24) | confirmed | A5; Go 1.24 release notes; Managing dependencies §Tool dependencies |
| One `go.mod` with `cmd/` and `internal/`; `go.work` for local work across modules | confirmed | Organizing a Go module; Go Modules Reference §Workspaces (generally do not commit `go.work`; committing makes sense in some cases, with one example) |
| One module per repository by default | confirmed | Managing module source: a single module at the repository root keeps maintenance simpler; already in `project-layout-and-wiring.md` (How it works 2) |
| `.golangci.yml`; formatting fixed by `gofmt` | opinion (linter choice); `gofmt` part confirmed | `tooling-and-ci.md` `GB-L1`, `GB-L3` |
| Official layout guide, not `golang-standards/project-layout` | confirmed | Already in `project-layout-and-wiring.md` |
| Empty `pkg/`, `api/`, `assets/`, `scripts/` on day one add friction with zero benefit | opinion | Not measurable; the official layouts have none of them |
| `cmd/<service>/main.go` as thin wiring | opinion | Covered with its sources in `project-layout-and-wiring.md` (`main` → `run`) |
| `internal/` is compiler-enforced | confirmed | B2 (the `go` command rejects the import at build time); Organizing a Go module |
| Group `internal/` by domain "to prevent circular imports" | corrected | Domain packages that call each other cycle too (B1); the fix is a consumer interface or moving the shared type down |
| Avoid `pkg/` by default | confirmed | Already in `project-layout-and-wiring.md` |
| A permanent module path matching the repository host | confirmed | Managing dependencies: repository location required to publish |
| Go 1.27 `go mod tidy` normalizes `require` blocks into two | corrected | Go 1.27 release notes: only for modules whose `go` line is 1.27 or later; not tested here |
| `go test -race ./...` and `govulncheck ./...` in CI | confirmed | A7 (`-race`); `go/tooling/vulnerability-scanning-with-govulncheck.md` |
| `.gitignore` for binaries, `.env` and `go.work` | corrected | GitHub's template ignores binaries by extension only; the extensionless `api` stayed untracked (A6); build into `bin/` and ignore it |
| `.editorconfig` with tabs for `.go` | opinion | `gofmt` emits tabs (Effective Go), so the editor setting is optional |
| `LICENSE` file | unsupported | Dropped: not a Go matter, no source opened |
| Task runner with identical `check`/`fmt`/`lint`/`test` entry points | opinion | A Makefile worked as one entry point (A7) |
| Format gate: `gofmt -l .` (zero output) | corrected | `gofmt -l` prints parse errors on stderr and exits 2, so the gate must capture stderr (`GB-L1`); it also walks `testdata/` (B7) |
| Lint gate `golangci-lint run` | confirmed | `tooling-and-ci.md` `GB-L3` |
| Structured logging and wrapped errors in the first skeleton | opinion | Covered by existing logging and error docs; not tested here |
| `README.md` and `AGENTS.md` | unsupported | Dropped: no Go source |
| Library: root package, helpers in `internal/` | confirmed | Organizing a Go module, Basic package and Multiple packages |
| CLI: `cmd/mycli/main.go` + `internal/` | corrected | The guide's basic command keeps `main.go` at the root; `cmd/` is for several commands |
| "Small microservice: 1–2 domains, <15k LOC" | unsupported | Dropped: the threshold has no source |
| Rich service: `internal/modules/<domain>/` | opinion | Folder name only; the lab used `internal/<domain>` |
| API + worker + scheduler as `cmd/*` sharing `internal/` | confirmed | Organizing a Go module, Packages and commands in the same repository, Server project; A6 built two binaries |
| Multi-service monorepo with `pkg/<shared-sdk>/` | corrected | The guide puts code shared with other projects in separate modules and uses no `pkg/` |
| Horizontal layers fail because everything imports `models/`, creating cycles | corrected | A widely imported package widens what a change reaches (B4: 5 of the other 9 packages; B4 re-run: every dependent test package re-ran); cycles come from two-way imports (B1) |
| Modules talk only through facades, never another module's store | confirmed | Exported names are the facade; a nested `internal/` enforces it (B2) |
| In-process domain events or a transactional outbox for side effects | unsupported | Dropped: not tested, no source opened |
| Consumer-defined interfaces, wired in `cmd/` (dependency inversion) | confirmed | B0; Go Code Review Comments §Interfaces; Google Style Decisions §Interfaces |
| Transport DTOs separate from domain models | confirmed | B5 |
| Domain structs carry no `json:` tags | opinion | Follows from the DTO split; not a Go rule |
| `/api/v1` versioning; protobuf packages per Buf and AIP rules | unsupported | Dropped: outside this lab |
| Separate APIs by audience; operational endpoints on their own port | opinion | Not tested |
| Global middleware with per-module `RegisterRoutes` | opinion | Not tested |
| Each table written by exactly one module | opinion | Design rule; the lab followed it |
| Cross-module reads through facades cause N+1; use a read model with one JOIN | confirmed, for a facade that reads one item per call | C1: 6 queries vs 1, same 5 rows; the lab's `inventory.Product` reads one SKU per call (a batch method was not tried) |
| Read models are strictly read-only | opinion | Design rule; the lab's read model only reads |
| Cross-module transaction: carry it in `context.Context`, stores "automatically detect and reuse" it | corrected | With stores that fall back to the pool when the context carries no transaction (the lab's `sqldb.From`), it works only while every call gets the transaction's context; one call with the outer `ctx` committed 7 units outside the transaction (C1); the `context` package reserves values for request-scoped data, not optional parameters; an explicit `*sql.Tx` is checked by the compiler (B3) |
| "… or a `db.TX` interface" | confirmed | `*sql.DB` and `*sql.Tx` both satisfy `DBTX` (`shop/internal/platform/sqldb`); `database/sql` method signatures |
| Shared kernel: tiny, stable value types with no infrastructure | confirmed | B4: highest fan-in in the module, 5 of the other 9 packages; B4 re-run: one added method re-ran every dependent test package |
| One top-level `migrations/` folder, numbered | opinion | One schema history; to embed the files, the package must sit in that folder (B6; `embed` docs) |
| Never modify an applied migration | unsupported | Dropped: no source opened |
| White-box tests beside the code, `package orders` | confirmed | B7 `TestGoFiles` |
| Black-box tests beside the code, `package orders_test` | confirmed | B7 `XTestGoFiles`; `cmd/go` |
| Integration tests beside the code with `//go:build integration`, or in `tests/integration/` | confirmed, with a caveat | B7: tagged files are not compiled by a plain `go test` or `go vet`; `tests/` needs `-coverpkg` (C3) |
| E2E tests in `tests/e2e/` | opinion | Not tested |
| "Go ignores `testdata/` during builds" | confirmed, with a caveat | The `go` command ignores it (B7; `cmd/go`), but `gofmt -l .` walks it and fails on an unparsable `.go` file (B7) |
| Fast unit tests on every save, integration tests in CI | opinion | The Go mechanism is `testing.Short()` (`testing.md` `GB-T7`) |
| Prefer `package orders_test` to avoid import cycles with helper packages | opinion | When to use external test packages: `testing-design-and-doubles.md` `GB-TD5` |
| Circular dependencies: invert with a consumer interface or extract shared IDs | confirmed | B1 and its fix; B4 |
| Ban `util`/`common` package names | confirmed as "avoid" | Not tested here; sourced as `GB-S5` in `code-style-and-naming.md` (Go blog; Go Code Review Comments says to avoid such names) |
| Thin handlers; business logic never imports `net/http` | opinion | Not tested |
| Add an interface only with 2+ implementations or a real I/O boundary | corrected | Sources say define interfaces when they are used (Go Code Review Comments) and not until a real need exists (Google Style Decisions); Google's Best Practices list three such needs: several implementations, decoupling packages to break a cycle (often a sign of badly structured packages), and hiding a large API; an I/O boundary is not among them; the lab's `Authorizer` has one implementation and decouples two modules |
| Leaky database models expose internal fields | confirmed | B5 (`PaymentToken` in the domain JSON) |
| Flaky CI from shared database state; isolate test databases | confirmed | C2: 10 of 10 failed in parallel (12 CPUs; here every run failed, not some), 10 of 10 passed with `-p 1`; a database per package was not tried |
| Parse config once in `main`, pass dependencies through constructors | opinion | Covered with sources in `project-layout-and-wiring.md` |

## Cleanup (2026-12-15)

Removed after the runs: the container `pgo-postgres` together with its anonymous data volume (`docker rm -f -v`), the
network `pgo-net`, and the volumes `pgo-modcache`, `pgo-sumdb`, `pgo-cache` and `pgo-gobin` (an empty volume from a
first probe). Afterwards `docker ps -a`, `docker network ls` and `docker volume ls` listed nothing matching `pgo`.
Every `golang:1.27.4` container ran with `--rm`. The two images were already on the machine and were kept.
