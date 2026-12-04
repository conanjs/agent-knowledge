---
schema: knowledge-doc/v1
type: concept
topic: dotnet/app-model
status: verified
applies-to: [".NET 10 (runtime 10.0.12) with the Microsoft.AspNetCore.App shared framework", "macOS 26.1 arm64; HybridCache also on x64, Linux container on Windows 11", "HybridCache: Windows 11 x64 native (Smart App Control off)", "C# 14", "Microsoft.Extensions.Caching.Hybrid 10.11.1"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [dotnet, csharp, caching, imemorycache, memorycache, hybridcache, idistributedcache, output-caching, cache-stampede, sizelimit, sliding-expiration, cache-invalidation, tags]
ranked-sources: true
---

# Caching in .NET: memory, distributed, hybrid and output caches

## Summary
**TL;DR:** .NET has four caches for four jobs:
- **`IMemoryCache`** keeps object references in the process. It has no stampede protection: 8 concurrent `GetOrCreate` calls for one missing key ran the factory 8 times in the lab ✅[^lab] ✅[^memory]. It never trims itself when memory runs low; `SizeLimit` is an optional, unit-less capacity that you define and every entry must then fill in ✅[^memory].
- **`IDistributedCache`** stores `byte[]` values ✅[^distributed]; an out-of-process implementation (Redis, SQL (Structured Query Language) Server and others) lets several servers share them, while `AddDistributedMemoryCache` keeps them in one process ✅[^overview] ✅[^hybrid].
- **`HybridCache`** puts a memory cache (L1, the first level) in front of an optional distributed cache (L2, the second level). It runs the factory once per key for concurrent callers (once for 8 in the lab, on arm64 and on x64) ✅[^hybrid] ✅[^lab] ✅[^x64]. It returns a fresh copy of mutable types, invalidates by tag, and skips keys over 1,024 characters ✅[^hybrid] ✅[^lab] ✅[^x64].
- **Output caching** stores whole HTTP (Hypertext Transfer Protocol) responses under server-side policies. By default it caches only `GET`/`HEAD` requests with 200 responses, and skips responses to authenticated requests and responses that set cookies ✅[^output]. The lab confirmed the `GET`, `POST`, `Authorization`-header and cookie cases; it did not try `HEAD` or a non-200 response ✅[^lab].

**Use this when:** you choose a cache for a service, see a database spike when a hot key expires, get `InvalidOperationException` about `Size`, see stale or shared-mutated cached objects, or want to know why an endpoint is not being cached.
**Not this doc:** registering services and their lifetimes → `dotnet/app-model/dependency-injection.md`; middleware order → `dotnet/app-model/aspnet-core-pipeline.md`; JSON (JavaScript Object Notation) serialization that `HybridCache` uses by default → `dotnet/app-model/system-text-json.md`; `Lazy<T>` and thread-safe initialization → `dotnet/best-practices/threads-and-synchronization.md`; what a cache-key from user input can do → `dotnet/best-practices/secure-coding.md`.

## Problem
- A popular key expires and the database receives dozens of identical queries at once, although the code uses `GetOrCreateAsync`.
- A cache with `SizeLimit` starts throwing as soon as another library adds an entry.
- An entry with a sliding expiration never refreshes, because it is read more often than its window.
- A caller adds an item to a cached `List<T>`, and every other request now sees it.
- `HybridCache` is registered with `AddDistributedMemoryCache` as "L2", but nothing is ever written there.
- An endpoint marked `.CacheOutput()` runs on every request from logged-in users.

## Mental model
**Analogy:** a cache is a stack of photocopies kept near the people who need them.
- **`IMemoryCache`** is the copy on your own desk: instant, but private to you. If you scribble on it, everyone who shares your desk sees the scribble.
- **`IDistributedCache`** is the shared filing room: every office can use it, but a copy must be fetched and unpacked each time.
- **`HybridCache`** is the desk copy backed by the filing room, with a receptionist. When eight people ask for the same missing document, the receptionist sends one runner and tells the other seven to wait.
- **Output caching** keeps finished letters at the front desk and hands them out without bothering the writer.

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```csharp
// 8 callers, same missing key, a 200 ms factory:
cache.GetOrCreate("k", e => Load());                // IMemoryCache: Load ran 8 times
await hybrid.GetOrCreateAsync("h", ct => LoadAsync(ct)); // HybridCache: LoadAsync ran 1 time, all 8 got 7
```

## How it works
Four kinds of actor take part:
- **The caller**: it asks for a key and supplies a factory for a miss.
- **The cache**: memory, distributed, hybrid or output. Its job: store, expire and evict entries.
- **The factory**: the expensive work, for example a database query.
- **The backing store**: process memory, Redis, SQL Server and so on, or the HTTP pipeline for output caching.

1. **`IMemoryCache` stores references.** Changing an object read from the cache changes it for every reader ✅[^memory]. In the lab, a `List<int>` with one item had `Count` 2 for the next reader after one caller called `Add` ✅[^lab].
2. **`GetOrCreate` is not atomic.** When several requests miss the same key together, each runs the factory, and the last value written stays ✅[^memory]. In the lab, the factory ran 8 times for 8 concurrent callers, with both `GetOrCreate` and `GetOrCreateAsync` ✅[^lab]. Storing a `Lazy<Task<int>>` through `GetOrCreate` does not make the factory run once either: `GetOrCreate` returns the `Lazy` that its own caller's factory created, so every caller that misses before the first entry is stored runs its own ✅[^cache-ext-src]. How many do is a race and varies by run: 8 in the first lab run ✅[^lab], and between 1 and 8 over ten repeats of the same race ✅[^rerun]. The documented fix is `HybridCache` ✅[^memory].
3. **Size limits.**
   - **No automatic limit.** The runtime does not limit or trim the cache under memory pressure ✅[^memory].
   - **`SizeLimit` has no unit, and every entry must then set `Size`** ✅[^memory]. In the lab, an entry without a size threw `InvalidOperationException: Cache entry must specify a value for Size when SizeLimit is set.` ✅[^lab]
   - **Entries over the limit are refused.** An entry isn't cached if it would push the total over `SizeLimit` ✅[^memory]. With `SizeLimit = 2`, the third size-1 entry was not added, while the first two stayed ✅[^lab].
   - **Use a private cache.** The docs warn against setting `SizeLimit` on the shared cache from DI (dependency injection), because other users of that cache must then set sizes too ✅[^memory].
4. **Expiration.** An entry with only a sliding expiration that is read more often than its window never expires, so add an absolute expiration as an upper bound ✅[^memory]. In the lab, after 1.2 s of reads every 100 ms, a 400 ms sliding entry was still present. An entry with the same sliding window plus a 600 ms absolute expiration was gone ✅[^lab].
5. **Expiration is lazy.** No timer scans for expired items. Activity on the cache (`Get`, `TryGetValue`, `Set`, `Remove`) can start a scan ✅[^memory]. In the lab:
   - **No access.** 400 ms after a 100 ms expiry, `Count` was still 1 and no eviction callback had run.
   - **After a read.** `TryGetValue` returned `false`, `Count` became 0, and the callback reported `Expired` on a thread-pool thread ✅[^lab].
   - **Defaults.** `AddMemoryCache` registered a singleton with `SizeLimit` `null` and `ExpirationScanFrequency` 1 minute ✅[^lab].
6. **Statistics.** With `TrackStatistics = true`, `GetCurrentStatistics()` returned hits 1, misses 1 and entries 1. Without it, the method returned `null` ✅[^lab].
7. **`IDistributedCache`** reads and writes `byte[]` values, so other types must be serialized first ✅[^distributed]. A memory cache suits one server, or several servers with session affinity ("sticky sessions"). A distributed cache with an out-of-process store is shared by the servers that use it ✅[^overview].
8. **`HybridCache`.**
   - **Stampede protection.** For a given key only one concurrent caller runs the factory, and the others wait for its result. This does not extend across `HybridCache` instances ✅[^hybrid]. The x64 re-run gave the Worked example's counts: 8 factory runs for `GetOrCreate` and for `GetOrCreateAsync`, 1 for `HybridCache`, with all 8 callers receiving 7 ✅[^x64].
   - **Second level (L2).** L1 is `MemoryCache`. The configured `IDistributedCache` is L2, except the in-process one from `AddDistributedMemoryCache`, which would only duplicate L1 ✅[^hybrid]. The lab's `AddDistributedMemoryCache` store stayed empty after `HybridCache` cached a value ✅[^lab]; on x64 its entry count was 0 and `Get` of the key returned `null` ✅[^x64].
   - **Tags.** `RemoveByTagAsync` is a logical invalidation: older entries with that tag become misses but remain stored until they expire ✅[^hybrid]. In the lab, the factory ran again after `RemoveByTagAsync("product")` ✅[^lab]: once for two reads before it, twice in total after it, on x64 ✅[^x64].
   - **Limits.** `MaximumPayloadBytes` defaults to 1 MB and `MaximumKeyLength` to 1,024 characters. Over-limit values are logged and not stored ✅[^hybrid]. The lab printed `1048576` and `1024`, and a 2,000-character key ran its factory on both reads ✅[^lab]. The x64 run printed the same limits; a 2,000-character key again ran its factory twice, while a key of exactly 1,024 characters ran it once ✅[^x64].
   - **Copies by default.** `HybridCache` deserializes a new instance per call, as `IDistributedCache` code always did, unless the type is `sealed` and marked `[ImmutableObject(true)]` ✅[^hybrid]. In the lab:
     - A mutable class came back as a different instance on each read, and a change to one copy (`N = 500`) did not reach the next read (`N = 1`).
     - A sealed `[ImmutableObject(true)]` class came back as the same instance ✅[^lab].
     - The x64 run gave both results again ✅[^x64].
   - **Windows native.** The same `hybrid.cs`, run natively on the Windows 11 host with Smart App Control off, printed every line of the x64 container run unchanged: 8, 8 and 1 factory runs, an empty distributed store, 1 then 2 runs around `RemoveByTagAsync`, the same limits and key results, and the same copy behaviour ✅[^winnative].
9. **Output caching.**
   - **Default policy.** Only 200 responses to `GET` or `HEAD` are cached. Responses that set cookies and responses to authenticated requests are not ✅[^output].
   - **Key and expiry.** The key includes the scheme, host, port, path and query string, and the default expiry is one minute ✅[^output].
   - **Stampedes.** Resource locking is on by default to prevent stampedes ✅[^output].
   - **Versus response caching.** Output caching is configured on the server, while response caching follows HTTP headers, including a browser's `Cache-Control: max-age=0` ✅[^overview].
   - **In the lab**, a counter endpoint returned:

     | Request | Counter values |
     |---|---|
     | `GET /n` twice | `1`, `1` |
     | `?x=1`, `?x=2`, `?x=1` again | `2`, `3`, `2` |
     | With an `Authorization` header | `4` |
     | `POST` twice | `5`, `6` |
     | Endpoint that set a cookie, twice | `7`, `8` |

     ✅[^lab]

## Worked example
A product page loads a 200 ms query, and eight requests miss the key at the same moment. Here is what each approach did in the lab ✅[^lab]:

| Approach | Factory runs | Why |
|---|---|---|
| `IMemoryCache.GetOrCreate` | 8 | Check-then-create is not atomic ✅[^memory] |
| `IMemoryCache.GetOrCreateAsync` | 8 | Same; the `await` does not add a lock |
| `GetOrCreate` storing `Lazy<Task<T>>` | 8 in this run; 1–8 over ten repeats, varying by run ✅[^rerun] | Every caller that missed before an entry was stored got back, and ran, its own `Lazy` |
| `HybridCache.GetOrCreateAsync` | 1, also on x64 ✅[^x64] | Concurrent callers for a key wait for one factory call ✅[^hybrid] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Shared `IMemoryCache` with `SizeLimit` | Another library's `Set` without `Size` throws ✅[^memory] ✅[^lab] | Use a dedicated `MemoryCache` instance for sized entries ✅[^memory] |
| Count used as a health metric | Expired entries are still counted until the next access ✅[^lab] | Expiration is not timer-driven ✅[^memory] |
| `HybridCache` on several servers | `RemoveAsync` and tags clear L1 on this server and L2, but not other servers' L1 ✅[^hybrid] | Keep L1 expiration short when data changes often |
| Mutable object in `IMemoryCache` | Callers change each other's data ✅[^memory] | Cache immutable objects, or copy before changing ✅[^memory] |
| `.CacheOutput()` on an endpoint used with a token | Not cached under the default policy ✅[^output] ✅[^lab] | Authenticated requests are excluded by the default policy ✅[^output] |

## Trade-offs
| Cache | Gains | Costs |
|---|---|---|
| `IMemoryCache` | Fastest; no serialization; any object | Per server; no stampede protection; you set size and expiry |
| `IDistributedCache` | Shared by servers; survives app restarts if the store does | Network hop; `byte[]` and serialization on every read ✅[^distributed] |
| `HybridCache` | Stampede protection, L1 + L2, tags ✅[^hybrid] | A package; copies of mutable types per read; L1 can be stale on other servers ✅[^hybrid] |
| Output caching | Skips the whole endpoint; locking and 304 revalidation built in ✅[^output] | Whole responses only; default policy excludes authenticated traffic ✅[^output] |

## Takeaways
- Do not rely on `IMemoryCache.GetOrCreate` to run an expensive factory once. Use `HybridCache` when a stampede would hurt. [rule-candidate]
- When data needs a maximum age, pair the sliding expiration with an absolute one, so that an entry read more often than its window still expires. [rule-candidate]
- Put `SizeLimit` only on a cache instance you own, and give every entry a `Size`.
- Cache immutable data. With `HybridCache`, mark such types `sealed` and `[ImmutableObject(true)]` to get instance reuse.
- Check the output cache's default policy before expecting `.CacheOutput()` to cache authenticated or non-GET traffic.

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK (software development kit) 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64). Every behaviour marked with this note ran there on 2026-12-01: the file-based app `cache.cs` (web SDK, with `Microsoft.Extensions.Caching.Hybrid` 10.11.1 restored into the lab's `NUGET_PACKAGES` folder, Step 11) and its Kestrel endpoint on a loopback port. Outputs are quoted in each section. [^lab]
- `dotnet/lab-setup.md` — re-run on 2026-12-02 of the `Lazy<Task<int>>` race: 8 `Task.Run` callers call `GetOrCreate` on one new `MemoryCache` key, each factory returns a `Lazy` whose task waits 200 ms, repeated 10 times per runtime. On .NET SDK 10.0.404 (runtime 10.0.15, macOS 26.1 arm64) the `Lazy` ran 8, 1, 1, 1, 2, 1, 2, 1, 1 and 4 times; in `mcr.microsoft.com/dotnet/sdk:11.0` (runtime 11.0.0, linux/arm64, `--network none`) 1, 1, 1, 1, 1, 1, 2, 1, 2 and 1 times. A plain `GetOrCreate` factory ran 8 times in every round on both. [^rerun]
- `dotnet/lab-setup.md` (Step 13's container method), x64 re-run on 2026-12-02 of the `HybridCache` part of the lab — a new file-based app `hybrid.cs` (web SDK, `Microsoft.Extensions.Caching.Hybrid` 10.11.1, `AddMemoryCache`, `AddDistributedMemoryCache` and `AddHybridCache` in one service collection), built with `-c Release` in `mcr.microsoft.com/dotnet/sdk:10.0.401` (SDK 10.0.401, runtime 10.0.12, Ubuntu 24.04.5, linux/amd64): x64, Linux container on Windows 11 Pro 10.0.26300 (Docker Desktop 29.9.2) on an Intel Core i7-10750H, where the macOS lab ran arm64. Output: `IMemoryCache.GetOrCreate: factory ran 8 times`, `GetOrCreateAsync: factory ran 8 times`, `HybridCache.GetOrCreateAsync: factory ran 1 times, results 7,7,7,7,7,7,7,7`; `IDistributedCache.Get("h") is null: True; distributed store entry count: 0`; tag factory runs 1 before and 2 after `RemoveByTagAsync("product")`; `MaximumPayloadBytes=1048576 MaximumKeyLength=1024`; 2,000-character key: 2 factory runs, 1,024-character key: 1; mutable class: `same instance=False, second read N=1`; sealed `[ImmutableObject(true)]` class: `same instance=True`. The output-caching endpoint and the other `IMemoryCache` checks were not re-run. [^x64]
- `dotnet/lab-setup.md` Windows section (Steps 20–22), native rerun on 2026-12-02 to 2026-12-03 (around midnight, UTC+7): the same `hybrid.cs`, run with `dotnet run -c Release hybrid.cs` on the Windows 11 Pro 10.0.26300 x64 host (Intel Core i7-10750H) after Smart App Control was turned off, labelled "Windows 11 x64 native (Smart App Control off)"; SDK 10.0.401, runtime 10.0.12, `Microsoft.Extensions.Caching.Hybrid` 10.11.1 from nuget.org. Its output matched the x64 entry above line for line, apart from the OS name. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-native/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-native/README.md). [^winnative]
- [Cache in-memory in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/memory) — Microsoft, updated 2026-10-28. Rank 1. Backs: no memory-pressure limit; `SizeLimit` rules; sliding plus absolute expiration; no expiration timer; `GetOrCreate` not atomic and the `HybridCache` fix; references, not copies. [^memory]
- [MemoryCacheExtensions.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/Microsoft.Extensions.Caching.Abstractions/src/MemoryCacheExtensions.cs) — .NET runtime team, 2025. Rank 1. Backs: How it works 2 (`GetOrCreate` calls its own factory on a miss, stores the result and returns that same result, not the stored entry). [^cache-ext-src]
- [HybridCache library in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/hybrid) — Microsoft, updated 2026-10-06. Rank 1. Backs: stampede protection per instance; L1 and L2 and the `AddDistributedMemoryCache` exclusion; tags as logical invalidation; payload and key limits; instance reuse for sealed immutable types; other servers' L1. [^hybrid]
- [Output caching middleware in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/output) — Microsoft, living. Rank 1. Backs: default policy, cache key, one-minute default, resource locking, revalidation. [^output]
- [Distributed caching in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/distributed) — Microsoft, living. Rank 1. Backs: `byte[]` values and serialization. [^distributed]
- [Overview of caching in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/overview) — Microsoft, living. Rank 1. Backs: memory versus distributed by deployment; output caching versus response caching. [^overview]

## Related
- `dotnet/app-model/dependency-injection.md` — the singleton the cache is registered as.
- `dotnet/app-model/aspnet-core-pipeline.md` — where `UseOutputCache` sits.
- `dotnet/app-model/tracing-metrics-and-diagnostic-tools.md` — exposing hit and miss counts as metrics.
- `dotnet/best-practices/threads-and-synchronization.md` — per-key locking when you must build your own.
