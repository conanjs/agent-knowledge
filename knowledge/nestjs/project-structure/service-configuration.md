---
schema: knowledge-doc/v1
type: concept
topic: nestjs/project-structure
status: verified
applies-to: ["NestJS 12.6.3 on Express, Node.js 24.22.1, TypeScript 6.0.3 compiled to CommonJS, lab of 2026-12-16", "@nestjs/config 12.1.1, zod 4.6.7", "joi 18.3.2, envalid 9.0.0, env-var 8.0.0, convict 6.2.5 (compared on one input)", "docs.nestjs.com read 2026-12-16"]
derived-from: [nestjs/project-structure/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nestjs, configuration, environment-variables, nestjs-config, registerAs, ConfigType, zod, secrets, composition-root, worker, fail-fast]
ranked-sources: true
---

# Configuration of a NestJS service with several business areas

## Summary
**TL;DR:** Give each owner (a business area or a technical part) one typed, validated section of the configuration; build all sections of a program from a plain object in one loader that reports every problem in one error; call it in the program's root before Nest creates anything; and wrap secrets in a type that prints `[REDACTED]`. In the lab, the loader reported four wrong variables of four sections in one error, the API and the worker exited with code 1 before any Nest log line, and the worker asked for none of the API's `HTTP_`, `ORDERS_` or `PAYMENTS_` variables ✅[^lab]. With `@nestjs/config`, `validationSchema` reported all three wrong variables, validation inside two `registerAs()` factories reported one of the three (the first namespace's), and `ConfigService.get<number>()` on an environment variable that no schema converts returned a string ✅[^lab].
**Use this when:** a service has more than one business area or more than one program (an API and a worker), and you decide where settings are declared, validated and injected, or you debug a wrong value that only shows at the first request.
**Not this doc:** how `@nestjs/config` loads `.env` files, expands variables and logs → `nestjs/application/configuration-and-logging.md`; the same rules without NestJS → `operations/config-at-startup.md`; where the root module sits in the source tree → `nestjs/project-structure/service-with-business-area-modules.md`.

## Problem
A setting read where it is used (`process.env.ORDERS_MAX_QTY` inside a service method) has no owner, no type and no check. In the lab, with the variable unset or mistyped as `1O0`, the program started and the limit stopped limiting, because `Number(undefined)` and `Number('1O0')` are `NaN` and every comparison with `NaN` is false ✅[^lab]. String keys through `ConfigService` move the read into one service but keep the rest: with `ConfigModule.forRoot()` and no `validationSchema`, `get<number>('ORDERS_MAX_QTY')` returned the string `"8"` (adding 1 gave `"81"`), a mistyped key returned `undefined`, and the application started ✅[^lab]. The type argument is only a TypeScript annotation; a `validationSchema` that coerces the variable does change what `ConfigService` serves, as `nestjs/application/configuration-and-logging.md` shows. A service with several areas adds two more questions: which area owns which variable, and which variables a second program needs.

## Mental model
Think of the forms a new employee hands in on the first day. Each department owns one form with its own fields; one desk checks all forms at once and hands back a single list of what is missing; nobody starts work with a form half filled in. The section is the form, the loader is the desk, and the program's root is the first day.

```ts
// areas/orders/orders.config.ts: the orders area owns the ORDERS_ variables
export class OrdersConfig {            // the class is the type and the injection token
  readonly maxQty: number;
  readonly wsMaxBufferedBytes: number;
}
export const ordersSection = defineSection(
  OrdersConfig,
  z.object({
    ORDERS_MAX_QTY: z.coerce.number().int().min(1).max(10_000).default(100),
    ORDERS_WS_MAX_BUFFERED_BYTES: z.coerce.number().int().min(1024).default(1_048_576),
  }),
  (e) => ({ maxQty: e.ORDERS_MAX_QTY, wsMaxBufferedBytes: e.ORDERS_WS_MAX_BUFFERED_BYTES }),
);
```

A **section** here means: a class, the schema of the environment variables it is built from (all with the owner's prefix), and the function that maps validated variables to the class's fields.

## How it works
1. **Each owner declares its section beside its code.** `areas/orders/orders.config.ts`, `areas/payments/payments.config.ts`, `platform/database/database.config.ts`, `platform/http/http.config.ts` and `platform/redis/redis.config.ts` each export a class and a section. An area's `<area>.config.ts` is one of its public files, so the root can list the section and nothing else of the area's files is touched ✅[^lab]. In the lab the root reached it through the area's `index.ts`; `nestjs/project-structure/service-with-business-area-modules.md` §5 explains why the tree now names the file itself.
2. **Each program lists the sections it needs.** `api.module.ts` lists `http`, `database`, `orders` and `payments` (16 variables); `worker.module.ts` lists `worker`, `database` and `redis` (10 variables). The worker's sections loaded from an object holding only `DB_` and `REDIS_` variables, and the API's sections refused the same object with three problems ✅[^lab].
3. **One loader takes a plain object.** `loadSettings(vars, sections)` runs every section's schema against the same object, collects every issue as `NAME: message` and throws one `ConfigError`; if there is none, it freezes each section. With four wrong variables in four sections the error listed all four ✅[^lab]. Because the input is a parameter, a test passes its own object: two calls in one process gave `maxQty` 8 and 50, while an object built when a file is first imported kept 8 after the variable changed ✅[^lab].
4. **The root calls the loader before Nest starts.** `main.ts` evaluates `ApiModule.forRoot(process.env)`, the only read of `process.env` in the program; the call throws before `NestFactory.create()` runs. Started with `DB_PASSWORD` unset and `REDIS_URL` set to `not a url`, the compiled `main.js` printed its one problem and exited with code 1, with no line from Nest in the output and its port closed; the compiled `worker.js` printed its two problems the same way (the lab started its own compiled copies of the two entry files) ✅[^lab].
5. **Sections are providers.** A global `SettingsModule.forRoot(settings)` registers each section under its class, so an area's service asks for `OrdersConfig` in its constructor and receives that section only ✅[^lab]. The module is global, so a service could also ask for another owner's section; only review stops that.
6. **A secret is a type.** `Secret` keeps the value in a JavaScript `#private` field and answers `[REDACTED]` to `toString()`, `toJSON()` and Node's `util.inspect`; only `reveal()` returns the value. Printed through `util.inspect`, `JSON.stringify`, a template string and the Nest logger, the payments section showed `apiKey: [REDACTED]`; `Object.keys()` of the secret was empty ✅[^lab].

The same design through `@nestjs/config`: `registerAs('orders', factory)` defines a namespace, `ConfigModule.forFeature(ordersConfig)` registers it in the area's module, and `@Inject(ordersConfig.KEY)` with `ConfigType<typeof ordersConfig>` injects it with its type ✅[^docs-config][^lab]. `validationSchema` takes a Standard Schema (the common interface that validation libraries such as Zod implement) and reports every failing variable, but it covers environment variables only, not the objects that `load` and `registerAs` build ✅[^docs-config].

## Worked example
One wrong value per owner, given to the lab's loader ✅[^lab]:

```
four variables are wrong: HTTP_PORT=eighty, DB_PASSWORD unset, PAYMENTS_API_KEY=short, ORDERS_MAX_QTY=0
  invalid configuration (4 problems):
    - HTTP_PORT: Invalid input: expected number, received NaN
    - DB_PASSWORD: Invalid input: expected string, received undefined
    - ORDERS_MAX_QTY: Too small: expected number to be >=1
    - PAYMENTS_API_KEY: Too small: expected string to have >=8 characters
```

The same idea with `@nestjs/config`, three wrong variables in two namespaces ✅[^lab]:

| Where the check is | What the start reported |
|---|---|
| A Zod `parse()` inside each `registerAs()` factory (orders: one wrong variable; payments: two) | 1 problem: `ORDERS_MAX_QTY: Too small: expected number to be >=1`; the two wrong payments variables were not reported |
| `validationSchema` in `ConfigModule.forRoot()` | all 3, in one `Config validation error:` message |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Validation in `registerAs()` factories | The start ended with one namespace's error; the other namespace's problems were not reported (one run, two namespaces) ✅[^lab] | Each factory throws on its own, so no step collects the errors of all factories |
| `ConfigModule.forRoot({ validationSchema })` with wrong variables | `forRoot()` returned a `Promise` and nothing was thrown at that line; the error came out of `NestFactory.createApplicationContext()` ✅[^lab] | In `@nestjs/config` 12.1.1 `forRoot()` is asynchronous, so the failure surfaces when Nest awaits the module |
| `forFeature()` namespace read in a constructor | It may not be loaded yet; the docs advise reading it in `onModuleInit()` ✅[^docs-config] | `forFeature()` runs during module initialization, whose order is indeterminate ✅[^docs-config] |
| A class with a TypeScript `private` field and only `toString()` | A template string printed `[REDACTED]`, but `JSON.stringify` and `util.inspect` printed the key ✅[^lab] | `private` is erased at compile time; the field is an ordinary property at run time |
| `getOrThrow('MISTYPED_KEY')` | Throws `TypeError: Configuration key "…" does not exist`, at the first call and not at start ✅[^lab] | The key is looked up when the line runs |
| Five libraries on the same three wrong variables | zod 3, envalid 3, convict 3, Joi 1 by default and 3 with `abortEarly: false`, env-var 1 ✅[^lab] | Joi stops at the first failure unless told otherwise. Each env-var accessor throws on its own, and the lab called the three accessors in one `try`, so it saw the first only: with env-var, collecting the problems is the caller's code |
| A value that may change while the program runs (a feature flag) | Not configuration in this sense | Sections are read once and frozen; a changing value needs its own source |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Sections plus one loader of your own (the lab's `platform/config`, about 100 lines in four files) | One error with every problem, before Nest starts; a plain object in, so tests need no environment; each program names its sections ✅[^lab] | Code you own; no `.env` loading or variable expansion; whatever starts the process supplies the environment |
| `@nestjs/config` with `validationSchema` and `registerAs()` | Maintained by the Nest team; `.env` files, expansion, typed namespaces ✅[^docs-config] | The schema is one object for the whole program, apart from the namespaces; it validates `process.env`, so a test sets or replaces process-wide state |
| `ConfigService.get('KEY')` at the point of use | Nothing to set up | Strings where numbers are expected, `undefined` for a mistyped key, no owner ✅[^lab] |
| `process.env` at the point of use | None | Failure at the first use or never: a limit that silently stops limiting ✅[^lab] |

## Takeaways
- Declare one typed section per owner, with the owner's prefix on every variable, in a file that is one of the area's public files. [rule-candidate]
- Load every section of a program in one call that takes a plain object and reports all problems; call it in `main.ts` before `NestFactory.create()`. [rule-candidate]
- With `@nestjs/config`, validate the environment with `validationSchema`; do not rely on checks inside `registerAs()` factories to report everything. [rule-candidate]
- Give each program its own list of sections, so a worker does not need the API's variables.
- Wrap secrets in a type with a `#private` field and redacting `toString()`, `toJSON()` and `util.inspect` output.

## Verification status
- Verified: 26 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [`research/nestjs/service-structure-2026-12-16/`](../../../research/nestjs/service-structure-2026-12-16/README.md) — the lab of 2026-12-16, one run per scenario; raw output `out/config.txt` (C1 to C9); sources `shop/src/platform/config/`, `shop/src/api.module.ts`, `shop/src/worker.module.ts`, `shop/lab/config.ts`, `alt/configlibs/compare.cjs`. [^lab]
- [Configuration](https://docs.nestjs.com/application/configuration) — NestJS, living (read 2026-12-16). Rank 1. Backs: namespaces with `registerAs()`, `forFeature()` and its timing warning, `ConfigType`, Standard Schema validation that reports every failing variable, configuration files not covered by `validationSchema`. [^docs-config]

## Related
- `nestjs/project-structure/service-structure-deep-dive.md` — why this structure, with every option considered.
- `nestjs/project-structure/service-with-business-area-modules.md` — the source tree these sections live in.
- `nestjs/application/configuration-and-logging.md` — `@nestjs/config` in general: `.env` files, validation, JSON logs.
- `operations/config-at-startup.md` — the same rules for any language.
- `go/packages-modules/service-configuration.md` and `rust/project-structure/service-configuration.md` — the same design in Go and in Rust.
