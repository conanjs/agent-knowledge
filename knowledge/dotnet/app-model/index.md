---
schema: topic-index/v1
kind: subtopic
topic: dotnet/app-model
last-updated: 2026-12-04
---

# .NET application model

The building blocks every modern .NET service is assembled from, each run in the lab on .NET 10 with the `Microsoft.AspNetCore.App` shared framework (the HTTP resilience handler and the JWT bearer handler from their pinned NuGet packages, and the .NET 11 JSON naming features and middleware placement in the .NET 11 container): the built-in dependency-injection container and its lifetimes and scopes; the generic host with its layered configuration, the options pattern, logging, hosted services and graceful shutdown; JSON with `System.Text.Json`; outgoing HTTP with `HttpClient` and `IHttpClientFactory`; and the ASP.NET Core request pipeline (Kestrel, middleware, routing, minimal APIs, error handling, controllers); authentication and authorization (cookie and JWT bearer schemes, policies, requirements and handlers, default and fallback policies, and their middleware order); caching with `IMemoryCache`, `HybridCache` and output caching; and observability: `Activity` tracing and W3C propagation, `Meter` metrics, and the `dotnet-trace`, `dotnet-stack`, `dotnet-gcdump` and `dotnet-dump` tools; and built-in OpenAPI document generation (`Microsoft.AspNetCore.OpenApi`), checked through ApiExplorer metadata because the package was not cached for the lab. Not covered: Blazor, Razor Pages and MVC views, SignalR, gRPC, ASP.NET Core Identity, OpenID Connect and external sign-in providers, Entity Framework Core, and third-party containers or resilience libraries beyond what the official docs say about them.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [dependency-injection.md](dependency-injection.md) | concept | `ServiceCollection` and `ServiceProvider`; transient, scoped and singleton; scopes, captive dependencies, `ValidateScopes` and `ValidateOnBuild`; disposal by the container; factories, multiple registrations, `TryAdd`, keyed services, open generics, constructor selection | verified |
| [host-configuration-options-and-logging.md](host-configuration-options-and-logging.md) | concept | `Host.CreateApplicationBuilder` defaults; configuration providers and precedence (`__` in environment variables); binding; `IOptions`, `IOptionsSnapshot`, `IOptionsMonitor`, `ValidateOnStart`; hosted services, `BackgroundService` and shutdown; `ILogger`, levels, message templates, scopes | verified |
| [system-text-json.md](system-text-json.md) | concept | `JsonSerializer` defaults versus `Web` and `Strict`; reusing options; naming, enums, required and nullable handling; converters; polymorphism; `JsonNode`, `JsonDocument`, `Utf8JsonReader`; source generation; differences from Newtonsoft.Json | verified |
| [httpclient-and-ihttpclientfactory.md](httpclient-and-ihttpclientfactory.md) | concept | Connection pooling, socket exhaustion and stale DNS; `PooledConnectionLifetime`; `IHttpClientFactory` handler recycling, named and typed clients, `DelegatingHandler` pipeline; timeouts versus cancellation; `ResponseHeadersRead`; the standard resilience handler measured against a failing local server (retries, timeouts, circuit breaker) | draft |
| [aspnet-core-pipeline.md](aspnet-core-pipeline.md) | concept | Kestrel, middleware order and short-circuiting, routing and endpoints, minimal API binding, results and filters, .NET 10 validation, exception handling and problem details, the per-request DI scope, `HttpContext` lifetime, controllers | verified |
| [authentication-and-authorization.md](authentication-and-authorization.md) | concept | Schemes and the default scheme, cookie versus JWT bearer (validation errors, claim mapping, .NET 10 cookie `401`/`403` for API endpoints), challenge versus forbid, policies with requirements and handlers (AND, OR, `Fail`), groups and `AllowAnonymous`, default and fallback policies, resource-based checks, `401`/`403` bodies and problem details, middleware order against routing and CORS (the .NET 10 `500` that .NET 11 fixes), auth metrics | verified |
| [tracing-metrics-and-diagnostic-tools.md](tracing-metrics-and-diagnostic-tools.md) | concept | `ActivitySource` and `Activity` (null without listeners, W3C IDs, `Activity.Current` flow, sampling and the .NET 10 `Recorded` change, `AddException`), `traceparent` and `baggage` propagation by `HttpClient`, `Meter` instruments, `MeterListener`, `IMeterFactory`, trace IDs in logs, and `dotnet-stack`, `dotnet-trace`, `dotnet-gcdump`, `dotnet-dump` and crash dumps on a deadlock, a hot loop and a leak | verified |
| [caching.md](caching.md) | concept | `IMemoryCache` (references, non-atomic `GetOrCreate` and stampedes, `SizeLimit`, sliding plus absolute expiration, lazy expiry, statistics), `IDistributedCache`, `HybridCache` (one factory call per key, L1/L2 and the `AddDistributedMemoryCache` exclusion, tags, key and payload limits, copies versus reuse), and output caching's default policy | verified |
| [openapi.md](openapi.md) | how-to | Add `Microsoft.AspNetCore.OpenApi` (`AddOpenApi`, `MapOpenApi`, `/openapi/v1.json`, OpenAPI 3.1 on .NET 10), make responses visible with `TypedResults` and `Results<…>`, name, group and exclude operations, transformers, build-time generation with `Microsoft.Extensions.ApiDescription.Server`, UIs in development only | draft |
| [openapi-deep-dive.md](openapi-deep-dive.md) | deep-dive | Endpoint metadata → ApiExplorer → document service; ApiExplorer output for nine handler shapes on .NET 10.0.12; groups, `ShouldInclude`, `QUERY`; transformer kinds and order; schema reuse, nullability and validation attributes; build-time generation and `GetDocument.Insider`; .NET 10 versus 11; what was not run; synthesized into `openapi.md` | draft |

## References
- [.NET fundamentals: Dependency injection, configuration, logging and the generic host](https://learn.microsoft.com/en-us/dotnet/core/extensions/generic-host) — Microsoft, living. Backs: subtopic scope.
- [ASP.NET Core fundamentals overview](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/) — Microsoft, living. Backs: subtopic scope.

## Related
- `dotnet/lab-setup.md` — how every probe in these docs was run.
- `dotnet/async/tasks-and-async-await.md` — the async code every host, handler and client uses.
- `dotnet/metaprogramming/source-generators.md` — `[LoggerMessage]` and the JSON source generator.
- `dotnet/errors-and-resources/disposal-and-finalization.md` — what the container's disposal builds on.
