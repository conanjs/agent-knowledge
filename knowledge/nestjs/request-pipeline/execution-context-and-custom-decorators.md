---
schema: knowledge-doc/v1
type: concept
topic: nestjs/request-pipeline
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/common, @nestjs/core, @nestjs/platform-express)", "class-validator 0.15.1", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md]
tags: [nestjs, execution-context, arguments-host, reflector, metadata, custom-decorators, createParamDecorator, applyDecorators, guards]
ranked-sources: true
---

# NestJS execution context and custom decorators

## Summary
**TL;DR:** Guards, interceptors and filters receive a context object instead of `req` and `res`: `ArgumentsHost` wraps the handler's arguments and tells the transport (`getType()` is `'http'`, `'rpc'` or `'ws'`), and `ExecutionContext` adds the controller class and the handler about to run, which is how a guard reads the metadata that decorators attached ✅[^docs-context][^lab]. A metadata decorator (`Reflector.createDecorator()` or `@SetMetadata()`) only stores data; a guard or interceptor reads it with `Reflector`, where `getAllAndOverride` takes the handler's value first and `getAllAndMerge` joins handler and class values ✅[^docs-context][^lab]. Parameter decorators made with `createParamDecorator` pull a value out of the context, and a global `ValidationPipe` skips them unless `validateCustomDecorators: true` ✅[^docs-decorators][^lab].
**Use this when:** you write a guard, interceptor or filter that must work for more than one route or transport, add role or feature metadata to routes, or extract the current user into a handler parameter.
**Not this doc:** where guards and interceptors run in the request → `nestjs/request-pipeline/request-lifecycle.md`; interceptor patterns → `nestjs/request-pipeline/interceptors-and-serialization.md`.

## Problem
A guard is written once and bound to many routes, sometimes to HTTP and message handlers alike. It needs to know which route it is guarding ("does this handler require `admin`?") and which transport delivered the call, without being written against Express's `req`. Route rules declared at two levels (controller default, handler exception) must combine predictably. And the same `req.user` extraction copied into every handler is easy to get wrong.

## Mental model
**Analogy:** a stage manager's clipboard. `ArgumentsHost` is the clipboard holding whatever the venue hands over (an HTTP request and response, or a message and its context); `getType()` says which venue it is. `ExecutionContext` adds the names of the play (controller class) and the scene (handler) about to start, and the sticky notes the director left on both (metadata). The stage manager (guard) reads the notes for this scene first, then the play's notes.

**Artifact:**
```ts
export const Roles = Reflector.createDecorator<string[]>();
@Controller('ctx') @Roles(['user'])
class CtxController { @Get('admin') @Roles(['admin']) admin() {} }

canActivate(ctx: ExecutionContext) {
  const targets = [ctx.getHandler(), ctx.getClass()];
  this.reflector.getAllAndOverride(Roles, targets); // ["admin"]
  this.reflector.getAllAndMerge(Roles, targets);    // ["admin","user"]
}
```

## How it works
1. **`ArgumentsHost`.** It wraps the handler's arguments: for Express, `[request, response, next]`; for GraphQL, `[root, args, context, info]` ✅[^docs-context]. `switchToHttp()`, `switchToRpc()` and `switchToWs()` return typed helpers such as `getRequest()` ✅[^docs-context]. In the lab's HTTP guard, `getArgs().length` was 3 ✅[^lab].
2. **`getType()`.** It returns `'http'`, `'rpc'` or `'ws'`, and packages such as `@nestjs/graphql` add their own types (`'graphql'`), so one filter or guard can branch per transport ✅[^docs-context].
3. **`ExecutionContext`.** It extends `ArgumentsHost` with `getHandler()`, a reference to the handler method, and `getClass()`, the controller class (not an instance) ✅[^docs-context].
4. **Writing metadata.** `Reflector.createDecorator<T>()` makes a typed decorator; `@SetMetadata(key, value)` attaches a value under a string key, and the docs recommend wrapping it in your own decorator rather than using it on routes directly ✅[^docs-context].
5. **Reading metadata.** `reflector.get(decorator or key, target)` reads one target; `getAllAndOverride(decorator, [handler, class])` returns the first defined value in the order given; `getAllAndMerge` merges arrays and objects from all targets ✅[^docs-context].
6. **Parameter decorators.** `createParamDecorator((data, ctx) => …)` returns a decorator; the `data` argument is what you pass in `@User('email')` ✅[^docs-decorators]. `ValidationPipe` does not validate arguments of custom decorators unless `validateCustomDecorators: true` ✅[^docs-decorators]; v12 custom decorators also accept the `schema` option, validated by a `StandardSchemaValidationPipe` with `validateCustomDecorators` enabled ✅[^docs-decorators].
7. **Composition.** `applyDecorators(...)` combines several decorators into one, for example metadata plus `@UseGuards()` ✅[^docs-decorators]; `@ApiHideProperty()` from `@nestjs/swagger` does not work inside it ✅[^docs-decorators].

## Worked example
One controller with `@Roles(['user'])` on the class and a guard that prints what it sees; a middleware sets `req.user = { id: 7, email: 'a@example.test', roles: ['reader'] }`; a global `ValidationPipe()`; `EmailDto` has `@IsEmail() email` ✅[^lab]:

| Request | Guard or handler saw | Response |
|---|---|---|
| `GET /ctx/admin` (`@Roles(['admin'])`) | `type=http`, `class=CtxController`, `handler=admin`, `get(handler)=["admin"]`, override `["admin"]`, merge `["admin","user"]` | `200` |
| `GET /ctx/plain` (no handler roles) | `get(handler)=undefined`, override `["user"]`, merge `["user"]` | `200` |
| `GET /ctx/legacy` (`@SetMetadata('legacy-roles', ['ops'])`) | `reflector.get('legacy-roles', handler)=["ops"]` | `200` |
| `GET /deco/me` with `@User()` and `@User('email')` | — | `200 {"user":{"id":7,…},"email":"a@example.test"}` |
| `GET /deco/ops` with `@Auth('ops')` = `applyDecorators(SetMetadata('auth-roles', ['ops']), UseGuards(RolesGuard))` | the user has only `reader` | `403 Forbidden resource` |
| `GET /deco/reader` with `@Auth('reader')` | — | `200 reader ok` |
| `POST /deco/builtin` `@Body() dto: EmailDto`, bad email | — | `400 ["email must be an email"]` |
| `POST /deco/custom` `@RawBody() dto: EmailDto`, where `RawBody` is the lab's own `createParamDecorator` returning `req.body` (not v12's built-in `@RawBody()`), bad email | handler got a plain object, not an `EmailDto` | `201`: not validated |
| `POST /deco/custom-validated`, the same decorator given `new ValidationPipe({ validateCustomDecorators: true })` as its argument | — | `400 ["email must be an email"]` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Handler sets roles, class sets others, guard uses `get(Roles, ctx.getHandler())` | Only the handler's value; a handler without it gets `undefined`, not the class default ✅[^lab] | `get()` reads one target ✅[^docs-context] |
| `getAllAndOverride` with `[class, handler]` | The class value wins | It returns the first defined value in the order passed ✅[^docs-context] |
| Custom param decorator with a DTO type and a global `ValidationPipe` | Not validated, invalid data reaches the handler ✅[^lab] | Opt-in `validateCustomDecorators` ✅[^docs-decorators] |
| Guard written for HTTP bound to a message handler | `switchToHttp().getRequest()` returns argument 0, which for a message handler is the message data, not a request ✅[^src-context] | Branch on `getType()` first ✅[^docs-context] |

## Takeaways
- Read route metadata with `getAllAndOverride(…, [handler, class])` when a handler value should replace the controller default, and `getAllAndMerge` when both should apply. [rule-candidate]
- Wrap `@SetMetadata()` in a named decorator, or use `Reflector.createDecorator<T>()`, never raw keys on routes. [rule-candidate]
- Set `validateCustomDecorators: true` on the pipe of any custom parameter decorator whose value must be validated. [rule-candidate]

## Verification status
- Verified: 23 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/fundamentals-pipeline-2026-12-04/`](../../../research/nestjs/fundamentals-pipeline-2026-12-04/README.md) — the lab of 2026-12-04: NestJS 12.6.3 on Node.js 24.22.1 in `node:24.22.1-bookworm-slim`, class-validator 0.15.1; probe `src/context-decorators.ts`, raw output `out/context-decorators.txt`. [^lab]
- [Execution context](https://docs.nestjs.com/fundamentals/execution-context) — NestJS, living. Rank 1. Backs: `ArgumentsHost` contents, `getType()`, `switchTo*()`, `getHandler()` and `getClass()`, `Reflector.createDecorator`, `@SetMetadata`, `get`, `getAllAndOverride`, `getAllAndMerge`. [^docs-context]
- [Custom route decorators](https://docs.nestjs.com/custom-decorators) — NestJS, living. Rank 1. Backs: `createParamDecorator` and `data`, `validateCustomDecorators`, the `schema` option, `applyDecorators`, the `@ApiHideProperty()` warning. [^docs-decorators]
- [nestjs/nest `packages/core/helpers/execution-context-host.ts` at v12.6.3](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/helpers/execution-context-host.ts) — NestJS, 2026. Rank 1. Backs: Edge cases, `switchToHttp().getRequest()` and `switchToRpc().getData()` both read argument 0. [^src-context]
- `nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/request-pipeline/request-lifecycle.md` — where guards and interceptors run.
- `nestjs/request-pipeline/validation-and-errors.md` — `ValidationPipe` and its options.
- `nestjs/fundamentals/dynamic-modules-and-module-reference.md` — `DiscoveryService.createDecorator()`, the provider-level counterpart of route metadata.
