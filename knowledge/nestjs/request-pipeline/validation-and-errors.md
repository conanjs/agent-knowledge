---
schema: knowledge-doc/v1
type: concept
topic: nestjs/request-pipeline
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/common, @nestjs/core, @nestjs/platform-express)", "class-validator 0.15.1, class-transformer 0.5.1, Zod 4.6.7", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [nestjs, validation, validationpipe, class-validator, standard-schema, zod, exception-filters, error-codes, dto]
ranked-sources: true
---

# NestJS validation and error responses

## Summary
**TL;DR:** Nothing validates a request body unless a pipe does: with no pipe, a handler typed `@Body() dto: CreateOrderDto` received `{"customer":7}` unchanged ✅[^lab]. `ValidationPipe` turns the plain body into the DTO class with class-transformer, checks it with class-validator and throws `400`; `whitelist` strips unknown fields, `transform` hands the handler a real class instance, and NestJS 12 adds `errorFormat: 'grouped'` and a schema-first `StandardSchemaValidationPipe` for Zod and other Standard Schema libraries ✅[^docs-validation][^migration][^lab]. The built-in exception filter answers an `Error` that is not an `HttpException` with a fixed `500` body that hides the message, but errors shaped like HTTP errors keep their status ✅[^docs-filters][^src-base-filter][^lab], and v12's `errorCode` option adds a stable code to HTTP errors ✅[^docs-filters][^lab].
**Use this when:** you set up request validation, a field arrives as the wrong type, unknown fields reach the database, or clients need a stable error code.
**Not this doc:** where pipes and filters sit in the request → `nestjs/request-pipeline/request-lifecycle.md`; choosing HTTP status codes → `web-apis/http-error-mapping.md`.

## Problem
TypeScript types disappear at run time, so a DTO (data transfer object: a class describing the request body) type on a handler parameter checks nothing by itself. Without validation, a client can send wrong types or extra fields such as `isAdmin: true` that flow into an object you then save. Path and query parameters always arrive as strings ✅[^docs-validation], so `page` typed `number` is a string unless something converts it. On the error side, sending a raw error message to the client can leak internals, and clients that match on message text break when the text changes.

## Mental model
**Analogy:** a customs desk. The parcel (JSON body) arrives as loose items. The officer repacks them into the declared box type (class-transformer `plainToInstance`), checks each item against the rules printed on the box (class-validator decorators), removes undeclared items if told to (`whitelist`) or refuses the parcel (`forbidNonWhitelisted`), and either passes the box on or hands back a rejection slip listing every problem (`400`).

**Artifact:**
```ts
class LineDto { @IsString() sku: string; @IsInt() @Min(1) qty: number; }
class CreateOrderDto {
  @IsString() customer: string;
  @ValidateNested({ each: true }) @Type(() => LineDto) lines: LineDto[];
}
app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
```

## How it works
1. **Which arguments are validated.** `ValidationPipe` skips an argument whose declared type is `String`, `Boolean`, `Number`, `Array`, `Object`, `Buffer` or `Date`, or has no type, and an argument of a custom parameter decorator unless `validateCustomDecorators: true` ✅[^src-pipe]. A parameter typed with a TypeScript `interface` is emitted as `Object` and is therefore never validated; use a class ✅[^src-pipe].
2. **The flow for a class.** The pipe converts the plain value to an instance of the declared class with `plainToInstance`, runs class-validator's `validate` on it, and throws the result of `exceptionFactory` (by default a `BadRequestException`) when there are errors ✅[^src-pipe].
3. **What the handler receives.** With `transform: true` it receives the class instance; without it, the original plain value, or a re-serialized copy when validator options such as `whitelist` are set ✅[^src-pipe]. `whitelist: true` strips properties without decorators; `forbidNonWhitelisted: true` rejects the request instead ✅[^docs-validation].
4. **Primitive conversion.** With `transform: true`, a named `@Param('id')` or `@Query('id')` typed `number` or `boolean` is converted ✅[^docs-validation][^src-pipe]. Properties inside a DTO are converted only with `transformOptions: { enableImplicitConversion: true }` or a `@Type(() => Number)` decorator ✅[^lab]. Without transformation, `ParseIntPipe`, `ParseBoolPipe` and the other built-in pipes convert one value explicitly ✅[^docs-validation].
5. **Error format (v12).** `errorFormat: 'list'` (the default) gives `message` as an array of strings; `'grouped'` gives an object keyed by property path ✅[^src-pipe][^migration].
6. **Schema-first validation (v12).** Route parameter decorators accept a `schema` option for Standard Schema libraries such as Zod; the schema is only metadata until you register `StandardSchemaValidationPipe` ✅[^migration]. That pipe returns the schema's output by default (`transform` defaults to `true`) ✅[^src-schema-pipe]. A Zod `z.object()` strips unknown keys like `whitelist`, and `z.strictObject()` rejects them ✅[^docs-validation].
7. **Error responses.** The built-in global filter handles `HttpException` and its subclasses; anything else, including a plain `Error` with a `statusCode` field, becomes `{"statusCode":500,"message":"Internal server error"}` ✅[^docs-filters][^rerun]. The exceptions are errors shaped like HTTP errors: an `http-errors` error, a `FastifyError` (or `FST_ERR_VALIDATION`), or a non-`Error` object with an integer `statusCode` from 400 to 599 and a non-empty `message`. They keep their status and, unless `expose` is `false`, their message ✅[^docs-filters][^src-base-filter][^rerun]. v12's `errorCode` option on `HttpException` and its subclasses is serialized into the body; `cause` is for logging and never serialized ✅[^docs-filters][^migration].

## Worked example
One controller, the same requests under different global pipes; bad body = `{"customer":7,"lines":[{"sku":"A","qty":0}]}`, good body = `{"customer":"c1","lines":[{"sku":"A","qty":2}],"isAdmin":true}` ✅[^lab]:

| Pipe | Request | Response |
|---|---|---|
| none | `POST /orders` bad body | `201`, handler got the bad body, not a `CreateOrderDto` instance |
| none | `GET /primitive/7` (`@Param('id') id: number`) | `{"id":"7","type":"string"}` |
| `ValidationPipe()` | `POST /orders` bad body | `400 {"message":["customer must be a string","lines.0.qty must not be less than 1"],"error":"Bad Request","statusCode":400}` |
| `ValidationPipe()` | `POST /orders` good body | `201`, `isAdmin: true` still present, not a DTO instance |
| `{ whitelist: true, transform: true }` | `POST /orders` good body | `201`, a DTO instance, `isAdmin` removed |
| `{ whitelist: true, transform: true }` | `GET /primitive/7` | `{"id":7,"type":"number"}` |
| `{ whitelist: true, transform: true }` | `GET /orders?page=2` (`@Query() q: PageQuery`, `@IsInt() @Min(1) page`) | `400` with `page must not be less than 1` and `page must be an integer number`: the DTO property stayed a string ✅[^rerun] |
| `{ transform: true, transformOptions: { enableImplicitConversion: true } }` | `GET /orders?page=2` | `{"page":2,"type":"number"}` |
| `{ whitelist: true, forbidNonWhitelisted: true }` | `POST /orders` good body | `400 {"message":["property isAdmin should not exist"],…}` |
| `{ errorFormat: 'grouped' }` | `POST /orders` bad body | `400 {"message":{"customer":["customer must be a string"],"lines.0.qty":["qty must not be less than 1"]},…}` |
| `StandardSchemaValidationPipe()` + `@Body({ schema: zodSchema })` | good body | `201`, `isAdmin` removed by `z.object()` |
| same | bad body | `400 {"message":["customer: Invalid input: expected string, received number","lines.0.qty: Too small: expected number to be >0"],…}` |
| none | `@Param('id', ParseIntPipe)` with `abc` | `400 {"message":"Validation failed (numeric string is expected)",…}` |
| none | `throw new ConflictException('Order already submitted', { errorCode: 'ORDER_ALREADY_SUBMITTED' })` | `409 {"message":"Order already submitted","error":"Conflict","statusCode":409,"errorCode":"ORDER_ALREADY_SUBMITTED"}` |
| none | `throw new Error('database password is hunter2')` | `500 {"statusCode":500,"message":"Internal server error"}` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Body typed as an `interface` or `Record<string, unknown>` | Never validated, even with a global `ValidationPipe` ✅[^src-pipe] | The emitted type is `Object`, which the pipe skips ✅[^src-pipe] |
| Nested object without `@ValidateNested()` and `@Type()` | Nested rules do not run ✅[^cv-readme][^rerun] | class-validator validates a nested object only with `@ValidateNested()`, and only when the value is an instance of a class ✅[^cv-readme]; `@Type(() => LineDto)` tells class-transformer which class to build for the nested value ✅[^ct-readme] |
| `transform: true` and a DTO number field from the query string | Still a string; `@IsInt()` fails ✅[^lab] | Only named primitive params are converted without implicit conversion ✅[^src-pipe] |
| `enableImplicitConversion` and `page=abc` | `400`: converted to `NaN`, then rejected by `@IsInt()` and `@Min(1)` ✅[^lab] | Conversion happens before validation ✅[^src-pipe] |
| Clients parse `message` | It is a string array by default and an object with `errorFormat: 'grouped'` ✅[^lab] | v12 option ✅[^migration] |
| A non-HTTP `Error`, even one with a `statusCode` field | Fixed `500` body; the message is not sent ✅[^lab][^rerun] | Unrecognized exceptions get the generic body ✅[^docs-filters] |
| A thrown plain object (not an `Error`) with an integer `statusCode` from 400 to 599 and a non-empty `message` | Sent with that status and that message, so an internal message can reach the client ✅[^rerun] | The filter treats values shaped like HTTP errors as HTTP errors ✅[^src-base-filter] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `ValidationPipe` with class-validator DTOs | Decorators on classes; remains fully supported in v12 and pairs with `ClassSerializerInterceptor` ✅[^migration] | Two libraries to configure; nested types need `@Type()` |
| `StandardSchemaValidationPipe` with Zod | One schema for parse, validation and types; strips unknown keys by default ✅[^docs-validation] | Needs v12; DTO classes are not built |
| `errorFormat: 'grouped'` | Errors keyed by field for forms ✅[^lab] | A different body shape than older clients expect |

## Takeaways
- Register one global validation pipe; for `ValidationPipe`, use `whitelist: true` and `transform: true` at least. [rule-candidate]
- Type every body, query and param object as a class (or give it a schema), never an interface. [rule-candidate]
- Add `enableImplicitConversion` or `@Type(() => Number)` for numeric DTO fields read from query strings.
- Give business errors a stable `errorCode`, and keep internal messages in logs only.

## Verification status
- Verified: 40 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64) where every behaviour marked with this note ran on 2026-12-01; probe `probe-validation`. [^lab]
- `nestjs/lab-setup.md` — re-run on 2026-12-02 of `probe-validation` plus one new probe, NestJS 12.6.3, class-validator 0.15.1, class-transformer 0.5.1 and Zod 4.6.7 in `node:24.22.1-alpine` (digest `sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53`) on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H. With `PageQuery { @IsInt() @Min(1) page }` and `{ whitelist: true, transform: true }`: `GET /orders?page=2 -> 400 {"message":["page must not be less than 1","page must be an integer number"],…}`. A DTO whose `lines` has neither `@ValidateNested()` nor `@Type()`, bad body, same pipe: `400 {"message":["customer must be a string"],…}` (no nested message). A thrown plain object `{ statusCode: 418, message: … }` got `418` with that message; a thrown `Error` with `statusCode = 409` got `500 {"statusCode":500,"message":"Internal server error"}`. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- [Validation](https://docs.nestjs.com/application/validation) — NestJS, living. Rank 1. Backs: `whitelist`, `forbidNonWhitelisted`, `transform`, primitive conversion, params as strings, explicit parse pipes, Zod `z.object()` and `z.strictObject()`. [^docs-validation]
- [Exception filters](https://docs.nestjs.com/exception-filters) — NestJS, living. Rank 1. Backs: the built-in global filter, the generic `500` body, partial `http-errors` support and `expose: false`, `errorCode`, `cause` not serialized. [^docs-filters]
- [Migration guide](https://docs.nestjs.com/migration-guide) — NestJS, living. Rank 1. Backs: `errorFormat`, route decorator `schema`, `StandardSchemaValidationPipe`, `errorCode`, class-validator still supported. [^migration]
- [class-validator README (v0.15.1)](https://github.com/typestack/class-validator/blob/v0.15.1/README.md) — typestack, 2026. Rank 1. Backs: nested objects need `@ValidateNested()` and must be class instances. [^cv-readme]
- [class-transformer README (v0.5.1)](https://github.com/typestack/class-transformer/blob/v0.5.1/README.md) — typestack, 2021. Rank 1. Backs: `@Type()` names the class of a nested object to transform into. [^ct-readme]
- [validation.pipe.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/common/pipes/validation.pipe.ts) — NestJS, 2026. Rank 1. Backs: skipped types, `plainToInstance` then `validate`, return value per option, primitive conversion for named params, `errorFormat` shapes. [^src-pipe]
- [standard-schema-validation.pipe.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/common/pipes/standard-schema-validation.pipe.ts) — NestJS, 2026. Rank 1. Backs: options and `transform` default. [^src-schema-pipe]
- [base-exception-filter.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/exceptions/base-exception-filter.ts) — NestJS, 2026. Rank 1. Backs: `handleUnknownError()` keeps the status of errors shaped like HTTP errors (`FastifyError`, `http-errors`, non-`Error` objects with a 4xx or 5xx `statusCode` and a message), and `expose: false` hides the message. [^src-base-filter]

## Related
- `nestjs/request-pipeline/request-lifecycle.md` — where pipes and filters run.
- `web-apis/http-error-mapping.md` — status codes and problem details.
- `error-handling/error-codes.md` — designing stable error codes.
