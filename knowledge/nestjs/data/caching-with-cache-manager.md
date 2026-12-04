---
schema: knowledge-doc/v1
type: concept
topic: nestjs/data
status: verified
applies-to: ["NestJS 12.6.3", "@nestjs/cache-manager 12.0.5", "cache-manager 7.2.9, keyv 6.1.0, @keyv/postgres 6.1.0", "Node.js 24.22.1, TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/data/data-and-caching-deep-dive.md]
tags: [nestjs, caching, cache-manager, keyv, cacheinterceptor, ttl]
ranked-sources: true
---

# Caching in NestJS with @nestjs/cache-manager

## Summary
**TL;DR:** `CacheModule` wraps `cache-manager`, which stores entries in Keyv stores (in memory by default); you read and write it through the `CACHE_MANAGER` token, or let `CacheInterceptor` cache `GET` responses keyed by URL ✅[^docs-caching]. TTLs (time to live) are milliseconds and absent means forever ✅[^docs-caching]. In the lab, the default store returned the same object that was stored and was private to its application, while a `@keyv/postgres` store returned a JSON copy shared by two applications ✅[^lab].
**Use this when:** you cache responses or computed values in a NestJS service, choose a cache store, or debug a stale, missing or mutated cache entry.
**Not this doc:** HTTP caching headers set for browsers and CDNs (content delivery networks); the data libraries themselves → `nestjs/data/orm-integrations-side-by-side.md`.

## Problem
Caching looks like one line, but each default has a consequence: only `GET` routes are cached, the key is the URL, so per-user responses can be served to the wrong user, the in-memory store shares object references with your code, and every replica has its own memory ✅[^docs-caching][^lab].

## Mental model
**Analogy:** a cloakroom. The interceptor is the attendant who, for a `GET` ticket (the URL), hands back the coat already on the hook instead of fetching a new one; the TTL is how long a coat may hang. The default store hangs your actual coat, so if you change it after handing it in, the hooked coat changes too; a Keyv store such as Redis or PostgreSQL keeps a photocopy (JSON).

**Artifact:**
```ts
@Module({
  imports: [CacheModule.register({ ttl: 300 })],                  // milliseconds
  providers: [{ provide: APP_INTERCEPTOR, useClass: CacheInterceptor }],
})
class AppModule {}

@Controller('items') class ItemsController {
  @Get() list() { … }                                             // cached per URL
  @Post('keyed') @CacheKey('keyed') keyed() { … }                 // cached: explicit key
  @Get('long') @CacheTTL(2000) long() { … }                       // own TTL
}
```

## How it works
1. **Module.** `CacheModule.register(options)` or `registerAsync({ useFactory | useClass | useExisting, extraProviders })`; `isGlobal: true` makes it available without importing it elsewhere ✅[^docs-caching].
2. **Direct use.** Inject `@Inject(CACHE_MANAGER) cache: Cache` and call `get`, `set(key, value, ttl?)`, `del`, `clear`; a miss returns `undefined` (v6 returned `null`) ✅[^docs-caching][^lab].
3. **TTL.** Module `ttl` in milliseconds; unset or `0` never expires; a `set()` TTL overrides it per key ✅[^docs-caching][^lab].
4. **Interceptor.** `CacheInterceptor` (per controller, or globally with `APP_INTERCEPTOR`) caches only `GET` handlers unless a handler has `@CacheKey()`, keys HTTP entries by request URL, and cannot cache a handler that injects `@Res()` ✅[^docs-caching][^lab]. `@CacheTTL()` on a controller sets the TTL for its routes; on a method it wins ✅[^docs-caching].
5. **Custom key.** Subclass `CacheInterceptor` and override `trackBy(context)` to key by something else, such as the `Authorization` header ✅[^docs-caching].
6. **WebSockets and microservices.** The interceptor works there too, but only with `@CacheKey()`; without a key nothing is cached and `@CacheTTL()` has no effect ✅[^docs-caching].
7. **Stores.** `stores: [primary, …fallbacks]` takes Keyv instances, for example `KeyvCacheableMemory` from `cacheable` and `createKeyv()` from `@keyv/redis`; attach an `'error'` listener to a Redis store, because Keyv throws on an unhandled `'error'` event ✅[^docs-caching].

## Worked example
Module TTL 300 ms, global interceptor, a counter `n` incremented by each handler run ✅[^lab]:

| Request | Body | Why |
|---|---|---|
| `GET /items` | `{"n":1}` | miss |
| `GET /items` | `{"n":1}` | hit |
| `GET /items?page=2` | `{"n":2}` | other URL, other key |
| `GET /items` after 400 ms | `{"n":3}` | expired |
| `POST /items`, twice | `{"n":4}`, `{"n":5}` | `POST` not cached |
| `POST /items/keyed`, twice | `{"n":6}`, `{"n":6}` | `@CacheKey()` |
| `GET /items/long`, again after 400 ms | `{"n":7}`, `{"n":7}` | `@CacheTTL(2000)` |
| `GET /items/raw` (`@Res()`), twice | `{"n":8}`, `{"n":9}` | not cacheable |

Then, through `CACHE_MANAGER` ✅[^lab]:

| Check | Default in-memory store | `@keyv/postgres` store |
|---|---|---|
| `get()` returns the object passed to `set()` | yes (same reference); a later `push` shows in the cached value | no, a copy |
| `Date` and a class instance come back as | `Date`, the class | ISO string, plain object |
| Second application reads the first one's key | no (`undefined`) | yes |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Per-user `GET` route behind a global interceptor | Users can get each other's cached body (inferred from the URL key; not run in the lab); the docs show `trackBy()` keyed by `Authorization` to identify such profile routes ✅[^docs-caching] | The key is the URL and ignores headers unless `trackBy()` adds them ✅[^docs-caching] |
| Caching in GraphQL | Does not work properly ✅[^docs-caching] | Interceptors run per field resolver |
| Several replicas with the default store | Each keeps its own entries ✅[^lab] (lab: two Nest applications in one Node.js process; separate replicas were not run) | The store is process memory |
| `@CacheKey()` on a `POST` that changes data | The second call is answered from the cache and the handler does not run ✅[^lab]; never cache business operations ✅[^docs-caching] | The explicit key bypasses the `GET` check |
| Redis store loses its connection without an `'error'` listener | Can crash the application ✅[^docs-caching] | Keyv throws on an unhandled `'error'` event |

## Trade-offs
| Store | Gains | Costs |
|---|---|---|
| Default in memory | No dependency; values keep their type ✅[^lab] | Per process; shared references ✅[^docs-caching][^lab] |
| Shared Keyv store (Redis, PostgreSQL) | One cache for all replicas ✅[^lab] (lab: `@keyv/postgres`, two applications in one process; Redis not run) | JSON round trip loses types ✅[^docs-caching][^lab]; a network call per read |
| Memory first, shared store as fallback (`stores: [memory, redis]`) | Fast local reads with a shared backing store ✅[^docs-caching] | Two stores to run and configure |

## Takeaways
- Treat cached values as read-only, or copy before changing them. [rule-candidate]
- Use a shared store when the service runs more than one replica.
- Override `trackBy()` for any cached route whose answer depends on the caller. [rule-candidate]
- Never put `@CacheKey()` on a handler that changes data.

## Verification status
- Verified: 26 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/data-caching-2026-12-04/`](../../../research/nestjs/data-caching-2026-12-04/README.md) — the lab of 2026-12-04: `@nestjs/cache-manager` 12.0.5, cache-manager 7.2.9, keyv 6.1.0, `@keyv/postgres` 6.1.0 on PostgreSQL 18.7, NestJS 12.6.3, `node:24.22.1-bookworm-slim`; raw output `out/probe-cache.txt`, source `src/probe-cache.ts`. [^lab]
- [Caching](https://docs.nestjs.com/data/caching) — NestJS, living. Rank 1. Backs: module options, `CACHE_MANAGER` methods, TTL units and defaults, interceptor rules, `trackBy()`, WebSocket and microservice use, stores, the `'error'` listener, GraphQL warning. [^docs-caching]
- `nestjs/data/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/data/data-and-caching-deep-dive.md` — data integrations and caching together.
- `nestjs/request-pipeline/request-lifecycle.md` — where interceptors run.
