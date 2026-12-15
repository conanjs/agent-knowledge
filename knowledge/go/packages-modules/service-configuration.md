---
schema: knowledge-doc/v1
type: concept
topic: go/packages-modules
status: verified
applies-to: ["Go 1.27 (go1.27.4, linux/amd64, golang:1.27.4 image), lab of 2026-12-15", "os.LookupEnv: Go ≥ 1.5; testing.T.Setenv: Go ≥ 1.17; errors.Join: Go ≥ 1.20; log/slog and slog.LogValuer: Go ≥ 1.21", "github.com/caarlos0/env/v11 v11.4.2 for the library comparison"]
derived-from: [go/packages-modules/service-structure-deep-dive.md]
last-verified: 2026-12-15
last-updated: 2026-12-16
tags: [go, golang, configuration, environment-variables, twelve-factor, composition-root, fail-fast, errors-join, secrets, slog-logvaluer, testing, t-setenv, global-state, viper, envconfig]
ranked-sources: true
---

# Configuration from environment variables in a Go service: one small struct per owner, read once in main

## Summary
**TL;DR:** Each package that needs settings (a business area or a technical package) declares a small `Config` struct and a `LoadConfig` function for its own variables; each `main` package composes those structs, reads the environment once through a lookup function, and refuses to start if anything is missing or malformed, reporting every problem together. In the lab a broken environment stopped the built binary with three named problems after 4 ms, three tests with three different values ran in parallel, and a secret type leaked its value on 0 of 13 printing paths. The alternatives (a global variable, `os.Getenv` where the value is used, one shared config package) each failed a concrete run.
**Use this when:** you add an environment variable to a Go service and ask where its field, its default and its validation go; you design configuration for a service with several business areas or more than one binary; tests that set environment variables interfere with each other; or a secret appeared in a log line.
**Not this doc:** why configuration should fail at startup, in any language, and what the twelve-factor rule is → `operations/config-at-startup.md`; command-line flags → `go/standard-library/command-line-programs.md`; `main` → `run` wiring in general → `go/packages-modules/project-layout-and-wiring.md`; the service layout this fits into → `go/packages-modules/service-with-internal-modules.md`.

## Problem
A setting such as the payment provider's URL has to get from the deploy platform into the one function that uses it. Go's standard library offers the raw step only: `os.Getenv` returns the value, or an empty string when the variable is not present, and `os.LookupEnv` (Go ≥ 1.5) also says whether it is present ✅[^os][^lab]. Everything between that call and the business code is a design choice, and four questions decide whether the design holds:

1. **When is a wrong value found?** At start, or on the first request that needs it.
2. **Who owns a variable?** If every package can read any variable, nobody can list what the service needs.
3. **Can two tests use different values at the same time?**
4. **Can a secret end up in a log?**

A common first sketch is "one object that reads and holds every environment variable; each service takes what it needs from it and validates it; every variable belongs to a group". The lab keeps two parts of that sketch and changes one. It keeps *read once, validate before serving* and *every variable belongs to exactly one group*. It changes the direction: business areas do not pull from a shared object; each area declares its own group, and `main` hands the finished struct to the area's constructor. The shared object exists only inside `main`.

In this doc orders, inventory and payments are *business areas*, each one Go package; "module" in Go means the whole `go.mod` unit. Abbreviations: URL (uniform resource locator), API (application programming interface), HTTP (Hypertext Transfer Protocol), JSON (JavaScript Object Notation).

## Mental model
**Analogy:** opening day at a department store. The manager stands at the door with the rulebook, checks that every page is there and readable, tears out each department's page and hands it over. If a page is missing, the store does not open, and the manager names *all* the missing pages at once. No department ever walks back to the door to look something up. The page with the safe's combination goes into a sealed envelope: it can be carried and handed over, and anyone who tries to read it out loud says only "sealed".

Terms: an **environment variable** is a named string the operating system gives a process when it starts (`PAYMENTS_TIMEOUT=2s`). An **owner** is the package whose code uses the value. The **composition root** is the function in `main` that builds every part of the program. A **lookup function** has the shape of `os.LookupEnv`: name in, value and "is it set" out.

**Artifact:** the payments area's page, in `internal/payments/gateway.go` ✅[^lab]:
```go
type Config struct {
	ProviderURL string
	APIKey      env.Secret
	Timeout     time.Duration // limit for one Authorize call, retries included
	Attempts    int
}

// r already carries the owner's prefix, so "TIMEOUT" is the variable PAYMENTS_TIMEOUT.
func LoadConfig(r *env.Reader) Config {
	c := Config{
		ProviderURL: r.URL("PROVIDER_URL"),             // required, must be an absolute http(s) URL
		APIKey:      r.Secret("API_KEY"),               // required, cannot be printed
		Timeout:     r.Duration("TIMEOUT", 2*time.Second),
		Attempts:    r.Int("ATTEMPTS", 3),
	}
	if c.Timeout <= 0 {
		r.Errorf("TIMEOUT", "must be positive, got %s", c.Timeout)
	}
	if c.Attempts < 1 {
		r.Errorf("ATTEMPTS", "must be at least 1, got %d", c.Attempts)
	}
	return c
}
```
The names, the defaults, the types and the rules of the payments settings are all in the payments package, next to the code that uses them.

## How it works

### 1. The flow at start

Five actors, all inside one process except the first:

- **Deploy platform** — its job: sets the variables for this deploy, via the process environment.
- **`run` in `cmd/api/main.go`** (the composition root) — its job: loads the configuration once and passes each part on, via `loadConfig(os.LookupEnv)`.
- **`env.Reader`** (`internal/platform/env`) — its job: reads one name under a prefix, converts it, and records each problem instead of stopping.
- **Each owner's `LoadConfig`** — its job: declares names, defaults and rules for its own group.
- **Constructors** (`payments.NewGateway(cfg.Payments, …)`) — their job: receive a finished struct.

```text
environment ──▶ os.LookupEnv ──▶ env.Reader ──┬─ Sub("HTTP_")     ─▶ httpapi.LoadConfig  ─┐
(set by the      (passed in as                ├─ Sub("DATABASE_") ─▶ sqldb.LoadConfig    ─┤
 platform)        a function)                 ├─ Sub("WS_")       ─▶ ws.LoadConfig       ─┼─▶ config{…} ─▶ constructors
                                              ├─ Sub("ORDERS_")   ─▶ orders.LoadConfig   ─┤      │
                                              └─ Sub("PAYMENTS_") ─▶ payments.LoadConfig ─┘      └─ r.Err() != nil ─▶ exit 1
```

1. **Platform → process**: the variables exist before `main` runs.
2. **`main` → `run`**: `run(ctx, os.LookupEnv, os.Stdout, os.Stderr)`. The environment enters the program as one function value.
3. **`run` → `loadConfig`**: builds one `env.Reader` and gives each owner a sub-reader with that owner's prefix:
   ```go
   type config struct { // the root config of this binary: one field per owner
   	HTTP     httpapi.Config
   	Database sqldb.Config
   	WS       ws.Config
   	Orders   orders.Config
   	Payments payments.Config
   }

   func loadConfig(lookup env.Lookup) (config, error) {
   	r := env.NewReader(lookup)
   	c := config{
   		HTTP:     httpapi.LoadConfig(r.Sub("HTTP_")),
   		Database: sqldb.LoadConfig(r.Sub("DATABASE_")),
   		WS:       ws.LoadConfig(r.Sub("WS_")),
   		Orders:   orders.LoadConfig(r.Sub("ORDERS_")),
   		Payments: payments.LoadConfig(r.Sub("PAYMENTS_")),
   	}
   	return c, r.Err()
   }
   ```
4. **Each `LoadConfig` → `env.Reader`**: every read that fails records `<PREFIX><NAME>: <problem>` and returns a zero value, so loading continues and finds the next problem.
5. **`loadConfig` → `run`**: `r.Err()` joins the recorded problems with `errors.Join` (Go ≥ 1.20), whose message puts each error on its own line ✅[^errors]. If it is not nil, `run` returns before opening a port or a database connection.
6. **`run` → constructors**: `payments.NewGateway(cfg.Payments, …)`, `ws.NewHub(cfg.WS)`, `orders.CreateHandler(ord, cfg.Orders, …)`. No package below `main` reads the environment.

### 2. Why the root struct lives in `main`, not in a shared package

A package `internal/config` that composes `orders.Config` and `payments.Config` must import `orders` and `payments`. If `orders` then imports `internal/config` to read its settings, the build stops ✅[^lab]:

```text
package example.com/shop/cmd/api
	imports example.com/shop/internal/orders from main.go
	imports example.com/shop/internal/config from orders_reads_root.go
	imports example.com/shop/internal/orders from rootconfig.go: import cycle not allowed
```

The way out that keeps one shared package is to declare every area's fields in that package. Then the names, defaults and rules of payments' settings live away from payments, and every area can read every other area's settings. With the composed struct in `main`, there is one composed struct *per binary*, and each asks only for what it wires: the lab's `cmd/worker` with `BUS_KIND=kafka` reported `KAFKA_BROKERS: required, but not set` and asked for no `HTTP_`, `WS_` or `PAYMENTS_` variable ✅[^lab].

### 3. Names: the prefix is the owner

```sh
# cmd/api                                  owner (the package that declares the field)
HTTP_ADDR=:8080                            # internal/platform/httpapi
HTTP_MAX_BODY_BYTES=1048576
DATABASE_URL=postgres://…                  # internal/platform/sqldb      secret, required
DATABASE_MAX_OPEN_CONNS=10
WS_SEND_BUFFER=16                          # internal/platform/ws
ORDERS_MAX_QTY=100                         # internal/orders
PAYMENTS_PROVIDER_URL=https://provider.example   # internal/payments      required
PAYMENTS_API_KEY=…                         #                               secret, required
PAYMENTS_TIMEOUT=2s
```

The twelve-factor methodology stores config in environment variables and asks that each variable stays an independent control, never bundled into named environments such as "staging" ✅[^12factor]. A prefix per owner keeps that: variables are still set one by one per deploy; the prefix only says which package will read the value.

### 4. Secrets that cannot be printed by accident

`DATABASE_URL` and `PAYMENTS_API_KEY` are `env.Secret` values:

```go
type Secret struct{ v *string }                 // the value sits behind a pointer

func (s Secret) Reveal() string               { … }          // the one way to read it
func (s Secret) String() string               { return "[REDACTED]" } // %v %+v %s %q
func (s Secret) GoString() string             { return "[REDACTED]" } // %#v
func (s Secret) LogValue() slog.Value         { return slog.StringValue("[REDACTED]") }
func (s Secret) MarshalText() ([]byte, error) { return []byte("[REDACTED]"), nil } // encoding/json
```

Each method closes one path. `fmt` calls `String` for the verbs that are valid for strings, uses `GoString` for `%#v`, and does not call either on an unexported struct field ✅[^fmt]. `log/slog` logs what `LogValue` returns for a value that implements `slog.LogValuer` (Go ≥ 1.21) ✅[^slog]. The pointer covers the paths that skip the methods: such a path prints an address. Tested on 13 printing paths ✅[^lab]:

| Type | Paths that printed the secret |
|---|---|
| `type naive string` with only `String()` | 7 of 13: `%#v`, `%d`, a struct holding it in an unexported field (`%+v` and `%#v`), `json.Marshal`, and `slog`'s text and JSON handlers |
| `type boxed struct{ v string }` with only `String()` | 5 of 13 |
| `env.Secret` | 0 of 13 |

With it, the whole root config can be logged at start: `log.Info("configuration loaded", "config", cfg)` printed `"URL":"[REDACTED]"` and `"APIKey":"[REDACTED]"` ✅[^lab].

### 5. Tests pass a map

Because the environment enters as a function, a test supplies its own:

```go
cfg, err := loadConfig(env.Map(map[string]string{"HTTP_ADDR": ":8081", "DATABASE_URL": "…", …}))
```

Three subtests with three values of `HTTP_ADDR`, each calling `t.Parallel()`, passed under the race detector ✅[^lab]. The standard alternative cannot do this: `t.Setenv` (Go ≥ 1.17) changes the environment of the whole process and cannot be used in parallel tests ✅[^testing]; in the lab the test panicked whichever of `t.Parallel` and `t.Setenv` was called first ✅[^lab].

## Worked example
The built `api` binary, started with an otherwise empty environment (`env -i`) and three settings, two of them wrong ✅[^lab]:

```text
$ env -i PAYMENTS_PROVIDER_URL=provider PAYMENTS_TIMEOUT=2sec PAYMENTS_API_KEY=lab-only-api-key /tmp/bin/api
api: invalid configuration:
DATABASE_URL: required, but not set
PAYMENTS_PROVIDER_URL: not an absolute http(s) URL
PAYMENTS_TIMEOUT: not a duration such as 500ms or 2s: "2sec"
[exit 1]
```

Three problems from two owners in one message; the secret's value is not in it; from start to exit took 4 ms in each of 5 runs on the lab machine. Nothing was listening at any point.

With the environment complete, the same binary logged one line and served ✅[^lab]:

```text
{"level":"INFO","msg":"configuration loaded","config":{"HTTP":{"Addr":"127.0.0.1:8080","MaxBodyBytes":1048576,…},
 "Database":{"URL":"[REDACTED]","MaxOpenConns":10},"WS":{"SendBuffer":16,…},"Orders":{"MaxQty":100},
 "Payments":{"ProviderURL":"http://127.0.0.1:9090","APIKey":"[REDACTED]",…}}}
api listening on 127.0.0.1:8080
```
(The line is shortened here; the time field is left out.)

The second binary reads a different set ✅[^lab]:

```text
$ env -i DATABASE_URL=postgres://lab@db/shop BUS_KIND=kafka WORKER_ROLES=relay,cron /tmp/bin/worker
worker: invalid configuration:
WORKER_ROLES: unknown role "cron" (want relay, consumer, jobs)
KAFKA_BROKERS: required, but not set
[exit 1]
```

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A variable is set to the empty string | `os.Getenv` cannot tell it from an unset one; `os.LookupEnv` can ✅[^os]. The lab's reader deliberately treats both as "not set" | An empty `DATABASE_URL` is as unusable as a missing one; a setting where empty is meaningful needs its own reader method |
| A value two areas seem to need (the database URL) | It has one owner, `platform/sqldb`; areas receive the opened `*sql.DB`, not the URL | Areas need the capability, not the setting |
| A rule that spans two owners ("timeout shorter than the shutdown timeout") | Check it in `main` after loading, where both structs are visible (the lab has no such rule) | No owner can see the other's fields |
| A group needed only in one mode | `cmd/worker` reads `REDIS_`, `KAFKA_` or `RABBITMQ_` according to `BUS_KIND`, and an unknown kind is itself an error: `BUS_KIND: must be redis, kafka or rabbitmq, got "nats"` ✅[^lab] | Requiring all three would force values that are never used |
| A malformed value is echoed in the error | `"2sec"` appears in the message above | Useful for a duration; for a secret the reader's `Secret` method never includes the value ✅[^lab] |
| A test reads a real environment variable | `go test` reuses a cached pass only while the files and environment variables the test consulted are unchanged ✅[^lab] | That is the cache rule `go help test` prints; the lab saved that text and ran no cache experiment |
| Changing a value while the service runs | Not supported by this design: restart the process | Read once is the point; a value that must change live is data, not configuration |
| A struct from a config library is printed | With `caarlos0/env`, `%+v` showed `APIKey:lab-only-api-key` for a plain `string` field ✅[^lab] | Redaction is a property of the field's type, not of the loader |

## Trade-offs
Go has no official configuration package and no single prescribed pattern; these are the designs in use, with what each showed.

| Option | Gains | Costs |
|---|---|---|
| Per-owner structs, composed and loaded once in `main` (above) | Fails at start with every problem; one owner per variable; parallel tests; each binary asks only for its own | A little hand-written reader code; the root struct is repeated per binary |
| A package-level variable (`var C Config`) read from anywhere | No parameters to pass | Two parallel tests that set different limits, each waiting 20 ms between setting the variable and using it so that the two overlap: `WARNING: DATA RACE`, both failed; without the race detector 10 of 10 runs failed; a later sequential test saw the leftover value. With the value passed in, 10 of 10 runs passed under the race detector ✅[^lab]. Google's Go guidance says libraries should not force clients to use APIs that rely on global state, and to pass dependencies explicitly ✅[^google-bp] |
| `os.Getenv` where the value is used | No configuration code | The process started and answered `GET /healthz` with 200; the first `POST /pay` answered 500, `PAYMENTS_PROVIDER_URL is not set` ✅[^lab]. Nobody can list the variables without searching the code |
| One shared `internal/config` package | "One place" | Import cycle, or every area's settings declared away from the area (§2) |
| A struct-tag library: `github.com/caarlos0/env/v11` | Same shape with less code: nested structs with `envPrefix`, a map instead of the real environment, one `AggregateError` holding all 3 problems ✅[^lab]; zero dependencies ✅[^caarlos] | A dependency; its parse errors named the Go field (`MaxBodyBytes`) rather than the variable ✅[^lab]; rules beyond "required" still need code |
| Other struct-tag libraries | `github.com/sethvargo/go-envconfig` reads from the environment or from arbitrary lookup functions, with a map lookuper for tests and a `prefix` tag ✅[^envconfig-sv]; `github.com/kelseyhightower/envconfig` takes a prefix argument, `envconfig.Process("myapp", &s)` ✅[^envconfig-kh] | Read in their repositories, not run |
| Files plus environment plus flags: `github.com/spf13/viper`, `github.com/knadh/koanf` | One merged view of defaults, files, variables and flags; Viper's order is explicit set, flags, environment, config file, key/value store, defaults ✅[^viper] | Viper ships a global instance, though its README advises creating an instance and passing it around; it reads an environment variable each time the key is accessed, not once ✅[^viper]. koanf presents itself as a lighter alternative with fewer dependencies ✅[^koanf]. Neither was run |
| Command-line flags | Visible in `--help` | Secrets in a process list; `go/standard-library/command-line-programs.md` |

## Takeaways
- Declare each setting in the package that uses it: a `Config` struct and a `LoadConfig` function per owner. [rule-candidate]
- Read the environment in `main` only, once, through a lookup function passed into `run`; no `os.Getenv` below `main`. [rule-candidate]
- Collect every configuration problem and refuse to start, before any port is opened. [rule-candidate]
- Hold secrets in a type that redacts itself in `fmt`, `log/slog` and `encoding/json`, with the value behind a pointer. [rule-candidate]
- Prefix each variable with its owner's name; compose the owners' structs in each binary's `main`, never in a package the owners import.

## Verification status
- Verified: 32 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-15

## References
- `research/go/go-service-structure-2026-12-15/` — lab run of 2026-12-15 in `golang:1.27.4` (Go 1.27.4, linux/amd64): `out/run-edges.txt` (E4 per-owner structs, fake lookup, the built binaries with a broken environment; E5 the secret matrix; E6 package-level variable; E7 `t.Setenv` with `t.Parallel`; E8 `os.Getenv` at request time; E9 `caarlos0/env` v11.4.2), `out/run-structure.txt` (S9: the root config package cycle), `out/run-db.txt` (D7: the log line of the running service), `out/godoc.txt` (`go doc` text, the release that added each symbol, the test-cache rule of `go help test`). [^lab]
- [Package os](https://pkg.go.dev/os) — Go team, Go 1.27. Rank 1. Backs: `Getenv`, `LookupEnv`. [^os]
- [Package errors](https://pkg.go.dev/errors) — Go team, Go 1.27. Rank 1. Backs: `Join`. [^errors]
- [Package fmt](https://pkg.go.dev/fmt) — Go team, Go 1.27. Rank 1. Backs: `String`, `GoString`, unexported fields. [^fmt]
- [Package log/slog](https://pkg.go.dev/log/slog) — Go team, Go 1.27. Rank 1. Backs: `LogValuer`. [^slog]
- [Package testing](https://pkg.go.dev/testing) — Go team, Go 1.27. Rank 1. Backs: `T.Setenv` and parallel tests. [^testing]
- [The Twelve-Factor App: III. Config](https://12factor.net/config) — Adam Wiggins, last updated 2017. Rank 1. Backs: config in environment variables, independent variables. [^12factor]
- [caarlos0/env](https://github.com/caarlos0/env) — caarlos0/env authors, living. Rank 1. Backs: the library's description. [^caarlos]
- [sethvargo/go-envconfig](https://github.com/sethvargo/go-envconfig) — go-envconfig authors, living. Rank 1. Backs: lookup functions, the map lookuper, the `prefix` tag. [^envconfig-sv]
- [kelseyhightower/envconfig](https://github.com/kelseyhightower/envconfig) — envconfig authors, living. Rank 1. Backs: the prefix argument of `Process`. [^envconfig-kh]
- [spf13/viper](https://github.com/spf13/viper) — Viper authors, living. Rank 1. Backs: precedence order, the global instance, environment variables read on access. [^viper]
- [knadh/koanf](https://github.com/knadh/koanf) — koanf authors, living. Rank 1. Backs: its own comparison with Viper. [^koanf]
- [Go Style Best Practices](https://google.github.io/styleguide/go/best-practices) — Google, living. Rank 4. Backs: §Global state. [^google-bp]
- `knowledge/go/packages-modules/service-structure-deep-dive.md` — the decision notebook this doc was distilled from.

## Related
- `operations/config-at-startup.md` — the same rule without Go: validate at startup, fail fast.
- `software-design/architecture-styles/modular-monolith.md` — the service shape this configuration belongs to, without Go.
- `go/packages-modules/service-structure-deep-dive.md` — configuration among the other structure decisions.
- `go/packages-modules/project-layout-and-wiring.md` — `main` → `run` with the environment passed in.
- `go/packages-modules/service-with-internal-modules.md` — the composition root that receives these structs.
- `go/standard-library/log-and-slog.md` and `go/best-practices/logging-and-observability.md` (`GB-M2`) — `LogValuer` and redaction.
- `go/standard-library/command-line-programs.md` — flags and `os.Args`.
- `go/best-practices/testing.md` — parallel tests.
