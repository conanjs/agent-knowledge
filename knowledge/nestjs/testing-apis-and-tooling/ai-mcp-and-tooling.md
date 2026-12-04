---
schema: knowledge-doc/v1
type: reference
topic: nestjs/testing-apis-and-tooling
status: verified
applies-to: ["NestJS 12", "@nestjs/mcp, @nestjs/ai, Nest CLI, @nestjs/devtools-integration (docs only, not run)", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/testing-apis-and-tooling/testing-apis-and-tooling-deep-dive.md]
tags: [nestjs, mcp, ai, agents, cli, monorepo, devtools, deployment, serverless, migration, express, spring-boot]
ranked-sources: true
---

# NestJS AI and MCP modules, CLI, Devtools, deployment and migrating: a lookup

## Summary
**TL;DR:** What each NestJS 12 module and tool on the AI, CLI, Devtools, deployment, serverless and "Coming to Nest" pages does, how it is registered, and its documented limits: `@nestjs/mcp` serves provider methods to AI assistants, `@nestjs/ai` calls language models with resilience policies, the CLI scaffolds standard or monorepo projects, Devtools draws the dependency graph ✅[^docs-mcp][^docs-ai][^docs-cli][^docs-devtools]. Nothing on this page was run; every row comes from the docs pages read on 2026-12-04.
**Use this when:** you add an MCP server or model calls to a Nest app, set up a project or monorepo, prepare a deployment or a serverless function, or plan a move from Express or Spring Boot.
**Not this doc:** testing ordinary providers and HTTP routes → `nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md`; resilience policies → `nestjs/security-and-observability/resilience-health-and-tracing.md`.

## Scope
NestJS 12 documentation only. **MCP** (Model Context Protocol) is how an AI assistant (the MCP client) reaches an application (the MCP server); a **tool** is an action the model calls, a **resource** data it reads by URI (uniform resource identifier), a **prompt** a template the user picks ✅[^docs-mcp]. **Standard Schema** is a shared interface that validation libraries such as Zod implement ✅[^docs-mcp].

## Catalog
### `@nestjs/mcp`
| Item | Value ✅[^docs-mcp] |
|---|---|
| Install | `@nestjs/mcp @modelcontextprotocol/server zod` |
| Register | `McpModule.forRoot({ name, version, instructions })`; `include: [Module]` limits discovery |
| Discovery | Every provider is scanned at startup for tool, resource and prompt decorators |
| Pipeline | Calls go through guards, interceptors, pipes and exception filters, as routes do |
| Transports | Streamable HTTP at `/mcp` on the app's own server; stdio for a locally launched process |
| Authorization | OAuth 2.1 on the HTTP endpoint, with scopes per tool |
| Schemas | Any Standard Schema library that yields JSON Schema: Zod 4.2+, ArkType, Valibot via `toStandardJsonSchema()`; Zod 3 refused at startup |

| Testing | Value ✅[^docs-mcp-testing] |
|---|---|
| Unit test | Call the method; skips validation, guards, interceptors and result shaping |
| In-memory client | `connectMcpClient(moduleRef, { token })` from `@nestjs/mcp/testing`, the SDK `Client` from `@modelcontextprotocol/client`; no HTTP server |
| Tool errors | Come back as results with `isError`, not as thrown exceptions |
| Resource and prompt errors | JSON-RPC errors the client throws |
| Missing scope | On a server configured with `auth` (the testing page's order API): fails before the method runs; a client without a token cannot connect |

### `@nestjs/ai`
| Item | Value ✅[^docs-ai] |
|---|---|
| Install | `@nestjs/ai @nestjs/resilience ai @ai-sdk/<provider> zod` |
| Models | `AiModule.forRoot({ models: { default, fast: { model, fallback } }, defaults: { timeout, retry } })`; calls without a model name use `default` |
| Per-model settings | `fallback`, `pricing`, `timeout`, `retry`, generation settings such as `maxOutputTokens` |
| Providers | Any AI SDK provider package (`@ai-sdk/anthropic`, `@ai-sdk/openai`, `@ai-sdk/google`, …) |
| Resilience | Model calls run on `@nestjs/resilience` policies |
| Agent functions | Methods with `@AgentFunction()` become tools the model calls, through guards, interceptors, pipes and filters; one method can serve both AI and MCP |
| Also covered | Structured output validated by a schema, budgets per call, streaming chat, durable agent runs, embeddings, tests without a model provider |

### Nest CLI and workspaces
| Item | Value |
|---|---|
| Run without installing | `npx @nestjs/cli@latest` ✅[^docs-cli] |
| `nest new` | Prompts ESM (default, Vitest) or CommonJS (Jest); both lint with oxlint; `--minimal` makes a one-file app ✅[^docs-cli] |
| Faster builds | The SWC builder, about 10 times faster than `tsc` per the docs ✅[^docs-cli] |
| Standard mode | One project, own `node_modules` and `package.json` ✅[^docs-cli][^docs-workspaces] |
| Monorepo mode | Entered by adding a project with `nest generate app` or `nest generate library`; shared `node_modules` and `package.json`; the two modes differ only in the build (monorepo default compiler rspack, `tsc` in standard mode) and in built-in library support ✅[^docs-cli][^docs-workspaces] |

### Devtools
| Item | Value ✅[^docs-devtools] |
|---|---|
| Enable | `NestFactory.create(AppModule, { snapshot: true })`, `npm i @nestjs/devtools-integration` |
| Module | `DevtoolsModule.register({ http: process.env.NODE_ENV !== 'production' })` |
| Server | Port 8000 by default (`port` option); the dashboard is devtools.nestjs.com |
| Production | Never run it there; `http: false` exposes nothing |

### Deployment and serverless
| Item | Value |
|---|---|
| Node.js | 20.19+ (22.12+ on the 22 line); prefer an active LTS (long-term support) line ✅[^docs-deployment] |
| Build | `npm run build` (usually `nest build`), entry `dist/main.js` (`dist/src/main.js` when `.ts` files in the project root are compiled too); pass the project name in a monorepo ✅[^docs-deployment] |
| Runtime | `NODE_ENV=production node dist/main.js`; health checks, logging, observability, scaling and a Dockerfile are covered ✅[^docs-deployment] |
| Serverless cold start | In the docs' benchmark (a starter app with one module, controller and service, on a MacBook Pro Mid 2014, 2.5 GHz quad-core Core i7), bundling with webpack (`nest build --webpack`, with the page's own config that bundles `node_modules` too, not the CLI's default config) cut the standalone-app bootstrap from 111.7 ms to 31.9 ms ✅[^docs-serverless] |
| Serverless bundle | `@nestjs/cli` 12.0.8+'s default webpack config exposes the exported `handler` (`output.library.type: 'commonjs2'`), as long as a custom `webpack.config.js` keeps `...options.output`; otherwise set `output.libraryTarget: 'commonjs2'` ✅[^docs-serverless] |
| Lazy loading | `LazyModuleLoader.load(() => Module)` keeps rarely used modules out of the cold start ✅[^docs-serverless] |

### Coming to Nest
| From | Key points |
|---|---|
| Express | Route by route on the existing app (Express 5 required; Express 4 fails at startup) or all at once; remove a catch-all `404` handler; Express middleware runs for Nest routes, the Express error handler does not ✅[^docs-from-express] |
| Spring Boot | `@Service` → `@Injectable()`, `@Bean` → factory providers, `@ControllerAdvice` → exception filters, Resilience4j → `@nestjs/resilience`, Actuator → `@nestjs/terminus`, MockMvc → `@nestjs/testing` with Supertest ✅[^docs-from-spring] |
| Others | Pages for Fastify, ASP.NET Core, Django, FastAPI and Laravel ✅[^docs-repo] |

## Lookup notes
- An MCP tool and an AI agent function can be the same method, and its guards apply to both consumers ✅[^docs-ai].
- A CommonJS app can stay CommonJS while moving to Nest; it loads the ESM packages on the Node versions in the migration guide ✅[^docs-from-express].

## Takeaways
- Test MCP servers through `connectMcpClient()`, not only by calling methods. [rule-candidate]
- Gate `DevtoolsModule`'s `http` on `NODE_ENV`. [rule-candidate]
- For serverless, bundle with webpack and lazy-load modules the first request does not need.

## Verification status
- Verified: 23 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Model Context Protocol](https://docs.nestjs.com/mcp/overview) — NestJS, living. Rank 1. Backs: install, registration, discovery, pipeline, transports, authorization, schemas, terms. [^docs-mcp]
- [MCP testing](https://docs.nestjs.com/mcp/testing) — NestJS, living. Rank 1. Backs: unit versus in-memory client tests, errors, scopes. [^docs-mcp-testing]
- [AI](https://docs.nestjs.com/ai/overview) — NestJS, living. Rank 1. Backs: install, models, settings, resilience, agent functions, chapter contents. [^docs-ai]
- [CLI overview](https://docs.nestjs.com/cli/overview) — NestJS, living. Rank 1. Backs: `nest new`, SWC hint, modes. [^docs-cli]
- [Workspaces](https://docs.nestjs.com/cli/monorepo) — NestJS, living. Rank 1. Backs: standard and monorepo modes. [^docs-workspaces]
- [Devtools overview](https://docs.nestjs.com/devtools/overview) — NestJS, living. Rank 1. Backs: setup, port, production gate. [^docs-devtools]
- [Deployment](https://docs.nestjs.com/deployment) — NestJS, living. Rank 1. Backs: Node versions, build, runtime checklist. [^docs-deployment]
- [Serverless](https://docs.nestjs.com/faq/serverless) — NestJS, living. Rank 1. Backs: benchmark numbers, handler export, lazy loading. [^docs-serverless]
- [Migrating from Express](https://docs.nestjs.com/migrating/express) — NestJS, living. Rank 1. Backs: approaches, Express 5, middleware table, CommonJS note. [^docs-from-express]
- [Coming from Spring Boot](https://docs.nestjs.com/migrating/spring-boot) — NestJS, living. Rank 1. Backs: the concept mapping. [^docs-from-spring]
- [nestjs/docs.nestjs.com `content/migrating/`](https://github.com/nestjs/docs.nestjs.com/tree/6c3251a0c6e36a9ffcd53ff7ac8e35d45bf272ea/content/migrating) — NestJS docs repository at commit `6c3251a` (2026-12-02). Rank 1. Backs: the seven "Coming to Nest" pages (Express, Fastify, Spring Boot, ASP.NET Core, Django, FastAPI, Laravel). [^docs-repo]
- `nestjs/testing-apis-and-tooling/testing-apis-and-tooling-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/testing-apis-and-tooling/testing-apis-and-tooling-deep-dive.md`
- `nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md`
- `nestjs/security-and-observability/resilience-health-and-tracing.md` — the policies AI calls run on.
