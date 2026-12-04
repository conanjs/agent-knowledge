---
schema: deep-dive/v1
topic: nestjs/testing-apis-and-tooling
status: verified
applies-to: ["NestJS 12.6.3", "@nestjs/testing 12.6.3 with Jest 30.5.2 and Vitest 5.1.2, supertest 7.3.2 (run)", "@nestjs/swagger 12.1.3 (run)", "@nestjs/websockets and @nestjs/platform-socket.io 12.6.3 with socket.io-client 4.8.4 (run)", "@nestjs/graphql 14, @nestjs/mcp, @nestjs/ai, Nest CLI, devtools, deployment, serverless, migrating pages: docs only", "Node.js 24.22.1, TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md, on: 2026-12-04 }
  - { path: nestjs/testing-apis-and-tooling/api-styles-openapi-graphql-websockets.md, on: 2026-12-04 }
  - { path: nestjs/testing-apis-and-tooling/ai-mcp-and-tooling.md, on: 2026-12-04 }
tags: [nestjs, testing, jest, vitest, supertest, openapi, swagger, graphql, websockets, socket.io, mcp, ai, cli, monorepo, devtools, deployment, serverless, migration]
ranked-sources: true
---

# Testing, API styles, AI and tooling in NestJS 12: a deep dive

## Summary
**TL;DR:** `@nestjs/testing` builds a real Nest container for a test, lets you swap any provider, guard or module, and hands you an application that Supertest can call; it works with any runner ✅[^docs-testing]. On NestJS 12 the runner matters because the `@nestjs/*` packages are ESM-only (ECMAScript modules): Vitest is the default for new ESM projects, and Jest needs Node.js 24.9+ ✅[^docs-migration] and, in the lab, also `--experimental-vm-modules` ✅[^lab]. The same application can expose a REST API described by OpenAPI (`@nestjs/swagger`), a GraphQL API (`@nestjs/graphql`), WebSocket gateways (`@nestjs/websockets`), an MCP (Model Context Protocol) server for AI assistants (`@nestjs/mcp`), and call language models (`@nestjs/ai`) ✅[^docs-openapi][^docs-graphql][^docs-gateways][^docs-mcp][^docs-ai]. Around them sit the CLI, Devtools, deployment and serverless advice, and migration guides from other frameworks ✅[^docs-cli][^docs-devtools][^docs-deployment][^docs-serverless][^docs-from-express].
**Use this when:** you set up tests for a NestJS 12 service, choose or wire an API style, add MCP or AI features, or plan the build, deployment or a migration to Nest.
**Depth:** testing in depth and run (six cases under Jest and Vitest); OpenAPI and socket.io gateways run; GraphQL, MCP, AI, the CLI and monorepos, Devtools, deployment, serverless and "Coming to Nest" from the docs only.

## 1. Mental model
**Analogy:** a flight simulator. `Test.createTestingModule()` builds the real cockpit (the same modules and dependency injection as production), and the override methods swap selected instruments for props (a fake service, a guard that always says yes). `createNestApplication()` turns the cockpit into a full simulator you can fly from outside (Supertest sends real HTTP requests to it). The API styles are the different doors passengers use to board the same plane: REST with an OpenAPI map on the wall, GraphQL, WebSocket messages, or an AI assistant through MCP; each door ends in the same providers.

**Artifact:** one test that uses both halves ✅[^docs-testing][^lab]:

```ts
const moduleRef = await Test.createTestingModule({ imports: [CatsModule] })
  .overrideProvider(CatsService).useValue({ findAll: async () => ['e2e'] })
  .compile();
const app = moduleRef.createNestApplication();
await app.init();
await request(app.getHttpServer()).get('/cats').expect(200).expect({ data: ['e2e'] });
```

## 2. Concept architecture
| Actor | Role | Package |
|---|---|---|
| `TestingModuleBuilder` | Collects module metadata and overrides; `compile()` builds the container ✅[^docs-testing] | `@nestjs/testing` |
| `TestingModule` | `get()`, `resolve()` (scoped providers), `select()`, `createNestApplication()`, `createNestMicroservice()` ✅[^docs-testing] | `@nestjs/testing` |
| Test runner | Runs the spec files; Nest does not depend on one ✅[^docs-testing] | Vitest (ESM default), Jest (CommonJS default) ✅[^docs-migration][^docs-cli] |
| Supertest | Sends HTTP requests to `app.getHttpServer()` without a port ✅[^docs-testing][^lab] | `supertest` |
| `CapturingLogger` | Records every log call for `assertLogged()` and `assertNotLogged()` ✅[^docs-testing][^lab] | `@nestjs/testing` |
| `SwaggerModule`, `DocumentBuilder` | Build an OpenAPI document from decorators and serve it ✅[^docs-openapi][^lab] | `@nestjs/swagger` |
| `GraphQLModule` with a driver | Apollo Server 5 or Mercurius behind code-first or schema-first resolvers ✅[^docs-graphql] | `@nestjs/graphql`, `@nestjs/apollo` |
| Gateway | A class with `@WebSocketGateway()`; each `@SubscribeMessage()` method handles one message type ✅[^docs-gateways] | `@nestjs/websockets`, `@nestjs/platform-socket.io` or `-ws` |
| `McpModule` | Turns provider methods into MCP tools, resources and prompts, served over Streamable HTTP at `/mcp` or over stdio ✅[^docs-mcp] | `@nestjs/mcp` |
| `AiModule` | Named models with timeouts, retries and fallbacks; agent functions as tools ✅[^docs-ai] | `@nestjs/ai` |
| Nest CLI | Scaffolds, builds, serves; standard or monorepo mode ✅[^docs-cli][^docs-workspaces] | `@nestjs/cli` |
| `DevtoolsModule` | Serves the dependency graph to the Devtools dashboard, port 8000 by default ✅[^docs-devtools] | `@nestjs/devtools-integration` |

## 3. How it works
### 3.1 The testing module
1. `Test.createTestingModule()` takes the same metadata as `@Module()` ✅[^docs-testing]. `compile()` resolves every dependency; a missing one rejects with Nest's resolution error, in the lab `Nest can't resolve dependencies of the CatsController (?)` ✅[^lab].
2. `overrideProvider(token)`, `overrideGuard()`, `overrideInterceptor()`, `overrideFilter()` and `overridePipe()` each end in `useClass`, `useValue` or `useFactory`; `overrideModule(Module).useModule(Other)` swaps a whole module, matched by reference ✅[^docs-testing]. To override a global guard (or pipe, interceptor, filter), register it as `{ provide: APP_GUARD, useExisting: JwtAuthGuard }` plus `JwtAuthGuard` as a provider, then `overrideProvider(JwtAuthGuard)` ✅[^docs-testing].
3. `useMocker(factory)` is called once for each dependency nobody provides; in the lab it was called exactly once, with the `CatsService` class ✅[^docs-testing][^lab]. `REQUEST` and `INQUIRER` cannot be auto-mocked ✅[^docs-testing].
4. By default only `error` logs reach the console during tests; `setLogger(new CapturingLogger())` records them instead, and `assertLogged({ level, context, message })` returns the first match ✅[^docs-testing][^lab].
5. `createNestApplication()` builds an Express application unless you pass an adapter; with Fastify or the Node adapter, `app.inject()` sends requests without a listening server ✅[^docs-testing].

### 3.2 Runners and ESM-only packages
NestJS 12 packages are ESM. A CommonJS test build loads them with `require()` of ESM, which Node.js supports unflagged from 20.19 and 22.12 (never on 21.x) ✅[^docs-migration]. Jest replaces Node's loader with its own module runtime:

| Run (lab, Node 24.22.1) | Result |
|---|---|
| Jest 30.5.2, compiled CommonJS spec | Suite fails: `Must use import to load ES Module: …/@nestjs/testing/index.js` ✅[^lab] |
| Same, `NODE_OPTIONS=--experimental-vm-modules` | 6 of 6 pass, with Node's `ExperimentalWarning: VM Modules is an experimental feature` ✅[^lab] |
| Vitest 5.1.2 `--globals`, compiled spec | 6 of 6 pass ✅[^lab] |
| Vitest 5.1.2 `--globals`, TypeScript spec, no SWC | 6 of 6 pass, constructor injection by type works ✅[^lab] |

Why Jest needs the flag: its require(esm) path is taken only when `vm.SourceTextModule?.prototype.hasAsyncGraph` is a function (`supportsSyncEvaluate` in Jest 30.5.2) ✅[^jest-src], and Node exposes `vm.SourceTextModule` only under `--experimental-vm-modules`, with `hasAsyncGraph()` added in Node.js 24.9.0 ✅[^node-vm]. Corrected on 2026-12-04: this sentence was cited to the lab (`[^lab]`), which read the check in `node_modules/jest-runtime/build/index.js` (not committed); it now cites Jest's and Node's own sources. The migration guide states only the Node 24.9 floor ✅[^docs-migration].

Vitest transforms TypeScript with Vite's Oxc transform. Called directly, that transform emits `design:paramtypes` (the metadata Nest's injector reads) only when `tsconfig.json` has `emitDecoratorMetadata: true` ✅[^lab]. Yet the Vitest run still injected by type with the setting turned off, and the lab did not find which settings Vitest applied ✅[^lab]. Keep `emitDecoratorMetadata` on, as the migration guide's `tsconfig.json` does ✅[^docs-migration].

### 3.3 OpenAPI
`SwaggerModule.createDocument(app, config)` walks the routes and decorators; `SwaggerModule.setup('api', app, document)` serves the UI at `/api` and the document at `/api-json` and `/api-yaml`, to anyone who can reach the app, in every environment ✅[^docs-openapi][^lab]. TypeScript's metadata cannot list a class's properties, so without `@ApiProperty()` or the opt-in CLI plugin a DTO (data transfer object) property is missing from the schema ✅[^docs-openapi-plugin][^lab]. The plugin runs in the Nest CLI build, in a custom webpack build through `ts-loader`, under `ts-jest` with an AST transformer file, and with the SWC builder only with type checking, not in a plain `tsc` build; it reads only files ending `.dto.ts` or `.entity.ts` by default ✅[^docs-openapi-plugin]. Corrected on 2026-12-04: this sentence read "The plugin runs only in the Nest CLI build", but the plugin page documents the webpack, `ts-jest` and SWC routes too. Zod 4.2+ schemas are converted to JSON Schema by Nest itself ✅[^docs-openapi].

### 3.4 GraphQL
`GraphQLModule.forRoot<ApolloDriverConfig>({ driver: ApolloDriver, … })` configures Apollo Server (Express by default, installed with `@as-integrations/express5`; Fastify through `@as-integrations/fastify`) or Mercurius; `@nestjs/apollo` 14 needs Apollo Server 5 ✅[^docs-graphql]. Code first generates the schema from decorated classes; schema first generates TypeScript types from SDL (Schema Definition Language) files ✅[^docs-graphql]. In v14 GraphiQL is the only built-in IDE, on by default with the Apollo driver only when `NODE_ENV` is not `production` (`playground` survives only as a deprecated alias) and subscriptions use `graphql-ws`, not `subscriptions-transport-ws` ✅[^docs-graphql][^docs-migration].

### 3.5 WebSocket gateways
A gateway listens on the HTTP server's port unless given one, and takes socket.io server options as its second argument ✅[^docs-gateways][^lab]. Returning a value acknowledges the message; returning `{ event, data }` emits an event instead; `@Ack()` hands you the callback ✅[^docs-gateways][^lab]. Guards, pipes, interceptors and filters apply to gateways ✅[^docs-gateways]; in the lab a guard returning `false` and a `WsException` both reached the client as an `exception` event ✅[^lab]. An `async handleConnection()` does not gate messages: Nest handles messages that arrive before it finishes ✅[^docs-gateways].

### 3.6 MCP and AI
`McpModule.forRoot({ name, version, instructions })` scans every provider at startup (or the modules in `include`) for tool, resource and prompt decorators; calls run through the same guards, interceptors, pipes and filters as routes ✅[^docs-mcp]. Schemas come from any Standard Schema library that produces JSON Schema; Zod 3 is refused at startup ✅[^docs-mcp]. `connectMcpClient()` from `@nestjs/mcp/testing` connects the official SDK client in memory, through the same handler as the HTTP endpoint, with no HTTP server ✅[^docs-mcp-testing]. `AiModule.forRoot({ models, defaults })` registers models from AI SDK provider packages by name; calls run on `@nestjs/resilience` policies, and methods marked `@AgentFunction()` become tools the model can call, through the same enhancers ✅[^docs-ai].

### 3.7 CLI, monorepos, Devtools, deployment, serverless
`nest new` asks for ESM (default, Vitest) or CommonJS (Jest); both use oxlint ✅[^docs-cli][^docs-migration]. Monorepo mode, entered by `nest generate app` or `nest generate library`, shares one `node_modules` and `package.json`; the modes differ only in how projects are built and in built-in library support ✅[^docs-cli][^docs-workspaces]. Devtools needs `snapshot: true` in `NestFactory.create()` and `DevtoolsModule.register({ http: process.env.NODE_ENV !== 'production' })` ✅[^docs-devtools]. The deployment page lists building to `dist/main.js`, `NODE_ENV=production`, health checks, logging, scaling and a Dockerfile ✅[^docs-deployment]. For serverless, bundling with webpack (`nest build --webpack`, with the page's config that also bundles `node_modules`) cut a starter standalone app's bootstrap from 111.7 ms to 31.9 ms in the docs' benchmark on a 2014 MacBook Pro, and lazy-loading modules trims more ✅[^docs-serverless].

### 3.8 Coming to Nest
The "Coming to Nest" section has pages for Express, Fastify, Spring Boot, ASP.NET Core, Django, FastAPI and Laravel ✅[^docs-repo]. From Express, Nest can run on the existing Express 5 app and take routes one at a time, or replace it in one release ✅[^docs-from-express]. The Spring Boot page maps concepts one to one, for example `@Service` to `@Injectable()`, `@ControllerAdvice` to exception filters, MockMvc to `@nestjs/testing` with Supertest ✅[^docs-from-spring].

## 4. Worked examples
### 4.1 One spec, three runners (lab, 2026-12-04)
`src/tests/cats.spec.ts` ran unchanged: A real module, B `overrideProvider().useValue()`, C `useMocker()`, D missing provider, E `CapturingLogger`, F Supertest e2e with an unknown route answering `404` ✅[^lab]. Jest failed to load it until `--experimental-vm-modules`; Vitest passed on both JavaScript and TypeScript ✅[^lab].

### 4.2 An OpenAPI document from a DTO without the plugin
`CreateCatDto { @ApiProperty({ example: 'Tom' }) name; @ApiProperty({ required: false, minimum: 0 }) age?; breed }` produced `properties: { name, age }`, `required: ["name"]`, and no `breed` ✅[^lab].

### 4.3 Gateway answers
| Client sends | Client receives |
|---|---|
| `echo` with ack | `{"echoed":{"n":1}}` as the ack ✅[^lab] |
| `emit`, handler returns `{ event: 'reply', data }` | event `reply` ✅[^lab] |
| `fail`, handler throws `WsException('bad cat')` | event `exception` `{"status":"error","message":"bad cat","cause":{"pattern":"fail","data":{}}}` ✅[^lab] |
| `crash`, handler throws `Error` | event `exception` with `Internal server error` ✅[^lab] |
| `secret` without the token the guard wants | event `exception` with `Forbidden resource` ✅[^lab] |

## 5. Reference & invariants
- `resolve()` returns a new instance per context identifier for scoped providers; `get()` retrieves only static instances ✅[^docs-testing].
- Jest on NestJS 12: Node.js 24.9+ ✅[^docs-migration], and `--experimental-vm-modules` on Jest 30.5.2 ✅[^lab].
- The OpenAPI document lists only properties that a decorator or the CLI plugin declared ✅[^docs-openapi-plugin][^lab].
- `@nestjs/apollo` 14 ↔ Apollo Server 5 ✅[^docs-graphql].
- MCP endpoint: `/mcp` on the application's own server ✅[^docs-mcp].
- Devtools: never in production; port 8000 ✅[^docs-devtools].

## 6. Trade-offs, pitfalls & misconceptions
| Pitfall | What happens |
|---|---|
| Jest on NestJS 12 without `--experimental-vm-modules` | The suite does not load, even on Node 24.22.1 ✅[^lab] |
| Jest on Node older than 24.9 | `ERR_REQUIRE_ASYNC_MODULE` ✅[^docs-migration] |
| DTO properties without `@ApiProperty()` in a `tsc` or SWC build without the plugin | Silently absent from the document ✅[^docs-openapi-plugin][^lab] |
| `SwaggerModule.setup()` in production | The UI and document are public in every environment ✅[^docs-openapi] |
| Error details over WebSockets | The `exception` event echoes the message pattern and the data the client sent ✅[^lab] |
| Async `handleConnection()` as an authentication gate | Messages are handled before it finishes; use a guard per message ✅[^docs-gateways] |
| Unit-testing an MCP tool by calling the method | Skips schema validation, guards, interceptors and result shaping; use `connectMcpClient()` ✅[^docs-mcp-testing] |
| `DevtoolsModule` with `http: true` in production | Exposes the application graph; gate it on `NODE_ENV` ✅[^docs-devtools] |
| Express 4 app under Nest's Express adapter | Fails at startup; upgrade to Express 5 first ✅[^docs-from-express] |

## References
- [`research/nestjs/testing-apis-tooling-2026-12-04/`](../../../research/nestjs/testing-apis-tooling-2026-12-04/README.md) — the lab of 2026-12-04: NestJS 12.6.3, `@nestjs/testing` 12.6.3 with Jest 30.5.2, Vitest 5.1.2 and Supertest 7.3.2, `@nestjs/swagger` 12.1.3, socket.io gateway with `socket.io-client` 4.8.4, in `node:24.22.1-bookworm-slim`, Docker 29.9.2 on Windows 11 x64; raw outputs `out/test-jest-dist.txt`, `out/test-jest-dist-vm-modules.txt`, `out/test-vitest-dist.txt`, `out/test-vitest-src.txt`, `out/test-vitest-src-no-metadata.txt`, `out/check-oxc.txt`, `out/probe-swagger.txt`, `out/probe-ws.txt`; Jest's capability check read in `node_modules/jest-runtime/build/index.js` line 4442. [^lab]
- [Testing](https://docs.nestjs.com/fundamentals/testing) — NestJS, living. Rank 1. Backs: the testing module, overrides, `useMocker`, `resolve()`, `CapturingLogger`, e2e with Supertest, adapters, global enhancers. [^docs-testing]
- [Migration guide](https://docs.nestjs.com/migration-guide) — NestJS, living. Rank 1. Backs: ESM packages, Vitest default, Jest's Node 24.9 floor, `tsconfig.json`, GraphQL v14 changes. [^docs-migration]
- [OpenAPI introduction](https://docs.nestjs.com/openapi/introduction) — NestJS, living. Rank 1. Backs: `createDocument`, `setup` paths and exposure warning, Standard Schema conversion. [^docs-openapi]
- [OpenAPI CLI plugin](https://docs.nestjs.com/openapi/cli-plugin) — NestJS, living. Rank 1. Backs: why properties need decorators, what the plugin adds, file suffixes. [^docs-openapi-plugin]
- [GraphQL quick start](https://docs.nestjs.com/graphql/quick-start) — NestJS, living. Rank 1. Backs: drivers, Apollo Server 5, code first and schema first, GraphiQL. [^docs-graphql]
- [Gateways](https://docs.nestjs.com/websockets/gateways) — NestJS, living. Rank 1. Backs: port, options, acknowledgements, `@Ack()`, `{ event, data }`, enhancers, `handleConnection` warning. [^docs-gateways]
- [Model Context Protocol](https://docs.nestjs.com/mcp/overview) — NestJS, living. Rank 1. Backs: `McpModule`, discovery, enhancers, schemas, transports, `/mcp`. [^docs-mcp]
- [MCP testing](https://docs.nestjs.com/mcp/testing) — NestJS, living. Rank 1. Backs: unit tests versus `connectMcpClient()`. [^docs-mcp-testing]
- [AI](https://docs.nestjs.com/ai/overview) — NestJS, living. Rank 1. Backs: `AiModule`, models, resilience policies, agent functions. [^docs-ai]
- [CLI overview](https://docs.nestjs.com/cli/overview) — NestJS, living. Rank 1. Backs: `nest new` prompts, Vitest or Jest, oxlint, standard and monorepo modes. [^docs-cli]
- [Workspaces](https://docs.nestjs.com/cli/monorepo) — NestJS, living. Rank 1. Backs: monorepo mode, apps and libraries. [^docs-workspaces]
- [Devtools overview](https://docs.nestjs.com/devtools/overview) — NestJS, living. Rank 1. Backs: `snapshot`, `DevtoolsModule`, port 8000, production gate. [^docs-devtools]
- [Deployment](https://docs.nestjs.com/deployment) — NestJS, living. Rank 1. Backs: the deployment checklist. [^docs-deployment]
- [Serverless](https://docs.nestjs.com/faq/serverless) — NestJS, living. Rank 1. Backs: cold starts, webpack bundling, lazy-loaded modules. [^docs-serverless]
- [Migrating from Express](https://docs.nestjs.com/migrating/express) — NestJS, living. Rank 1. Backs: the two approaches, Express 5 requirement. [^docs-from-express]
- [Coming from Spring Boot](https://docs.nestjs.com/migrating/spring-boot) — NestJS, living. Rank 1. Backs: the concept mapping. [^docs-from-spring]
- [nestjs/docs.nestjs.com `content/migrating/`](https://github.com/nestjs/docs.nestjs.com/tree/6c3251a0c6e36a9ffcd53ff7ac8e35d45bf272ea/content/migrating) — NestJS docs repository at commit `6c3251a` (2026-12-02). Rank 1. Backs: the seven "Coming to Nest" pages (Express, Fastify, Spring Boot, ASP.NET Core, Django, FastAPI, Laravel). [^docs-repo]
- [jest-runtime `nodeCapabilities.ts` at v30.5.2](https://github.com/jestjs/jest/blob/v30.5.2/packages/jest-runtime/src/internals/nodeCapabilities.ts) — Jest project, 2026. Rank 1. Backs: §3.2, Jest's `supportsSyncEvaluate` check (re-opened 2026-12-04). [^jest-src]
- [VM (executing JavaScript), Node.js v24 docs](https://nodejs.org/docs/latest-v24.x/api/vm.html) — Node.js project, living. Rank 1. Backs: §3.2, `vm.SourceTextModule` behind `--experimental-vm-modules`, `hasAsyncGraph()` added in v24.9.0 (read at tag v24.22.1, 2026-12-04). [^node-vm]

## Related
- `nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md` — the testing module and runners in depth.
- `nestjs/testing-apis-and-tooling/api-styles-openapi-graphql-websockets.md` — the three API styles as a lookup.
- `nestjs/testing-apis-and-tooling/ai-mcp-and-tooling.md` — MCP, AI, CLI, Devtools, deployment, serverless, migrating.
- `nestjs/versions-and-migration.md` — the v12 upgrade.
- `nestjs/lab-setup.md` — the lab stack.
