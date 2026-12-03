---
schema: topic-index/v1
kind: subtopic
topic: nestjs/application
last-updated: 2026-12-04
---

# NestJS application techniques

The first-party packages a NestJS 12 service uses around its handlers: configuration validated through Standard Schema and v12 structured logging; in-process events, CQRS and Redis-backed queues; the fetch-based HTTP client, file uploads and storage, mail and translated responses. Queues, storage and mail are covered from their docs pages only; the others were run in the lab of 2026-12-04. Not covered yet: task scheduling outside replicas (see `nestjs/concurrency/replicas-and-scheduled-jobs.md`), serialization (see `nestjs/request-pipeline/interceptors-and-serialization.md`) and validation (see `nestjs/request-pipeline/validation-and-errors.md`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [application-techniques-deep-dive.md](application-techniques-deep-dive.md) | deep-dive | Every package of the Application section side by side: when each fails, what is durable, with lab runs; two claims of our own analysis are marked ⚠️ | draft |
| [configuration-and-logging.md](configuration-and-logging.md) | concept | `@nestjs/config` 12 Standard Schema validation, precedence and namespaces; `ConsoleLogger` structured params, JSON, `flattenParams`, `redact` | verified |
| [events-cqrs-and-queues.md](events-cqrs-and-queues.md) | concept | Event emitter registration, order and errors; CQRS buses, aggregates, sagas and unhandled exceptions; BullMQ queues from the docs | verified |
| [http-client-files-mail-and-i18n.md](http-client-files-mail-and-i18n.md) | reference | Defaults and errors of `@nestjs/http-client`, multer uploads and `ParseFilePipe`, `@nestjs/storage`, `@nestjs/mail` and `@nestjs/i18n` | verified |

## References
- [Configuration](https://docs.nestjs.com/application/configuration) — NestJS, living. Backs: subtopic scope (the first page of the documentation's Application section).

## Related
- `nestjs/fundamentals/` — dynamic modules, the pattern every one of these packages uses.
- `nestjs/concurrency/` — outbox, idempotency and scheduled jobs.
