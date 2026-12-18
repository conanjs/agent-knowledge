---
schema: topic-index/v1
kind: subtopic
topic: nestjs/request-pipeline
last-updated: 2026-12-04
---

# NestJS request pipeline

What happens to an HTTP request in NestJS 12 between arrival and response: the order of middleware, guards, interceptors, pipes, the handler and exception filters at every binding level on Express and Fastify, and how validation pipes and the built-in exception filter shape requests and error responses; how a route is chosen and v12 route conflict checks, the execution context and custom decorators, and interceptors and response serialization. Not covered yet: the WebSocket pipeline; the microservice pipeline is in `nestjs/microservices/`.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [request-lifecycle.md](request-lifecycle.md) | concept | The full order, `APP_*` against `useGlobal*()`, which filter catches, Express and Fastify differences | verified |
| [sse-handler-lifecycle.md](sse-handler-lifecycle.md) | concept | `@Sse()` handlers returning a Promise: nothing is written while it is pending, a rejection becomes a normal status and JSON, headers are committed by the first event, later errors become `event: error`, auto `id:` numbers, disconnect during setup skips the subscription — NestJS 11.2.4 source | verified |
| [validation-and-errors.md](validation-and-errors.md) | concept | `ValidationPipe` options, primitive conversion, v12 `errorFormat` and Standard Schema validation, `errorCode`, the generic `500` body | verified |
| [routing-and-route-conflicts.md](routing-and-route-conflicts.md) | concept | Express declaration order and shadowed routes, v12 `routeConflictPolicy` and `routeResolutionStrategy`, Fastify differences, wildcards | verified |
| [execution-context-and-custom-decorators.md](execution-context-and-custom-decorators.md) | concept | `ArgumentsHost`, `ExecutionContext`, `Reflector` override and merge, parameter decorators, `applyDecorators`, `validateCustomDecorators` | verified |
| [interceptors-and-serialization.md](interceptors-and-serialization.md) | concept | Interceptor nesting and errors, `@Res()`, short-circuits and timeouts; `ClassSerializerInterceptor` against v12 `StandardSchemaSerializerInterceptor` | verified |

## References
- [Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle) — NestJS, living. Backs: subtopic scope.

## Related
- `nestjs/fundamentals/` — the container that builds these components.
- `web-apis/http-error-mapping.md` — status codes for errors.
