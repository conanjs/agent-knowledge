---
schema: knowledge-doc/v1
type: concept
topic: nestjs/application
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/common ConsoleLogger)", "@nestjs/config 12.1.1 with Zod 4.6.7", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/application/application-techniques-deep-dive.md]
tags: [nestjs, configuration, nestjs-config, standard-schema, zod, joi, env, logging, ConsoleLogger, structured-logging, json-logs, redact]
ranked-sources: true
---

# NestJS configuration and logging in v12

## Summary
**TL;DR:** `@nestjs/config` 12 validates environment variables with any Standard Schema library (Zod, Valibot, ArkType, or Joi 18+), fails at startup with every error at once, and serves the schema's output, so `PORT` declared as `z.coerce.number()` reads as a number while `process.env.PORT` stays a string ✅[^docs-config][^lab]. Variables already in the process environment beat the `.env` file ✅[^lab], unless `override: true` is set ✅[^docs-config]. The built-in `ConsoleLogger` treats plain objects after the message as structured params of the same entry (on by default in v12), prints JSON with `json: true`, spreads params with `flattenParams`, and masks keys listed in `redact` ✅[^docs-logger][^lab].
**Use this when:** you set up configuration and its validation, upgrade a Joi-based config to v12, or want parseable logs without a third-party logger.
**Not this doc:** dynamic module patterns such as `forRootAsync` → `nestjs/fundamentals/dynamic-modules-and-module-reference.md`; v11 → v12 changes in general → `nestjs/versions-and-migration.md`.

## Problem
Configuration arrives as strings from several places (the process environment, `.env` files, config files), and a missing or malformed value often surfaces only when the code that reads it runs, long after startup. Logs have the opposite problem: metadata such as an order id ends up in a separate log record or inside the message text, so a log platform cannot filter on it, and secrets in logged objects leak.

## Mental model
**Analogy:** configuration is a check-in desk: every passenger (variable) shows a ticket to one agent (the schema), who either lets the whole group through with corrected tickets (coerced values) or lists every problem at once and closes the gate (startup error). Logging in v12 is a parcel label: the message is the address, and the structured params are the items listed on the same label, not separate parcels.

**Artifact:**
```ts
ConfigModule.forRoot({
  validationSchema: z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().default(3000),
    DB_URL: z.string().url(),                 // required: no default
  }),
});
const logger = new ConsoleLogger('OrdersService', { json: true, redact: ['password', 'authorization'] });
logger.log('Payment captured', { orderId: 'o1', amount: 4200 });
// {"level":"log",…,"message":"Payment captured","context":"OrdersService","params":{"orderId":"o1","amount":4200}}
```

## How it works
1. **Loading.** `ConfigModule.forRoot()` reads `.env` from the working directory (or `envFilePath`, first file wins for a key), merges it with `process.env` and stores the result; `ignoreEnvFile: true` skips files ✅[^docs-config]. A variable set in the process environment kept its value over the `.env` file's, and a key found only in the file was copied into `process.env` ✅[^lab] (lab: default options, `envFilePath` only); `override: true` makes the file's values win instead ✅[^docs-config].
2. **Validation (v12).** `validationSchema` takes any Standard Schema schema; a custom `validate()` function is the other way ✅[^docs-config]. Unknown variables do not fail validation, every failing variable is reported, and each error reads `PATH: message`, joined by newlines ✅[^docs-config]. `ConfigService` serves the schema's output, so coercions and defaults apply to what the app reads ✅[^docs-config].
3. **Joi.** Joi still works, but only from v18, which implements the Standard Schema specification (Corrected on 2026-12-04: the earlier text called v18 "its first Standard Schema release"; the docs page says only that v18 or later is required, so that part was not confirmed), and Joi options such as `allowUnknown` and `abortEarly` move under `validationOptions.libraryOptions` ✅[^docs-config].
4. **Predefined variables.** Variables already in `process.env` before the module loads are validated unless `validatePredefined: false` ✅[^docs-config].
5. **Custom files and namespaces.** `load: [factory]` adds config objects; `registerAs('database', factory)` reads as `database.host`; these files are not checked by `validationSchema`, which covers environment variables only ✅[^docs-config]. `getOrThrow()` throws when the value is `undefined` ✅[^docs-config].
6. **Structured params (v12).** Plain objects after the message become params of the same entry, merged when there are several; arrays, strings, numbers, class instances and `null` stay separate messages; a last string argument is still the context; `structuredParams: false` restores the old behaviour ✅[^docs-logger].
7. **JSON output.** `json: true` prints one JSON object per entry, with params under `params`, or in the root with `flattenParams: true` (a param whose key the record already uses is dropped) ✅[^docs-logger]. `redact` masks listed properties in params and in non-string messages, in text and JSON mode; string messages and stack traces are printed as they are ✅[^docs-logger].

## Worked example
Configuration, one process per row, `ignoreEnvFile: true` except the last row; logging with `new ConsoleLogger('UserService', …)` ✅[^lab]:

| Input | Output |
|---|---|
| `PORT=8080 DB_URL=https://db.example.test EXTRA=kept`, the Zod schema above | `get('PORT') = 8080 (number)`, `get('NODE_ENV') = "development"`, `get('EXTRA') = "kept"`, `process.env.PORT = "8080" (string)` |
| `PORT=abc`, no `DB_URL` | startup error: `Config validation error: PORT: Invalid input: expected number, received NaN` and `DB_URL: Invalid input: expected string, received undefined` |
| `DB_HOST=db.internal.test`, `load: [registerAs('database', …)]` | `get('database.host') = "db.internal.test"`, `get('database') = {"host":"db.internal.test","port":5432}`; `getOrThrow('MISSING_KEY')` → `TypeError: Configuration key "MISSING_KEY" does not exist` |
| process `PORT=2222`, `.env` file `PORT=1111` and `FILE_ONLY=from-file` | `get('PORT') = "2222"`, `get('FILE_ONLY') = "from-file"` |
| `logger.log('User created', { userId: 1, email })`, text | `LOG [UserService] User created { userId: 1, email: 'foo@example.test' }` |
| same, `structuredParams: false` | two entries: `User created`, then `Object(2) { userId: 1, … }` |
| `logger.log('With context', { orderId: 'o1' }, 'OrdersService')`, JSON | `{"level":"log",…,"message":"With context","context":"OrdersService","params":{"orderId":"o1"}}` |
| `logger.log('Class instance param', new Money(5))`, JSON | two entries; the second has `"message":{"amount":5}` |
| `logger.warn('Signed in', { userId: 1, password: 'secret', headers: { authorization: 'Bearer abc' } })`, `flattenParams: true` | `…,"message":"Signed in","context":"UserService","userId":1,"password":"secret","headers":{…}}` |
| same, `redact: ['password', 'authorization']` | `"params":{"userId":1,"password":"[REDACTED]","headers":{"authorization":"[REDACTED]"}}` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Code reads `process.env.PORT` directly | Gets the string, not the coerced number ✅[^lab] | Coercion applies to what `ConfigService` serves ✅[^docs-config] |
| `.env` and the process environment disagree | The process environment wins by default ✅[^lab]; with `override: true` the file wins ✅[^docs-config] | The file is merged into `process.env` without overwriting set keys unless `override` is set ✅[^lab][^docs-config] |
| A value in a `load` file is wrong | Not caught by `validationSchema` ✅[^docs-config] | Validate inside the factory ✅[^docs-config] |
| Log parsers that expect one record per object (pre-v12) | Records change shape after upgrading ✅[^docs-logger][^lab] | Structured params are on by default ✅[^docs-logger] |
| A secret inside the message string | Printed unmasked ✅[^docs-logger] | `redact` covers params and non-string messages only ✅[^docs-logger] |

## Takeaways
- Validate every environment variable with a schema in `ConfigModule.forRoot()`, without defaults for values that must be set. [rule-candidate]
- Read configuration through `ConfigService`, not `process.env`, so coercions apply. [rule-candidate]
- In production, log JSON with structured params and a `redact` list; never put secrets in message strings. [rule-candidate]

## Verification status
- Verified: 29 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/application-techniques-2026-12-04/`](../../../research/nestjs/application-techniques-2026-12-04/README.md) — the lab of 2026-12-04: NestJS 12.6.3, `@nestjs/config` 12.1.1, Zod 4.6.7 on Node.js 24.22.1 in `node:24.22.1-bookworm-slim`; probes `src/config.ts` and `src/logger.ts`, raw outputs `out/config-valid.txt`, `out/config-invalid.txt`, `out/config-namespaces.txt`, `out/config-envfile.txt`, `out/logger.txt`. [^lab]
- [Configuration](https://docs.nestjs.com/application/configuration) — NestJS, living. Rank 1. Backs: loading, `envFilePath`, `override`, Standard Schema validation and its error format, Joi 18 and `libraryOptions`, `validatePredefined`, `load` and `registerAs`, `getOrThrow`. [^docs-config]
- [Logger](https://docs.nestjs.com/application/logger) — NestJS, living. Rank 1. Backs: structured params and their rules, `structuredParams`, JSON mode, `flattenParams`, `redact`. [^docs-logger]
- `nestjs/application/application-techniques-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/application/application-techniques-deep-dive.md` — all application techniques together.
- `nestjs/versions-and-migration.md` — the v12 changes to config and logging in the upgrade table.
