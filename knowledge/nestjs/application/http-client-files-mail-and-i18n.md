---
schema: knowledge-doc/v1
type: reference
topic: nestjs/application
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/platform-express with multer 2.5.0)", "@nestjs/http-client 0.0.3", "@nestjs/i18n 0.0.3", "@nestjs/storage 0.0.5 and @nestjs/mail 0.0.2: docs only, not run", "Node.js 24.22.1", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/application/application-techniques-deep-dive.md]
tags: [nestjs, http-client, retries, timeouts, file-upload, multer, ParseFilePipe, storage, mail, i18n, plurals, accept-language]
ranked-sources: true
---

# NestJS HTTP client, file uploads and storage, mail and i18n: options and defaults

## Summary
**TL;DR:** The defaults and failure behaviour of five NestJS 12 application packages, each in one table: `@nestjs/http-client` (fetch-based, retries idempotent methods 3 times by default, typed errors, `toHttpException()` to `502`/`504`), file upload with multer and `ParseFilePipe` (in memory by default, no size limit unless you set one), `@nestjs/storage` (named disks with signed URLs), `@nestjs/mail` (escaped templates, file transport in development) and `@nestjs/i18n` (per-request locale, `Accept-Language` with `q` values, `Intl.PluralRules` plurals) ✅[^docs-http][^docs-upload][^docs-storage][^docs-mail][^docs-i18n][^lab].
**Use this when:** you need the exact default or error of one of these packages, or check what the lab observed for it.
**Not this doc:** configuration and logging → `nestjs/application/configuration-and-logging.md`; events and queues → `nestjs/application/events-cqrs-and-queues.md`.

## Scope
`@nestjs/http-client` 0.0.3 and `@nestjs/i18n` 0.0.3 were run in the lab; file upload ran with `@nestjs/platform-express` 12.6.3 and multer 2.5.0 ✅[^lab]. `@nestjs/storage` and `@nestjs/mail` are described from their docs pages only. All four `@nestjs/*` packages named here are at 0.0.x versions, so their APIs may still change ✅[^lab].

## Catalog
### `@nestjs/http-client`
| Topic | Behaviour |
|---|---|
| Base | Built on Node.js `fetch`, no dependencies besides `@nestjs/common` and `@nestjs/core`; replaces the Axios-based `@nestjs/axios`, which remains available ✅[^docs-http] |
| Registration | `register()` per module (named clients with `@InjectHttpClient(name)`), `forRoot()` for global defaults, `registerAsync()` ✅[^docs-http] |
| `baseUrl` | A relative path is appended with exactly one `/`, so a `/v1` prefix is kept ✅[^docs-http]; lab: `/cats/:id` with `params: { id: 'a b' }` → `/v1/cats/a%20b` ✅[^lab] |
| `query` | Arrays repeat the key, `null` and `undefined` are skipped ✅[^docs-http]; lab: `tag=x&tag=y`, `skip: null` dropped ✅[^lab] |
| Retries (default on) | Up to 3 attempts for `GET`, `HEAD`, `OPTIONS`, `PUT`, `DELETE` after connection errors, per-attempt timeouts and `408`, `429`, `500`, `502`, `503`, `504`; exponential backoff with full jitter, `Retry-After` honoured ✅[^docs-http]; lab: a `GET` answering `503` twice succeeded on hit 3, a `POST` answering `503` hit the upstream once ✅[^lab] |
| `timeout` | Per attempt, not per call; a call can take up to attempts × timeout plus waits; use `signal: AbortSignal.timeout()` for a deadline ✅[^docs-http]; lab: `timeout: '200ms'` against a 500 ms upstream → `HttpTimeoutError` (`timeoutMs=200`) after 3 hits ✅[^lab] |
| Errors | `HttpResponseError` (non-2xx; `status`, `body`), `HttpTimeoutError`, `HttpNetworkError`, `HttpParseError`, all `HttpClientError` ✅[^docs-http]; `throwOnHttpError: false` returns non-2xx as values ✅[^docs-http][^lab] |
| In a controller | An escaped client error becomes `500`; `toHttpException()` maps `HttpResponseError` to `502` and timeouts to `504`, hides the upstream body unless `forward` lists the status, and logs ✅[^docs-http]; lab: `502 {"message":"Bad Gateway"}`, `504 {"message":"Gateway Timeout"}`, and `500` without it ✅[^lab] |

### File upload (multer) and `ParseFilePipe`
| Topic | Behaviour |
|---|---|
| Engine | `FileInterceptor()` from `@nestjs/platform-express` uses multer; on Fastify the same interceptors come from `@nestjs/platform-fastify`, backed by `@fastify/multipart` ✅[^docs-upload] |
| Storage default | multer's `memoryStorage()`: the whole file is in `file.buffer` before the handler runs ✅[^docs-upload][^lab] |
| Size limit | None by default; set `limits.fileSize`; over the limit → `413 File too large`, handler not called ✅[^docs-upload][^lab] |
| `ParseFilePipe` | `MaxFileSizeValidator` (size in bytes) and `FileTypeValidator` (checks the content's magic number by default); a file is required unless `fileIsRequired: false` ✅[^docs-upload]; lab: a text file sent as `image/png` → `400 … file type could not be detected from its content`; 2,069 bytes → `400 … expected size is less than 1000`; no file → `400 File is required` ✅[^lab] |

### `@nestjs/storage` (docs only)
| Topic | Behaviour |
|---|---|
| Model | Named disks (local folder, S3, S3-compatible such as R2) behind one API: `put()`, `get()`, `list()`, `delete()`, public and signed URLs ✅[^docs-storage] |
| Upload path | It does not parse uploads; `uploadToDisk()` is a multer storage engine that streams to a disk with type and size checks ✅[^docs-storage] |
| Local signed URLs | A `LocalDisk` with `signedUrls` signs its own URLs with HMAC-SHA256 ✅[^docs-storage] |
| Startup checks | `StorageModule` is global; configuration mistakes, such as injecting an unknown disk name, stop the app at startup ✅[^docs-storage] |

### `@nestjs/mail` (docs only)
| Topic | Behaviour |
|---|---|
| Model | Mail classes render a subject and body from typed data; `MailModule` is global and provides `Mailer` and `MailEvents` ✅[^docs-mail] |
| Escaping | Double-brace placeholders and the `html` helper escape values, so a name like `<limited edition>` becomes `&lt;limited edition&gt;` ✅[^docs-mail] |
| Transports | `FileMailTransport` (development), `SmtpTransport`, `ResendTransport`, and also `PostmarkTransport`, `SendGridTransport` and `SesTransport` over their HTTP APIs (added on 2026-12-04: the earlier list named only the first three); a missing transport or invalid `from` stops startup; tests replace `MailTransport` ✅[^docs-mail] |
| With an outbox | Delivery is at least once, so an `idempotencyKey` identifies a mail across redeliveries; only `ResendTransport` passes it to the provider as an idempotency key, so with Postmark, SendGrid or SES a redelivery can reach the recipient twice ✅[^docs-mail] |

### `@nestjs/i18n`
| Topic | Behaviour |
|---|---|
| Locale | Resolved once per request and kept in `AsyncLocalStorage`, so singletons translate without the request ✅[^docs-i18n] |
| Resolvers | Run in order; the first candidate that matches a supported locale wins ✅[^docs-i18n]; lab: `?lang=pl` beat `x-lang: de`, and `x-lang: de` beat `Accept-Language: pl` ✅[^lab] |
| `Accept-Language` | Ordered by `q`, unsupported skipped ✅[^docs-i18n]; lab: `fr-CH, fr;q=0.9, de;q=0.8` → `de`; `fr-CH, fr;q=0.9` → default `en` ✅[^lab] |
| `fallbacks` | `{ 'de-AT': 'de' }` keeps `de-AT` as the locale and takes messages from `de` ✅[^docs-i18n][^lab] |
| Headers | Sets `Content-Language` and adds the headers its resolvers read to `Vary` ✅[^docs-i18n]; lab: `vary: x-lang, Accept-Language` ✅[^lab] |
| Plurals | A numeric `count` picks the form with `Intl.PluralRules`; a missing category falls back to `other` ✅[^docs-i18n]; lab, Polish: 1 `produkt`, 2 and 22 `produkty`, 5 and 25 `produktów`, 1.5 `produktu` ✅[^lab] |

## Lookup notes
- `POST` and `PATCH` are not retried, because a repeat could, for example, charge twice; to retry one, send an idempotency key and set `retry: { methods: ['POST'] }` on that request. `methods` replaces the default list, so setting it on the client would stop `GET` retries ✅[^docs-http].
- A JSON catalog is not copied to `dist` by `tsc`; Nest CLI projects add it to `assets` ✅[^docs-i18n]. The lab pointed `JsonI18nLoader` at a folder outside `dist` instead ✅[^lab].
- `@nestjs/i18n` 0.0.3 declares `class-validator` `^0.14.0` as an optional peer dependency, so a project on class-validator 0.15 is outside its declared range ✅[^lab].

## Takeaways
- Map upstream failures with `toHttpException()` (or your own filter) so callers get `502` or `504`, not `500`. [rule-candidate]
- Retry `POST` only with an idempotency key, per request.
- Set `limits.fileSize` on every upload that uses memory storage, and validate type by content with `ParseFilePipe`. [rule-candidate]
- List the resolvers of `@nestjs/i18n` in the precedence you want; the first supported match wins.

## Verification status
- Verified: 44 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/application-techniques-2026-12-04/`](../../../research/nestjs/application-techniques-2026-12-04/README.md) — the lab of 2026-12-04 on Node.js 24.22.1 in `node:24.22.1-bookworm-slim`: probes `src/http-client.ts`, `src/upload.ts`, `src/i18n.ts`, raw outputs `out/http-client.txt`, `out/upload.txt`, `out/i18n.txt`; package versions and peer dependencies in `out/npm-view.txt` and `package-lock.json`. [^lab]
- [HTTP client](https://docs.nestjs.com/application/http-client) — NestJS, living. Rank 1. Backs: the `@nestjs/http-client` table and the retry note. [^docs-http]
- [File upload and streaming](https://docs.nestjs.com/http/file-upload) — NestJS, living. Rank 1. Backs: the file upload table. [^docs-upload]
- [File storage](https://docs.nestjs.com/application/file-storage) — NestJS, living. Rank 1. Backs: the `@nestjs/storage` table. [^docs-storage]
- [Mail](https://docs.nestjs.com/application/mail) — NestJS, living. Rank 1. Backs: the `@nestjs/mail` table. [^docs-mail]
- [Internationalization](https://docs.nestjs.com/application/i18n) — NestJS, living. Rank 1. Backs: the `@nestjs/i18n` table and the assets note. [^docs-i18n]
- `nestjs/application/application-techniques-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/application/application-techniques-deep-dive.md` — all application techniques together.
- `nestjs/request-pipeline/validation-and-errors.md` — pipes and the `500` body that unmapped client errors produce.
- `nestjs/concurrency/request-context-and-async-local-storage.md` — the `AsyncLocalStorage` mechanism i18n relies on.
