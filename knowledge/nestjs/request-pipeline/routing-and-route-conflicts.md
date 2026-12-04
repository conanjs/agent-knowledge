---
schema: knowledge-doc/v1
type: concept
topic: nestjs/request-pipeline
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/core, @nestjs/platform-express with Express 5.3.0, @nestjs/platform-fastify with Fastify 5.12.8)", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md]
tags: [nestjs, routing, controllers, route-conflicts, routeConflictPolicy, routeResolutionStrategy, express, fastify, wildcard]
ranked-sources: true
---

# NestJS routing and v12 route conflicts

## Summary
**TL;DR:** On the default Express adapter, Nest registers routes in declaration order, so `@Get(':id')` declared before `@Get('me')` answers `GET /users/me` with `id = "me"`, and no route-conflict warning appears at startup ✅[^docs-controllers][^lab] (corrected on 2026-12-04: this said "nothing warns at startup", but the lab's default Express run did log one warning, the unrelated `LegacyRouteConverter` warning for `/files/*`). NestJS 12 adds two opt-in options to `NestFactory.create()`: `routeConflictPolicy` reports duplicate or shadowed routes at startup (`warn`) or refuses to start (`error`), and `routeResolutionStrategy: 'specificity'` registers literal segments before parameters before wildcards ✅[^docs-controllers][^lab]. Fastify already ranks routes by specificity, so the order problem is Express's ✅[^docs-controllers][^lab].
**Use this when:** a request reaches the wrong handler, you add a literal route next to a parametric one, or you turn on route conflict checks when upgrading to v12.
**Not this doc:** what runs around the handler once a route matched → `nestjs/request-pipeline/request-lifecycle.md`; the full v11 → v12 change list → `nestjs/versions-and-migration.md`.

## Problem
Two handlers can both match one URL. `GET /users/:id` and `GET /users/me` both match `/users/me`; on Express the first registered wins, so the order of methods in a class decides the behaviour ✅[^docs-controllers]. The application boots without a warning and the bug shows only when a request goes to the wrong handler; a `ParseIntPipe` on `:id` does not help, because routing picks the handler before any pipe runs ✅[^docs-controllers]. Two controllers that declare the same method and path are the same problem in its plain form: Express silently answers with the first one ✅[^lab].

## Mental model
**Analogy:** a mail room with labelled pigeonholes checked from left to right. Express is a clerk who drops each letter into the first pigeonhole whose label fits, so a pigeonhole labelled "any name" placed before "Me" catches every letter for "Me". Fastify is a clerk who always tries the most exact label first. `'specificity'` re-sorts the pigeonholes for the Express clerk; `routeConflictPolicy` is an inspector who walks the wall at opening time and reports labels that overlap.

**Artifact:**
```ts
@Controller('users')
class UsersController {
  @Get(':id') findOne(@Param('id') id: string) { return `findOne(id=${id})`; }
  @Get('me') findMe() { return 'findMe()'; }        // declared second
}
const app = await NestFactory.create(AppModule, {
  routeConflictPolicy: { duplicate: 'error', shadow: 'warn' },   // v12, default 'off'
  routeResolutionStrategy: 'specificity',                        // v12, default 'declaration'
});
```

## How it works
1. **Registration order.** Nest registers each controller's routes in declaration order; on an order-sensitive adapter, such as the default `ExpressAdapter`, the first route that matches handles the request ✅[^docs-controllers].
2. **`routeConflictPolicy`.** It takes a severity, `'off'` (the default), `'warn'` or `'error'`, for two kinds of conflict: `duplicate` (same method, path, host and version) and `shadow` (two patterns that can match the same request) ✅[^docs-controllers]. With `'error'`, all conflicting pairs go into one `RouteConflictException`, thrown when the application initializes (`app.init()`, or `app.listen()` without an explicit `init()`) ✅[^docs-controllers]. The lab's warning names both handlers and which one wins: `Route GET /users/me (UsersController#findMe) is shadowed by GET /users/:id (UsersController#findOne)` ✅[^lab].
3. **`routeResolutionStrategy`.** `'declaration'` (the default) keeps the old order; `'specificity'` registers literal segments first, then parameters, then wildcards ✅[^docs-controllers].
4. **Adapters differ.** `FastifyAdapter` and `NodeAdapter` already rank routes by specificity, so `'specificity'` has no effect there and `shadow` reports only routes that differ by parameter names alone (`/users/:id` and `/users/:username`); `duplicate` is checked on all three adapters ✅[^docs-controllers].
5. **Wildcards.** A trailing `*` matches any rest of the path on Express, Fastify and the Node adapter; Express 5 itself wants a named wildcard (`{*splat}`), and Nest keeps the unnamed `*` working through a compatibility layer ✅[^docs-controllers]. On Express, that layer logged a `LegacyRouteConverter` warning and converted `/files/*` to `/files/{*path}`, which still matched `/files/a/b.txt` ✅[^lab]. A wildcard in the middle of a path needs a named wildcard on Express and is not supported on Fastify ✅[^docs-controllers].

## Worked example
`UsersController` above (`:id` declared before `me`), a `FilesController` with `@Get('*')`, two controllers that both declare `GET /dup/x`, and a `NamesController` with `:id` and `:username` ✅[^lab]:

| Adapter and options | Request or event | Result |
|---|---|---|
| Express, defaults | `GET /users/me` | `200 findOne(id=me)`: the shadowed handler never runs |
| Express, `routeResolutionStrategy: 'specificity'` | `GET /users/me`, `GET /users/42` | `200 findMe()`, `200 findOne(id=42)` |
| Express, `routeConflictPolicy: { shadow: 'warn' }` | startup, then `GET /users/me` | the shadow warning above, then still `findOne(id=me)`: a warning does not change routing |
| Express, `{ shadow: 'error' }` | startup | `RouteConflictException: Conflicting HTTP routes detected: … Adjust route declarations or relax the 'routeConflictPolicy' option …` |
| Express, defaults, two `GET /dup/x` | `GET /dup/x` | `200 A`: the first controller, silently |
| Express or Fastify, `{ duplicate: 'error' }` | startup | `RouteConflictException` with `Duplicate route: GET /dup/x is registered by both DupA#a and DupB#b.` |
| Fastify, defaults | `GET /users/me` | `200 findMe()` |
| Fastify, `{ shadow: 'warn' }` | startup | no warning for `/users/me` against `/users/:id` |
| Fastify, `:id` and `:username`, `{ shadow: 'warn' }` | startup | Nest's shadow warning, then Fastify refuses the second route: `FastifyError: Method 'GET' already declared for route '/names/:username'` |
| Express, `:id` and `:username`, `{ shadow: 'warn' }` | `GET /names/ann` | the warning, then `200 byId(ann)` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `ParseIntPipe` on the shadowing `:id` | Does not send `me` to `findMe()` ✅[^docs-controllers] | The handler is chosen before pipes run ✅[^docs-controllers] |
| `shadow: 'warn'` left on in production | The app starts and keeps the old routing ✅[^lab] | `warn` only logs ✅[^docs-controllers] |
| Two params that differ only by name on Fastify, run with `shadow: 'warn'` | The app fails at startup ✅[^lab] | Fastify's own router rejects the second route (`FastifyError: Method 'GET' already declared …`) ✅[^lab]; Fastify raises it while the route is added, as `FST_ERR_DUPLICATED_ROUTE` in `lib/route.js` ✅[^fastify-route]. Corrected on 2026-12-04: the case said "with or without Nest's policy", but the lab ran it only with `shadow: 'warn'`; the error comes from Fastify's route registration, not from the policy |
| Unnamed `@Get('*')` on Express | Works, with a startup warning ✅[^lab] | Nest's compatibility layer converts it to a named wildcard ✅[^docs-controllers][^lab] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Declare static paths before parametric ones by hand | No new options ✅[^docs-controllers] | Breaks silently when someone reorders methods |
| `routeResolutionStrategy: 'specificity'` | Order no longer matters on Express ✅[^docs-controllers][^lab] | Routing differs from declaration order, which can change behaviour of an app that relied on it |
| `routeConflictPolicy` with `'error'` | Every conflict found at startup, all at once ✅[^docs-controllers] | An existing app may refuse to start until the routes are fixed |

## Takeaways
- Turn on `routeConflictPolicy: { duplicate: 'error', shadow: 'warn' }` in v12 applications, and fix every warning. [rule-candidate]
- On Express, either use `routeResolutionStrategy: 'specificity'` or declare literal routes before parametric ones. [rule-candidate]
- Write wildcards as named wildcards (`{*path}`) so the Express compatibility layer has nothing to convert.

## Verification status
- Verified: 28 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/fundamentals-pipeline-2026-12-04/`](../../../research/nestjs/fundamentals-pipeline-2026-12-04/README.md) — the lab of 2026-12-04: NestJS 12.6.3 on Node.js 24.22.1 in `node:24.22.1-bookworm-slim`, Express 5.3.0, Fastify 5.12.8; probe `src/routes.ts`, raw output `out/routes.txt`. [^lab]
- [Controllers](https://docs.nestjs.com/controllers) — NestJS, living. Rank 1. Backs: declaration order, shadowing, pipes run after routing, `routeConflictPolicy` and its kinds, severities and `RouteConflictException`, `routeResolutionStrategy`, adapter differences, wildcards. [^docs-controllers]
- [fastify/fastify `lib/route.js` at v5.12.8](https://github.com/fastify/fastify/blob/v5.12.8/lib/route.js) — Fastify, 2026. Rank 1. Backs: Edge cases, the duplicate-route error is raised by Fastify's route registration. [^fastify-route]
- `nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/request-pipeline/request-lifecycle.md` — what runs after a route matched.
- `nestjs/versions-and-migration.md` — every v12 change.
- `nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md` — the full story across modules, context, interceptors and routing.
