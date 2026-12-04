---
schema: knowledge-doc/v1
type: concept
topic: nestjs/request-pipeline
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/common, @nestjs/core, @nestjs/platform-express)", "rxjs 7.8.2, class-transformer 0.5.1, Zod 4.6.7", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md]
tags: [nestjs, interceptors, rxjs, serialization, class-transformer, ClassSerializerInterceptor, StandardSchemaSerializerInterceptor, zod, response-mapping, timeout]
ranked-sources: true
---

# NestJS interceptors and response serialization

## Summary
**TL;DR:** An interceptor wraps the handler: code before `next.handle()` runs on the way in, RxJS operators on the returned `Observable` run on the way out, and not calling `handle()` skips the handler ✅[^docs-interceptors][^lab]. Bound globally, on a controller and on a method, they nest like layers: global, controller, method on the way in, the reverse on the way out ✅[^docs-lifecycle][^lab]. Serialization is two interceptors: `ClassSerializerInterceptor` applies class-transformer decorators such as `@Exclude()` and only to class instances, and v12's `StandardSchemaSerializerInterceptor` runs the response through a schema (Zod, Valibot, ArkType), which acts as an allowlist and turns a mismatch into a `500` ✅[^docs-serialization][^lab].
**Use this when:** you wrap responses, add timeouts or caching around handlers, or must keep fields such as password hashes out of responses.
**Not this doc:** where interceptors sit relative to guards, pipes and filters → `nestjs/request-pipeline/request-lifecycle.md`; reading route metadata inside an interceptor → `nestjs/request-pipeline/execution-context-and-custom-decorators.md`.

## Problem
Cross-cutting work around a handler (wrapping every response in `{ data }`, timing, caching, timeouts) copied into each handler drifts. And an entity loaded from the database carries fields the client must never see; returning it directly leaks them unless something strips them on the way out, and the stripping only works if the returned value has the shape the serializer expects.

## Mental model
**Analogy:** Russian dolls around the handler. Each interceptor is a doll that can act before opening the next doll and after it closes again; the innermost is the handler. A doll can also refuse to open the next one and hand back its own answer (a cache). A serializer is the last doll on the way out, acting as a customs check that lets only declared items leave.

**Artifact:**
```ts
@Injectable() class WrapInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler) {
    // before: runs before the handler
    return next.handle().pipe(map((data) => ({ data })));   // after: on the handler's result
  }
}
@UseInterceptors(StandardSchemaSerializerInterceptor)
@SerializeOptions({ schema: z.object({ id: z.number(), email: z.string() }) })
@Get('one') one() { return { id: 1, email: 'a@example.test', password: 'secret-hash' }; } // → {"id":1,"email":"a@example.test"}
```

## How it works
1. **`intercept(context, next)`.** `next.handle()` invokes the handler; without it the handler does not run ✅[^docs-interceptors]. Nest subscribes to the stream `intercept()` returns, so the handler runs when that subscription reaches `handle()` ✅[^docs-interceptors]. `intercept()` may be `async` ✅[^docs-interceptors].
2. **After the handler.** Operators on `handle()`'s `Observable` see the handler's result: `map()` replaces it, `tap()` observes it ✅[^docs-interceptors]. `tap(fn)` is not called when the handler throws; `tap({ error })` or `finalize()` are ✅[^docs-interceptors][^lab].
3. **Binding.** `@UseInterceptors()` on a method or controller, `app.useGlobalInterceptors()` (no dependency injection), or the `APP_INTERCEPTOR` provider (injection works, global from any module) ✅[^docs-interceptors].
4. **`@Res()` disables mapping.** When a handler sends the response itself through `@Res()`, `map()` has no effect; `@Res({ passthrough: true })` keeps it ✅[^docs-interceptors][^lab].
5. **`ClassSerializerInterceptor`.** It applies class-transformer's `instanceToPlain()` to the returned value, honouring `@Exclude()`, `@Expose()` and `@Transform()`; options in `@SerializeOptions()` are passed to `instanceToPlain()` ✅[^docs-serialization]. The handler must return an instance of the class; `@SerializeOptions({ type: UserEntity })` converts plain objects into that class first ✅[^docs-serialization]; in the re-run it converted only the returned value, or each element of a top-level array, not plain objects nested deeper (see Edge cases) ✅[^rerun].
6. **`StandardSchemaSerializerInterceptor` (v12).** It runs the result through the schema set by `@SerializeOptions({ schema })` on the handler or controller (handler wins) or a default schema passed to its constructor ✅[^docs-serialization]. `z.object()` drops undeclared properties, so the schema is an allowlist; for an array it applies the item schema to each element; `null`, `undefined`, primitives, `StreamableFile` and handlers without a schema pass unchanged ✅[^docs-serialization]. A response that fails the schema becomes a `500`, and the default exception filter logs the issues ✅[^docs-serialization][^lab].
7. **Other transports.** Both serializers work the same for WebSockets and microservices, except that only HTTP serializes each item of a stream ✅[^docs-serialization].

## Worked example
Interceptors that print `before`, `after (map)` and `finalize`; a `UserEntity` with `@Exclude() password` and an `@Expose() get label()`; the row `{ id: 1, email: 'a@example.test', password: 'secret-hash' }` ✅[^lab]. The `/s/mixed-items` row comes from the 2026-12-04 re-run, with `row2` the same row with `id: 2` ✅[^rerun]:

| Setup | Request | Printed or returned |
|---|---|---|
| global (`APP_INTERCEPTOR`) + controller + method interceptors | `GET /i/order` | `global: before`, `controller: before`, `method: before`, `handler runs`, then `after (map)` method, controller, global; `finalize` method, controller, global; `200 {"ok":1}` |
| same, handler throws | `GET /i/throw` | no `after (map)` line; `tap error callback` and `finalize` in each layer; `500` |
| `map((data) => ({ data }))` | `GET /m/wrap` | `200 {"data":{"id":1}}` |
| same, handler uses `@Res()` and `res.json({ id: 1 })` | `GET /m/res` | `200 {"id":1}`: not wrapped |
| same, `@Res({ passthrough: true })` returning `{ id: 1 }` | `GET /m/passthrough` | `200 {"data":{"id":1}}` |
| interceptor returns `of({ cached: true })` without `handle()` | `GET /m/cache` | `200 {"cached":true}`; handler runs: 0 |
| `timeout(100)` + `catchError` → `RequestTimeoutException`, handler sleeps 300 ms | `GET /m/slow` | `408 {"message":"Request Timeout","statusCode":408}` |
| `ClassSerializerInterceptor`, returns `new UserEntity(row)` | `GET /s/instance` | `{"id":1,"email":"a@example.test","label":"user-1"}` |
| same, returns `{ ...row }` | `GET /s/plain` | `{"id":1,"email":"a@example.test","password":"secret-hash"}`: leaked |
| same, `@SerializeOptions({ type: UserEntity })`, returns `{ ...row }` | `GET /s/typed` | `{"id":1,"email":"a@example.test","label":"user-1"}` |
| same interceptor, returns `{ items: [new UserEntity(row), { ...row2 }], total: 2 }` | `GET /s/mixed-items` | `{"items":[{"id":1,"email":"a@example.test","label":"user-1"},{"id":2,"email":"a@example.test","password":"secret-hash"}],"total":2}`: the plain element leaked |
| `StandardSchemaSerializerInterceptor`, schema `{ id, email }` | `GET /z/one`, `GET /z/many` | `{"id":1,"email":…}`; each array element stripped |
| same, returns `{ id: 'x', password: 'p' }` | `GET /z/bad` | `500 {"statusCode":500,"message":"Internal server error"}`; log: `Serialization failed: Invalid input: expected number, received string, …` |
| same interceptor, handler without a schema | `GET /z/none` | the full row, `password` included |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Interceptor `map()` and a handler using `@Res()` | Mapping silently skipped ✅[^lab] | The handler wrote the response itself ✅[^docs-interceptors] |
| Logging in `tap(fn)` only | Nothing logged for failed requests ✅[^lab] | `tap(fn)` runs on values, not errors ✅[^docs-interceptors] |
| `ClassSerializerInterceptor` on a plain object | Decorators ignored, excluded fields sent ✅[^lab] | The value must be a class instance ✅[^docs-serialization] |
| A plain wrapper `{ user: new UserEntity() }` | The docs say a plain wrapper is not serialized correctly ✅[^docs-serialization]; in the lab, the nested instance still lost `password` ✅[^lab], and in the re-run so did instances two and three levels down and inside arrays, while a plain object next to an instance in the same array kept `password` ✅[^rerun] | Do not rely on it: the docs' rule is the contract. class-transformer 0.5.1 types a nested object by its own constructor, so only instances get their decorators ✅[^rerun] |
| `@SerializeOptions({ type })` on a plain wrapper, `{ items: [instance, { ...row2 }], total: 2 }` | The wrapper itself is converted to `UserEntity` (it gained `"label":"user-undefined"`), and the plain element inside still leaks `password`; a top-level array `[instance, { ...row2 }]` is converted element by element, no leak ✅[^rerun] | Nest applies `type` to the returned value, or to each element of a top-level array, not to nested values ✅[^rerun] |
| `@SerializeOptions({ type })` with an instance of another class | Converted like a plain object: its own `@Exclude()` is ignored and extra properties are copied ✅[^docs-serialization] | Shaped by the `type` class; add `@Expose()` on every property and `excludeExtraneousValues: true` to send only those ✅[^docs-serialization] |
| A global schema serializer and a handler with no schema | Response untouched ✅[^docs-serialization][^lab] | Only handlers with a schema are shaped ✅[^docs-serialization] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `ClassSerializerInterceptor` | Works with existing class-transformer entities; `@Expose()` getters ✅[^docs-serialization] | Leaks on plain objects unless `type` is set ✅[^lab]; `type` does not reach plain objects nested in a plain wrapper ✅[^rerun] |
| `StandardSchemaSerializerInterceptor` | An allowlist: undeclared fields never leave; a schema mismatch fails loudly ✅[^docs-serialization][^lab] | Needs v12 and a schema per response ✅[^docs-serialization] |

## Takeaways
- Use `tap({ next, error })` or `finalize()` for logging in interceptors, never `tap(fn)` alone.
- Do not combine `@Res()` with response-mapping interceptors; use `passthrough: true` if you need the response object. [rule-candidate]
- Shape responses with a schema allowlist (`StandardSchemaSerializerInterceptor`) or `@SerializeOptions({ type })`; never return database entities as plain objects through `ClassSerializerInterceptor`. [rule-candidate]

## Verification status
- Verified: 40 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/fundamentals-pipeline-2026-12-04/`](../../../research/nestjs/fundamentals-pipeline-2026-12-04/README.md) — the lab of 2026-12-04: NestJS 12.6.3 on Node.js 24.22.1 in `node:24.22.1-bookworm-slim`, rxjs 7.8.2, class-transformer 0.5.1, Zod 4.6.7; probe `src/interceptors-serialization.ts`, raw output `out/interceptors-serialization.txt`. [^lab]
- [`research/nestjs/fundamentals-pipeline-2026-12-04/t200-rerun/`](../../../research/nestjs/fundamentals-pipeline-2026-12-04/t200-rerun/README.md) — lab re-run of 2026-12-04 for T-200, case E2, in the same image (`sha256:be8204d4…`, `--network none`), installed with `npm ci --offline` from the lab's unchanged `package-lock.json`; probe `src/e2-serializer-nested.ts`, raw output `out/e2-serializer-nested-run.txt`: nested and array instances lines 13–20, mixed arrays lines 23–28 (`/s/mixed-items` line 25), `type` on a mixed array and a wrapper lines 31–34; installed source `out/excerpts.txt` lines 6–28 (`class-serializer.interceptor.js`) and 31–42 (`TransformOperationExecutor.js`). [^rerun]
- [Interceptors](https://docs.nestjs.com/interceptors) — NestJS, living. Rank 1. Backs: `handle()`, subscription, `async` intercept, `map`/`tap`, `tap` on errors, binding and `APP_INTERCEPTOR`, `@Res()` and `passthrough`. [^docs-interceptors]
- [Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle) — NestJS, living. Rank 1. Backs: Summary, interceptors run global → controller → route on the way in and in reverse on the way out. [^docs-lifecycle]
- [Serialization](https://docs.nestjs.com/application/serialization) — NestJS, living. Rank 1. Backs: the two interceptors, `instanceToPlain()`, instances only, `type`, the `type` warning, schema serialization rules, errors as `500`, other transports. [^docs-serialization]
- `nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/request-pipeline/request-lifecycle.md` — the full order of pipeline components.
- `nestjs/request-pipeline/validation-and-errors.md` — the input side: validation pipes.
- `nestjs/request-pipeline/execution-context-and-custom-decorators.md` — the context an interceptor receives.
