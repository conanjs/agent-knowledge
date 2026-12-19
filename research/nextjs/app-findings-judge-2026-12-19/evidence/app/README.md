# Findings from building a social network app (2026-12-16)

The evidence behind tracker item T-921t1z: four behaviours met while building a social network app (a Next.js web app and a NestJS API in one pnpm workspace) on 2026-12-16. The app's decision log (`docs/DECISIONS.md` in the app's own repository, read 2026-12-19) records each one; the rows are summarized here in our own words, with short quotes, so the knowledge-base docs can cite them. The app's code is not copied.

## Versions

| Item | Version (from the app's lockfile and `package.json` files) |
|---|---|
| Package manager | pnpm 12.21.0 (`packageManager`), Node.js ≥ 24.15 < 25 |
| Web | `next` 16.5.2, `react` 19.3.1 |
| API | `@nestjs/common` and `@nestjs/core` 12.7.1, `@nestjs/authentication` 1.0.0, `typeorm` 1.1.4, PostgreSQL 17 (`postgres:17` in the app's compose file) |

## E1. A Server Component called a function from a `'use client'` module

- **Row:** 2026-12-16, integration step. `/friends` failed on the server with "Attempted to call parseFriendTab() from the server": the page, a Server Component, called a function exported from a `"use client"` module. The fix moved the tab list and `parseFriendTab` to a plain module without the directive.
- **Build:** the row says `next build` did not catch it, "the page is rendered per request" (the page reads its `?tab=` search parameter).
- **Reproduced:** `research/nextjs/lab-client-function-2026-12-19/` (a prerendered page fails `next build`; a per-request page builds and answers 500).

## E2. TypeORM `UPDATE … RETURNING` through a raw query

- **Row:** 2026-12-16, notifications area. TypeORM 1.1.4 on PostgreSQL answered `UPDATE ... RETURNING` run through `dataSource.query` or `tx.query` as `[rows, affectedCount]`, not as the rows; `INSERT` and `SELECT` answered the rows. It was "found when `rows.length === 0` never held" (the array always has two items). The area reads the result through a small helper, and the row asks every other area that runs `UPDATE ... RETURNING` this way to check its result too.

## E3. pnpm refused an unreviewed dependency build

- **Row:** 2026-12-16, API scaffold step. On pnpm 12.21.0, `pnpm install` exited with code 1 and `ERR_PNPM_IGNORED_BUILDS` for `esbuild` (pulled in through vite's optional `tsx` peer), while every package was linked and worked. The row left the decision to the root file's owner: approve the build or leave it.
- **Resolution:** the app's root `pnpm-workspace.yaml` now has `allowBuilds:` with `esbuild: true`. The row named `onlyBuiltDependencies` as an alternative; pnpm removed that setting in v11 (pnpm docs, build settings).
- **Also written by pnpm, not by hand (per the row):** `minimumReleaseAgeExclude` entries for the `@nestjs/*@12.7.1` packages; the root file now also lists `next@16.5.2` and other packages there.

## E4. Session cookie and trusted origins behind a Next.js rewrite

- **Setup:** the browser talks only to the web app (`http://localhost:3000`); `next.config.ts` rewrites `/api/:path*` to the API at `http://localhost:4000/api/:path*`, so the API's `Set-Cookie` reaches the browser as a cookie of the web origin. The API's `AuthenticationModule` gets `session.trustedOrigins` from `WEB_ORIGINS` (default `http://localhost:3000`) and `cookie.secure` from `AUTH_COOKIE_SECURE`.
- **Concern (web step):** writes through the rewrite "arrive at the API with `Origin: http://localhost:3000` while the API listens on `:4000`", and `@nestjs/authentication` ignores the session cookie on cross-origin writes.
- **Check (API step):** with `trustedOrigins` set, sign-in and `PATCH /users/me` sent with `Origin: http://localhost:3000` answered 200; the same write with `Origin: http://evil.example` answered 401. The case without the trusted origin was not run.
- **Check (integration step, Microsoft Edge, web on :3000, API on :4000):** the session cookie was `sid` in development (`AUTH_COOKIE_SECURE=false`), the web app's Proxy (`src/proxy.ts`, which only checks that a cookie named `__Host-sid` or `sid` exists) found it, and sign-in, every write through the rewrite and the socket.io handshake to the API worked with no change.
