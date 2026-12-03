# NestJS application techniques lab (2026-12-04)

Sources and raw outputs behind the `[^lab]` claims in `knowledge/nestjs/application/configuration-and-logging.md`, `knowledge/nestjs/application/events-cqrs-and-queues.md`, `knowledge/nestjs/application/http-client-files-mail-and-i18n.md` and the deep dive `knowledge/nestjs/application/application-techniques-deep-dive.md` (tracker item T-70). Functional checks only: nothing here measures time.

## Versions

| Item | Version |
|---|---|
| Runtime | `node:24.22.1-bookworm-slim` (sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c), Node.js v24.22.1, npm 11.19.1, Docker Engine 29.9.2 (linux/amd64) on a Windows 11 x64 host |
| NestJS | `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` 12.6.3 (multer 2.5.0 as its dependency) |
| Packages under test | `@nestjs/config` 12.1.1 (dotenv 18.0.3), `@nestjs/event-emitter` 12.0.3 (eventemitter2 6.4.9), `@nestjs/cqrs` 12.1.3, `@nestjs/http-client` 0.0.3, `@nestjs/i18n` 0.0.3 with `@standard-schema/spec` 1.1.0 |
| Libraries | `zod` 4.6.7, `rxjs` 7.8.2, `reflect-metadata` 0.2.2 |
| Build | TypeScript 6.0.3 emitting CommonJS (`tsconfig.json` = `knowledge/nestjs/lab-setup.md` Step 2), `@types/node` 24.19.4 |
| Docs read | docs.nestjs.com content at docs repo commit `6c3251a` (2026-12-02): `application/configuration`, `application/logger`, `application/events`, `recipes/cqrs`, `application/queues`, `application/http-client`, `http/file-upload`, `application/file-storage`, `application/mail`, `application/i18n`; nest release notes v12.0.0 |

## Downloads

All from registry.npmjs.org, inside the container, into the named volume `e1-npm-cache`; nothing installed on the host. `npm install` reported `added 119 packages in 1m` (`out/install-and-smoke.txt`). `@types/multer` 2.3.0 (17,376 bytes unpacked, plus `@types/express` and its type packages, 10 packages in all) was installed with it and then removed with `npm uninstall` (`removed 10 packages`), because the lab's `tsconfig.json` loads only Node.js types; `src/upload.ts` declares the fields it reads instead. Sizes on disk after install (`out/downloads.txt`): `node_modules` 60,292 KiB in total; the direct and notable packages:

| Package | Version | Size (KiB) |
|---|---|---|
| @nestjs/common | 12.6.3 | 1,052 |
| @nestjs/core | 12.6.3 | 1,364 |
| @nestjs/platform-express | 12.6.3 | 156 |
| @nestjs/config | 12.1.1 | 128 |
| @nestjs/cqrs | 12.1.3 | 264 |
| @nestjs/event-emitter | 12.0.3 | 56 |
| @nestjs/http-client | 0.0.3 | 180 |
| @nestjs/i18n | 0.0.3 | 236 |
| @standard-schema/spec | 1.1.0 | 36 |
| eventemitter2 (dependency) | 6.4.9 | 88 |
| multer (dependency) | 2.5.0 | 364 |
| dotenv (dependency) | 18.0.3 | 56 |
| reflect-metadata | 0.2.2 | 260 |
| rxjs | 7.8.2 | 7,192 |
| zod | 4.6.7 | 7,344 |
| typescript (dev) | 6.0.3 | 24,096 |
| @types/node (dev) | 24.19.4 | 2,712 |

The `e1-npm-cache` volume held 101,976 KiB after this install (85,480 KiB after the T-69 lab).

## Commands

From this folder, in Git Bash:

```bash
export MSYS_NO_PATHCONV=1; W=$(pwd -W)
# install + build + 1-minute smoke (out/install-and-smoke.txt)
docker run --rm --name e1-t70-install -v "$W:/lab" -v e1-npm-cache:/root/.npm -w /lab node:24.22.1-bookworm-slim \
  sh -c 'npm install --no-audit --no-fund 2>&1 | tail -5; npx tsc -p tsconfig.json && node dist/smoke.js' > out/install-and-smoke.txt 2>&1
docker run --rm --name e1-t70-build -v "$W:/lab" -v e1-npm-cache:/root/.npm -w /lab node:24.22.1-bookworm-slim \
  sh -c 'npm uninstall --no-audit --no-fund @types/multer; npx tsc -p tsconfig.json'
# every probe, one container each (e1-t70-<name>, removed by --rm), output by redirection to out/<name>.txt
bash run-lab.sh
```

Each output file starts with the image digest, the UTC time and the exact `docker run` environment and `node` arguments, then a `# probe` line with `node -v` and the package versions, one `## case:` block per case, and `exit=<code>`. The configuration probe runs once per environment (`config-valid`, `config-invalid`, `config-namespaces`, `config-envfile`), each with its own `-e` variables. `i18n/` holds the catalogs the i18n probe loads.

## Probes and results

| Probe (`src/`) | Output | What it shows |
|---|---|---|
| `config.ts` | `out/config-*.txt` | A Zod `validationSchema`: `PORT=8080` read as the number `8080`, `NODE_ENV` defaulted to `development`, the undeclared `EXTRA` still readable, `process.env.PORT` still the string `"8080"`; `PORT=abc` and no `DB_URL`: startup fails with both errors in one message (`Config validation error: PORT: … \| DB_URL: …`); `registerAs('database')` read as `database.host` and as an object; `getOrThrow('MISSING_KEY')` throws `TypeError`; `PORT` set both in the process environment (`2222`) and in the `.env` file (`1111`): `2222` wins, and a key only in the file is copied into `process.env` |
| `logger.ts` | `out/logger.txt` | v12 structured params: plain objects after the message join the same line (text) or a `params` key (JSON); several objects are merged; a class instance and an array are still separate entries; a last string argument is still the context; `structuredParams: false` prints each object as its own entry; `flattenParams: true` spreads params into the JSON root; `redact` masks `password` and nested `authorization` |
| `events.ts` | `out/events.txt` | An `emit()` in `onModuleInit` reaches no listener (returns `false`); priority 10 runs before the default listener; an `async: true` listener with priority 20 runs after all synchronous ones; `order.*` matches one segment, `order.**` several; a throwing listener with the default `suppressErrors` is logged and `emit()` returns normally; with `suppressErrors: false` the error escapes as an `uncaughtException` after `emit()` returned; `emit()` does not wait for an async listener, `emitAsync()` does and returns the listeners' results |
| `cqrs.ts` | `out/cqrs.txt` | `commandBus.execute()` resolves with the handler's value; `commit()` publishes the applied event, the event handler and the saga's command start before `commit()` returns, the handler's awaited part finishes after `execute()` resolved; `commit()` returned `[null]` and cleared the uncommitted events; a command with no handler: `CommandHandlerNotFoundException`; a throwing event handler: `publish()` returns, the `EventBus` logs, and `UnhandledExceptionBus` receives the error |
| `http-client.ts` | `out/http-client.txt` | A local upstream stub: `baseUrl` `/v1` kept with a relative path, `params` URI-encoded, array `query` repeated, `null` skipped; a `GET` that answers `503` twice succeeds on attempt 3; a `POST` answering `503` is not retried (1 upstream hit per call); `404` → `HttpResponseError` with `body`, or a value with `throwOnHttpError: false`; a `500 ms` upstream with `timeout: '200ms'` → `HttpTimeoutError` after 3 attempts; in a controller, `toHttpException()` → `502` or `504` and logs; without it, `500` |
| `upload.ts` | `out/upload.txt` | `FileInterceptor` keeps the file in memory (`buffer`); without a file the handler gets `undefined`; `ParseFilePipe` with `MaxFileSizeValidator(1000)` and `FileTypeValidator('image/png')` rejects a text file named `.png` sent as `image/png` (content check) and a 2,069-byte PNG, and a missing file (`File is required`), all `400`; multer `limits.fileSize: 2000` answers `413 File too large` |
| (npm metadata) | `out/npm-view.txt` | `npm view` of the four 0.0.x `@nestjs/*` packages: versions, peer dependencies and which are optional |
| `i18n.ts` | `out/i18n.txt` | Polish plurals: 1 `produkt`, 2 and 22 `produkty`, 5 and 25 `produktów`, 1.5 `produktu`; `fr-CH, fr;q=0.9, de;q=0.8` → `de`; only unsupported languages → default `en`; `de-AT` → `content-language: de-AT` with German text; `?lang=` beats `x-lang` beats `Accept-Language`; `Vary: x-lang, Accept-Language`; a `NotFoundException` with a translated message |

## Not run

- Queues (`@nestjs/bullmq`): needs a Redis server (or BullMQ's PostgreSQL backend); covered from the docs only.
- `@nestjs/storage` (file storage) and `@nestjs/mail`: covered from the docs only.
- `@nestjs/axios`: not installed.

## Cleanup

Every container was started with `--rm` and a name starting `e1-t70-`; `docker ps -a --filter name=e1-` was empty after the run. `node_modules/` and `dist/` are not committed (`.gitignore`).
