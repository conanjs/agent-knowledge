---
schema: topic-index/v1
kind: subtopic
topic: nestjs/security-and-observability
last-updated: 2026-12-04
---

# NestJS security, reliability and observability

How a NestJS 12 service signs users in and checks permissions (`@nestjs/authentication`, `@nestjs/authorization`), which browser-facing protections it turns on (security headers, CORS, CSRF), how it limits request rates, how it survives slow or failing dependencies (`@nestjs/resilience`, Terminus health checks, durable workflows) and how it is traced (NestJS Observe, OpenTelemetry). Authentication, the protections, rate limiting, resilience, health checks and OpenTelemetry were run in the lab; authorization, workflows and NestJS Observe are covered from the docs. Not covered: locks, idempotency keys and the outbox (see `nestjs/concurrency/`), logging, error monitoring and the Observe dashboard.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [security-reliability-observability-deep-dive.md](security-reliability-observability-deep-dive.md) | deep-dive | Every layer from sign-in to tracing, with the lab runs; synthesized into the three docs below | verified |
| [authentication-and-authorization.md](authentication-and-authorization.md) | concept | The global guard, credential providers, sessions, JWT access tokens, stores, policies | verified |
| [web-security-defaults.md](web-security-defaults.md) | reference | Security header defaults, CORS, CSRF decisions, throttler answers, encryption and hashing | verified |
| [resilience-health-and-tracing.md](resilience-health-and-tracing.md) | reference | Resilience decorators and errors, Terminus 12 states and changes, workflows, what each tracing route records | verified |

## References
- [Authentication](https://docs.nestjs.com/security/authentication) — NestJS, living. Backs: subtopic scope.
- [Resilience](https://docs.nestjs.com/reliability/resilience) — NestJS, living. Backs: subtopic scope.

## Related
- `nestjs/request-pipeline/` — where guards and interceptors run.
- `nestjs/concurrency/` — locks, idempotency keys, the outbox.
