---
schema: knowledge-doc/v1
type: concept
topic: operations
status: verified
applies-to: ["TypeScript", "Python", "Go", "Rust", "12-factor services"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [configuration, environment, startup, validation]
---

# Configuration at startup

## Summary
**TL;DR:** Store deploy-varying config in environment variables ✅[^1], validate it once at process startup, then pass typed immutable config objects to the code that needs them.
**Use this when:** Use this when designing service startup, replacing scattered `process.env` or `os.environ` reads, or aligning TypeScript, Python, and Go services.
**Not this doc:** Use `operations/structured-logging.md` for logger setup and redaction.

## Problem
The Twelve-Factor App defines config as values that vary between deploys, such as backing-service handles, credentials, and per-deploy hostnames ✅[^1]
Twelve-Factor requires strict separation between config and code, and it recommends storing config in environment variables ✅[^1]
Deep modules that read environment variables during request handling hide dependencies and can observe different values at different times.
A startup validation boundary turns missing or malformed config into one early failure instead of many delayed runtime failures: a schema's `.parse` throws one error that carries the validation issues it found ✅[^9]

## Mental model
**Analogy:** Config is the service's boarding pass: check it once at the gate, then hand the stamped pass to each part of the trip instead of asking every passenger to re-check the airport database.
**Artifact:**
```ts
const Schema = z.object({
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().url(),
});
export type Config = Readonly<z.infer<typeof Schema>>;
export const loadConfig = (env = process.env): Config => Object.freeze(Schema.parse(env));
```
Zod schemas can parse and validate runtime data, and TypeScript can infer a static type from a Zod schema ✅[^2]

## How it works
1. The process starts and the composition root reads raw environment variables once.
2. Before the service takes traffic, a schema validates the raw strings and coerces them into application-level types: in Zod, `z.coerce.number()` converts its input with `Number(input)` ✅[^10]
3. Invalid configuration fails startup, which keeps the service from accepting work with unknown or partial settings: `.parse` throws a `ZodError` when validation fails ✅[^9]
4. The startup code freezes or otherwise treats the resulting config as immutable before injection into constructors; a Zod schema marked `.readonly()` freezes its parsed result with `Object.freeze()` ✅[^10]
5. In TypeScript, the loader above passes `process.env` to a Zod schema's `.parse` and exports a `Readonly<z.infer<typeof Schema>>` object; `z.infer` extracts the static type that Zod infers from the schema ✅[^9]
6. Python can use Pydantic Settings because `BaseSettings` reads missing initializer values from environment variables and validates settings values ✅[^3]
7. Pydantic models support `frozen=True`, and static type checkers can flag instance mutation for that configuration ✅[^4]
8. A Go service can collect settings into a typed `struct`: Go struct types are sequences of named fields with individual types ✅[^5]
9. In a service with several parts, group the variables by owner. Each owner, a business area such as orders or a technical component such as the HTTP (Hypertext Transfer Protocol) server or the database pool, declares the variables it needs as one typed section, next to the code that uses them. The root configuration that the API (application programming interface) program of the Go lab and of the Rust lab printed is made of such sections: HTTP, database, WebSocket, orders and payments in both, plus the payment provider's client (`acmepay`) in the Rust lab ✅[^7] ✅[^8]
10. A variable's name starts with its owner's prefix, so the name alone says who reads it: `PAYMENTS_PROVIDER_URL` and `PAYMENTS_TIMEOUT` in the Go lab, `ORDERS_MAX_QUANTITY` and `ACMEPAY_API_KEY` in the Rust lab ✅[^7] ✅[^8]. The grouping exists in the code only. What Twelve-Factor rejects is grouping variables into named environments such as staging; here each variable is still set on its own for each deploy ✅[^1]
11. The composition root of each program builds that program's root configuration from the sections the program needs, so two programs of one service ask for different variables. Given one list of variables, the root loader of the Rust lab's API program reported 5 problems and the worker's 2 (the lab driver called both loaders; no program was started): the worker did not ask for the HTTP, orders or payment-provider variables, and the API program did not ask for `REDIS_URL` ✅[^8]
12. The loader collects every problem and reports them together before anything starts. Started with a broken environment, the Go lab's API binary printed 3 named problems and exited with code 1 ✅[^7]; the Rust lab's printed 2 and exited with code 2 without opening a port; in that one run the lab driver saw the exit within 127 ms of starting the program, 100 ms of which is the driver's own fixed pause ✅[^8]. The two designs in full: `go/packages-modules/service-configuration.md` and `rust/project-structure/service-configuration.md`

## Worked example
Startup reads environment variables and constructs dependencies once.
```ts
const config = loadConfig(process.env);
const logger = createLogger(config.LOG_LEVEL);
const repo = new PgUserRepo(config.DATABASE_URL, logger);
const app = createApp({ repo, logger });
```
The request handler receives already-built dependencies and never reaches back into `process.env`.
The same shape translates to Python by constructing `Settings(BaseSettings, frozen=True)` in `main.py` and passing it to services ✅[^3] ✅[^4]
In Go, `main` can parse `os.Getenv` values into a `Config` struct and pass that struct into constructors ✅[^5] ✅[^6]
`go/packages-modules/service-configuration.md` shows that shape built and run.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Secret missing at boot | Startup validation fails before traffic is served: `.parse` throws ✅[^9] | Schema properties are required by default, so an absent value is rejected ✅[^10] |
| Env var misspelled | Validation catches it only if the expected field is required: Zod strips unrecognised keys by default, so the misspelled name itself raises nothing ✅[^10] | Settings loaders validate known fields, not every possible typo: Pydantic Settings does not pick up a plain environment variable that matches no field, though an unmatched entry in a dotenv file is an error under its default `extra='forbid'` ✅[^3] |
| Runtime env var changes | Existing config object does not change | Config is read once and passed down as immutable data |
| Tests need overrides | Tests can call the loader with a fake env mapping: `.parse` validates whatever value it is given ✅[^9] | The loader accepts data as input rather than reading globally |
| Per-request feature flag | Do not hide it in startup config if it varies per request | Twelve-Factor config is deploy-varying config ✅[^1] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Startup schema plus immutable object | Early failure, because `.parse` throws on invalid input ✅[^9], and explicit dependencies | Requires a composition root and typed config module |
| Lazy environment reads | Simple at first | Hidden dependencies and delayed failures. In both labs a service that read one variable while handling a request started normally and answered the first such request with 500: `PAYMENTS_PROVIDER_URL is not set` in Go ✅[^7], `PAYMENTS_WEBHOOK_SECRET: environment variable not found` in Rust ✅[^8] |
| One global config object that any code reaches into | No parameters to pass | Tests that need two values interfere. In the Go lab two parallel tests that set different limits on a package-level variable, run with the race detector, raised `WARNING: DATA RACE` and both failed; without the detector the run failed in 10 of 10 repeats ✅[^7]. In the Rust lab, with a global `static`, one of two tests that need different limits failed even on a single test thread, and both passed once the limit was a parameter ✅[^8]. The dependency on a setting is also invisible in signatures |
| Language-specific settings library | Better type and validation support ✅[^3] | Adds dependency and library conventions. Check what it reports when several values are wrong: in the Go lab `caarlos0/env` v11.4.2 returned all 3 problems in one error, and its two parse errors named the struct field (`MaxBodyBytes`, `Timeout`), not the variable ✅[^7]; in the Rust lab `config` 0.15.27, `figment` 0.10.19, `envy` 0.4.2 and `clap` 4.6.10 each reported 1 of 3 problems ✅[^8] |
| Plain Go struct with manual parsing | Minimal dependency surface: struct types are part of the language ✅[^5] and `os.Getenv` is in the standard library ✅[^6] | More manual validation code |

## Takeaways
- Read deploy config from the environment at the composition root. [rule-candidate]
- Validate config before serving traffic and fail fast on invalid values. [rule-candidate]
- Pass typed immutable config to constructors instead of reading globals in business code. [rule-candidate]

## Verification status
- Verified: 40 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [The Twelve-Factor App: Config](https://12factor.net/config) — Adam Wiggins, last updated 2017 (read 2026-12-16). Backs: Summary, Problem, How it works, Edge cases. [^1]
- [Zod documentation](https://zod.dev/) — Zod project, living (Zod 4, read 2026-12-16). Backs: Mental model (schemas validate data; a static type is inferred from a schema). [^2]
- [Pydantic Settings: Settings Management](https://docs.pydantic.dev/latest/concepts/pydantic_settings/) — Pydantic project, living (read 2026-12-16). Backs: How it works, Worked example, Edge cases, Trade-offs. [^3]
- [Pydantic: Configuration on Pydantic models](https://docs.pydantic.dev/latest/concepts/config/#configuration-on-pydantic-models) — Pydantic project, living (read 2026-12-16). Backs: How it works, Worked example (`frozen=True` as a class argument; type checkers flag instance mutation). [^4]
- [Go Specification: Struct types](https://go.dev/ref/spec#Struct_types) — Go project, living (language version go1.27, read 2026-12-16). Backs: How it works, Worked example, Trade-offs. [^5]
- [os package](https://pkg.go.dev/os) — Go project, living (go1.27.5 on 2026-12-16). Backs: Worked example, Trade-offs (`Getenv` returns the value as a string, empty when the variable is not present; the package is in the standard library). [^6]
- `research/go/go-service-structure-2026-12-15/` — Go lab of 2026-12-15, Go 1.27.4 on linux/amd64, one run per scenario: `out/run-edges.txt` (E4 per-owner sections, printed there by the test of `cmd/api`, and the built binaries with a broken environment; E6 a package-level configuration variable; E8 `os.Getenv` while a request is handled; E9 `github.com/caarlos0/env/v11` v11.4.2) and `out/run-db.txt` (D7 the configuration the API binary logged at startup). Backs: How it works, Trade-offs. [^7]
- `research/rust/rust-service-structure-2026-12-15/` — Rust lab of 2026-12-15, Rust 1.100.1 on Windows 11 x64, one run per scenario: `out/s6-config.txt` (the root configuration printed; problems reported by each program's root loader; the real binary with a broken environment; a variable read when a request arrives; four loader crates on one broken environment; a global static in tests). Backs: How it works, Trade-offs. [^8]
- [Zod: Basic usage](https://zod.dev/basics) — Zod project, living (Zod 4, read 2026-12-16). Backs: Problem, How it works, Edge cases, Trade-offs (`.parse` validates the input it is given and throws a `ZodError` that carries the validation issues; `z.infer` extracts the inferred type). [^9]
- [Zod: Defining schemas](https://zod.dev/api) — Zod project, living (Zod 4, read 2026-12-16). Backs: How it works, Edge cases (`z.coerce`; `.readonly()` freezes the parsed result; object properties are required by default and unrecognised keys are stripped). [^10]

## Related
- `go/packages-modules/service-configuration.md` — the grouping by owner in Go, with the lab runs.
- `rust/project-structure/service-configuration.md` — the grouping by owner in Rust, with the lab runs.
- `operations/structured-logging.md` — logger construction belongs beside config loading.
- `js-runtime/promise-rejections.md` — startup failures should reject or throw visibly, not float.
- `nodejs/node-nvm-corepack-pnpm-yarn-architecture.md` — legacy Node.js runtime setup context.
