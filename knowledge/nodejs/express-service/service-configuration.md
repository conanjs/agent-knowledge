---
schema: knowledge-doc/v1
type: concept
topic: nodejs/express-service
status: verified
applies-to: ["Node.js 24.22.1 on Windows 11 x64, lab of 2026-12-16", "zod 4.6.7, TypeScript 7.0.2, Express 5.3.0", "envalid 9.0.0, convict 6.2.5, dotenv 18.0.10 for the library comparison"]
derived-from: [nodejs/express-service/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nodejs, typescript, configuration, environment-variables, twelve-factor, zod, composition-root, fail-fast, secrets, redaction, util-inspect, process-env, global-state, envalid, convict, dotenv, testing]
ranked-sources: true
---

# Configuration from environment variables in a Node.js service: one section per owner, loaded once in main

## Summary
**TL;DR:** Each owner of settings (a business area or a technical folder) declares a section: a prefix such as `PAYMENTS_` and a Zod shape. Each program's `main.ts` passes a plain object of variables to one loader, which validates every section and throws a single error that lists every problem; the program exits with code 1 before it opens a port or a connection. Business code receives its typed section as an argument and never reads `process.env`. In the lab a broken environment produced six problem lines, exit code 1 and a refused connection; a secret wrapped in the `Secret` class printed as `[REDACTED]` on all 10 printing paths tried.
**Use this when:** you add an environment variable to a Node.js service and ask where its name, default and validation go; a service starts fine and fails on the first request because a variable is missing; tests that change configuration disturb each other; or a secret appeared in a log.
**Not this doc:** why configuration should fail at startup, in any language → `operations/config-at-startup.md`; the folder layout this fits into → `nodejs/express-service/service-with-business-areas.md`; where secrets come from (vaults, platform secret stores) is out of scope.

## Problem
`process.env` is a global object of strings that any file can read at any moment. That makes three failures easy. A handler reads a variable when the first request needs it, so a missing value is found in production, by a customer. A `config.ts` module computes a global object at import, so its content depends on what ran before the import, and every test shares it. A secret is a string, and strings print everywhere. The twelve-factor rule is to keep configuration in environment variables, strictly separated from code ✅[^12factor]; it does not say how the values reach the code. This doc does.

## Mental model
**Analogy:** a hotel reception at check-in. Guests' papers are checked once, at the desk, all of them, and anyone with a problem is told the full list before getting a key. Past the desk nobody asks for a passport again: each department gets only the note it needs (the kitchen gets the allergy list, not the credit card).

**Artifact:** the lab's variables, by owner.

| Prefix | Declared in | Variables | Composed by |
|---|---|---|---|
| `HTTP_` | `platform/http/config.ts` | `HOST` (default 127.0.0.1), `PORT` (required), `MAX_BODY_BYTES`, `SHUTDOWN_TIMEOUT_MS` | api |
| `DATABASE_` | `platform/db/config.ts` | `URL` (required, secret), `POOL_MAX` | api, worker |
| `WS_` | `platform/ws/config.ts` | `MAX_BUFFERED_BYTES` | api |
| `REDIS_` | `platform/redis/config.ts` | `URL` (required), `BLOCK_MS` | worker |
| `ORDERS_` | `orders/config.ts` | `MAX_QTY` | api |
| `PAYMENTS_` | `payments/config.ts` | `PROVIDER_URL` (required), `API_KEY` (required, secret), `TIMEOUT_MS`, `ATTEMPTS` | api |
| `WORKER_` | `programs/worker/config.ts` | `NAME`, `ROLES`, `RELAY_INTERVAL_MS`, `JOB_INTERVAL_MS`, `LOW_STOCK` | worker |

## How it works
1. **A section is a prefix and a shape.** `payments/config.ts` exports `paymentsSection = section('PAYMENTS_', { PROVIDER_URL: env.url(), API_KEY: env.secret(), TIMEOUT_MS: env.int({ default: 2000, min: 1 }), ... })` and the type `PaymentsConfig` inferred from it. Zod "infers a static type from your schema definitions" ✅[^zod-basics], so the type and the check cannot drift apart. The area that uses a value declares it; nothing else imports the section except the program that composes it.

2. **One loader per program, fed a plain object.** `loadApiConfig(vars)` calls `loadConfig(vars, { http, database, ws, orders, payments })`. The loader takes `Record<string, string | undefined>`, not `process.env` itself, so a test passes a literal object and nothing global changes. Only `main.ts` writes `loadApiConfig(process.env)` ✅[^lab].

3. **Every problem in one error.** For each section the loader picks the variables with that prefix (an empty string counts as not set), runs `safeParse`, which returns a result object (the parsed data or a `ZodError`) instead of throwing ✅[^zod-basics], and turns every issue of that error into a line of the form `NAME: problem`. It throws one `ConfigError` after all sections were checked. A run with four malformed values and two missing ones, across four sections, printed six lines ✅[^lab]:

   ```text
   api: invalid configuration:
   HTTP_MAX_BODY_BYTES: Invalid input: expected number, received NaN
   DATABASE_URL: required, but not set
   DATABASE_POOL_MAX: Too small: expected number to be >=1
   ORDERS_MAX_QTY: Invalid input: expected int, received number
   PAYMENTS_PROVIDER_URL: Invalid URL
   PAYMENTS_API_KEY: required, but not set
   ```

4. **Exit before listening.** `main.ts` catches `ConfigError`, prints it and calls `process.exit(1)` before the pool, the hub or the server exist. In one run from source on one machine the process had ended 647 ms after it was started (a figure that includes starting Node.js; it is not a measurement of the loader), and a request to the configured port was then refused ✅[^lab].

5. **A program asks only for what it composes.** With only `DATABASE_URL` and `REDIS_URL` set, the worker started; the api, given the same two variables, listed `HTTP_PORT`, `PAYMENTS_PROVIDER_URL` and `PAYMENTS_API_KEY` as missing ✅[^lab]. Neither program can be stopped by a variable of a part it does not run.

6. **Business code receives its section.** `createPayments(config.payments)` gets `{ PROVIDER_URL, API_KEY, TIMEOUT_MS, ATTEMPTS }`, frozen; `ordersRouter({ orders, config: config.orders })` gets `{ MAX_QTY }`. A unit test builds the object by hand: `createApp({ ..., ordersConfig: { MAX_QTY: 100 } })` ✅[^lab].

7. **Secrets are a type, not a string.** `env.secret()` turns the value into a `Secret`: the string sits in a JavaScript private field (`#value`), `reveal()` returns it, and `toString`, `toJSON` and the `util.inspect.custom` method all return `[REDACTED]`. `util.inspect` calls a `[util.inspect.custom]` method when an object has one ✅[^node-util]. Ten printing paths were tried ✅[^lab]:

   | Holder | Paths that showed the value (of 10) | Which |
   |---|---|---|
   | A plain string | 10 | all |
   | A class with a public field and only `toString` overridden | 5 | `JSON.stringify`, `util.inspect`, `util.format('%o')`, `console.log`, `structuredClone` |
   | `Secret` | 0 | none |

   The api logs its whole configuration at start; the line contained `"URL":"[REDACTED]"` and `"API_KEY":"[REDACTED]"` and neither the database password nor the key ✅[^lab]. `reveal()` is called in two kinds of place only: where the database URL (Uniform Resource Locator) is handed to the driver, and where the API (application programming interface) key is put in an HTTP request header. In the table, the `console.log` path was taken as `util.format(v)`, the text `console.log` writes.

## Worked example
The three alternatives, each in one run (lab of 2026-12-16).

**`process.env` at the point of use.** `lazy-env-app.ts` reads `process.env.PAYMENTS_PROVIDER_URL` inside the handler. Started without it:

```text
started: true (lazy api listening)
GET /healthz -> 200 {"ok":true}
POST /orders -> 500 Error Internal Server Error
what the program printed for it: TypeError: Invalid URL | code: 'ERR_INVALID_URL'
```

The deploy looked healthy and the first order failed ✅[^lab].

**A global config object.** `global-config.ts` exports `config = { maxQty: Number(process.env.ORDERS_MAX_QTY) }`. A main file sets the variable on line 1 and imports the module on line 2:

```text
$ node lab/naive/global-main.ts
config.maxQty = NaN; is an order of 1 allowed? false
```

The import was evaluated before line 1 ran, so the module saw no value ✅[^lab] (`javascript/modules/es-modules.md` explains the hoisting). In tests, the only way to give one test a different limit is to assign to the shared object: the next test in the file failed, and passed when run alone ✅[^lab].

**Libraries, given one environment with four problems.**

| Loader | Problems reported in one run | Behaviour seen |
|---|---|---|
| The service's loader (Zod) | 4 | throws one `ConfigError`; `main` exits 1 |
| envalid 9.0.0 `cleanEnv` | 4 | prints two groups (invalid, missing) and exits 1 by itself |
| convict 6.2.5 `validate` | 4 | throws one error with four lines |
| dotenv 18.0.10 | 0 | loads the three present values as strings; validates nothing |

All four rows are from the run ✅[^lab], each library with the schema the lab wrote for it (for convict, a custom URL format and `default: null` for the required values), so the counts describe these schemas and not every way of using the libraries. envalid's README says that by default `cleanEnv()` will "log an error message and exit" ✅[^envalid]; convict's that "all errors are collected and thrown or displayed at once" ✅[^convict]; dotenv describes itself as loading variables from a `.env` file ✅[^dotenv]. Node.js can load such a file itself with `--env-file`, where a value already in the environment takes precedence over the file ✅[^node-cli]. A file loader is a source of variables, not a validator: it can feed any of the three loaders above.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A variable set to an empty string | The loader is written to treat it as not set: a required one is reported, an optional one gets its default (not run as a scenario) | Deploy tools often render a missing value as `NAME=` |
| `Number('')` and `z.coerce.number()` | An unset numeric variable would coerce to 0 or `NaN` if the loader passed it on | The loader drops unset and empty values before parsing, so defaults apply |
| `structuredClone(secret)` | The clone is an empty object; the value is not copied ✅[^lab] | Private fields are not cloned; a `Secret` must not be sent to a worker thread this way |
| A secret inside a URL (`postgres://user:pass@host/db`) | The whole URL is the secret in the lab, so the log shows `[REDACTED]` for it ✅[^lab] | Printing the host for diagnosis needs a separate non-secret variable or a parsed, masked form |
| `reveal()` result stored in another object | It is a plain string again and prints everywhere | The type protects the value only while it stays wrapped |
| An unknown variable with a known prefix (`PAYMENTS_TIMEOUT` instead of `PAYMENTS_TIMEOUT_MS`) | Not reported: the default is used (not run) | The loader reads the names of the shape; the environment holds many unrelated variables, so it does not reject extras |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Sections per owner, one loader per program (chosen) | A variable is declared beside its use; all problems at once; tests pass plain objects | A few lines of loader code to own; each program must list its sections |
| A library such as envalid or convict | Less code; both reported all four problems | One schema for the whole process unless you compose it yourself; envalid exits the process on its own by default |
| One global `config` module | Shortest to write | Depends on import order; shared by every test; every area can read every value |
| `process.env` where needed | No setup | Failures at request time; no types; no list of what the service needs |

## Takeaways
- Declare each variable in the folder that uses it, under that folder's prefix.
- Load in `main.ts` only, from a plain object, and report every problem in one error.
- Exit with a non-zero code before opening anything.
- Pass sections as arguments; no business file imports a config module or reads `process.env`.
- Wrap secrets in a type that redacts itself on `toString`, `toJSON` and `util.inspect`.

## Verification status
- Verified: 21 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/nodejs/express-service-structure-2026-12-16/` — lab run of 2026-12-16 on Node.js 24.22.1 (Windows 11 x64), one run per claim: `out/s6-config.txt` (broken environment, per-program sections, the configuration log, the secret matrix, `process.env` at the point of use, the global object, the four loaders); the loader is `shop/src/platform/config/env.ts`. [^lab]
- [Command-line API](https://nodejs.org/docs/latest-v24.x/api/cli.html) — Node.js project, v24. Rank 1. Backs: `--env-file` and precedence of existing environment values. [^node-cli]
- [Util](https://nodejs.org/docs/latest-v24.x/api/util.html) — Node.js project, v24. Rank 1. Backs: `util.inspect.custom`. [^node-util]
- [The Twelve-Factor App: III. Config](https://12factor.net/config) — Adam Wiggins, last updated 2017. Rank 1. Backs: configuration in environment variables, separated from code. [^12factor]
- [Basic usage](https://zod.dev/basics) — Zod project, Zod 4. Rank 1. Backs: `safeParse`, inferred static types. [^zod-basics]
- [envalid](https://github.com/af/envalid) — envalid authors, living. Rank 1. Backs: the default behaviour of `cleanEnv`. [^envalid]
- [convict](https://github.com/mozilla/node-convict/blob/master/packages/convict/README.md) — Mozilla, living. Rank 1. Backs: all errors collected and reported at once. [^convict]
- [dotenv](https://github.com/motdotla/dotenv) — dotenv authors, living. Rank 1. Backs: what the library does. [^dotenv]
- `knowledge/nodejs/express-service/service-structure-deep-dive.md` — the decision notebook this doc was distilled from.

## Related
- `operations/config-at-startup.md` — the same rule without Node.js: validate at startup, fail fast.
- `nodejs/express-service/service-with-business-areas.md` — the composition roots that receive the sections.
- `nodejs/express-service/starting-a-new-project.md` — adding the first section on day one.
- `go/packages-modules/service-configuration.md` and `rust/project-structure/service-configuration.md` — the same design in Go and Rust.
- `javascript/modules/es-modules.md` — why an import runs before the importing file's first line.
- `js-runtime/private-fields.md` — `#value` fields.
- `software-design/architecture-styles/modular-monolith.md` — the service shape this configuration belongs to.
