# Lab: a Server Component calls a function from a `'use client'` module (2026-12-19)

Checks the one part of tracker item T-921t1z's first finding that the docs do not settle: whether `next build` catches the call, or only a request does. The finding came from a social network app built with Next.js 16.5.2, where `/friends` (a page that reads `searchParams`) failed on the server with "Attempted to call parseFriendTab() from the server" while `next build` passed.

## Versions

| Item | Version |
|---|---|
| Runtime | Node.js v24.22.1 (Windows 11 x64, run natively), pnpm 12.15.0 |
| Packages | `next` 16.5.2 (Turbopack build), `react` 19.3.1, `react-dom` 19.3.1 (`pnpm-lock.yaml`) |

`pnpm-workspace.yaml` denies the builds of `sharp` and `unrs-resolver` so the install needs no approval.

## Files

- `lib/tabs.js`: a `'use client'` module that exports a plain function, `parseTab(value)`.
- `app/static/page.js`: a Server Component with no request data that renders `parseTab('b')`.
- `app/dynamic/page.js`: a Server Component that awaits `searchParams` and renders `parseTab(tab)`.
- `app/layout.js`: the root layout.

## Runs

| Run | Command | Result | Output |
|---|---|---|---|
| 1 | `npx next build` with both pages | Exit 1: `Error occurred prerendering page "/static"`, then `Error: Attempted to call parseTab() from the server but parseTab is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.` at `app\static\page.js:3:27`, then `Export encountered an error on /static/page: /static, exiting the build.` | `out/build-1-static-and-dynamic.txt` |
| 2 | `app/static/` removed, `.next` deleted, `npx next build` | Exit 0; the route table lists `ƒ /dynamic` ("server-rendered on demand") | `out/build-2-dynamic-only.txt` |
| 3 | `npx next start -p 3123`, then `curl http://localhost:3123/dynamic?tab=b` | `status=500`; the server log prints the same `Attempted to call parseTab() …` error with a `digest` | `out/curl-dynamic.txt`, `out/start.txt` (lab path replaced by `<lab>`) |

## Result

The call fails wherever the page is rendered. A page that is prerendered at build time fails `next build`; a page rendered per request (here because it reads `searchParams`) builds cleanly and fails with a 500 on each request. So `next build` is a check only for pages it prerenders.

## Cleanup

`node_modules/` and `.next/` were deleted after the runs; the lab ran in a scratch folder and only the files above were copied here. The server was stopped by its process id.
