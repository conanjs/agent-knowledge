---
schema: topic-index/v1
kind: subtopic
topic: nestjs/testing-apis-and-tooling
last-updated: 2026-12-04
---

# NestJS testing, API styles, AI/MCP and tooling

How NestJS 12 applications are tested, which API styles sit beside REST, and the modules and tools around them: `@nestjs/testing` under Jest and Vitest with Supertest, OpenAPI through `@nestjs/swagger`, GraphQL, WebSocket gateways, `@nestjs/mcp` and `@nestjs/ai`, the CLI and monorepos, Devtools, deployment, serverless, and the "Coming to Nest" migration pages. Testing, OpenAPI and socket.io gateways were run in the lab; GraphQL, MCP, AI, the CLI, Devtools, deployment, serverless and migrating are covered from the docs only. Not covered: microservices transports, Fastify-specific testing, the Swagger CLI plugin in a real CLI build.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [testing-apis-and-tooling-deep-dive.md](testing-apis-and-tooling-deep-dive.md) | deep-dive | Every topic of this folder with the lab runs; synthesized into the three docs below | verified |
| [unit-and-e2e-testing.md](unit-and-e2e-testing.md) | concept | The testing module, overrides, `useMocker`, `CapturingLogger`, Supertest e2e, and Jest against Vitest on ESM-only packages | verified |
| [api-styles-openapi-graphql-websockets.md](api-styles-openapi-graphql-websockets.md) | reference | `@nestjs/swagger` output and serving, GraphQL drivers and v14 changes, gateway replies and errors | verified |
| [ai-mcp-and-tooling.md](ai-mcp-and-tooling.md) | reference | `@nestjs/mcp`, `@nestjs/ai`, the CLI and monorepos, Devtools, deployment, serverless, coming from Express or Spring Boot | verified |

## References
- [Testing](https://docs.nestjs.com/fundamentals/testing) — NestJS, living. Backs: subtopic scope.

## Related
- `nestjs/versions-and-migration.md` — the v12 upgrade, including the testing stack.
- `nestjs/lab-setup.md` — the lab stack.
