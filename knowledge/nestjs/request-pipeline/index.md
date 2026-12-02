---
schema: topic-index/v1
kind: subtopic
topic: nestjs/request-pipeline
last-updated: 2026-12-01
---

# NestJS request pipeline

What happens to an HTTP request in NestJS 12 between arrival and response: the order of middleware, guards, interceptors, pipes, the handler and exception filters at every binding level on Express and Fastify, and how validation pipes and the built-in exception filter shape requests and error responses. Not covered yet: controllers and routing in detail, custom decorators, serialization and the microservice and WebSocket pipelines.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [request-lifecycle.md](request-lifecycle.md) | concept | The full order, `APP_*` against `useGlobal*()`, which filter catches, Express and Fastify differences | verified |
| [validation-and-errors.md](validation-and-errors.md) | concept | `ValidationPipe` options, primitive conversion, v12 `errorFormat` and Standard Schema validation, `errorCode`, the generic `500` body | verified |

## References
- [Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle) — NestJS, living. Backs: subtopic scope.

## Related
- `nestjs/fundamentals/` — the container that builds these components.
- `web-apis/http-error-mapping.md` — status codes for errors.
