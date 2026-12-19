# Lab 2026-12-16 (gaps): Cache Components without Suspense, hydration mismatch, ref callbacks, headless UI libraries in Server Components, streamed metadata

One real run per claim, to answer five open questions left by the research runs of 2026-12-16.
Every result below is an observation on the versions listed here, not a rule.

## Versions

Full list: `out/versions.txt`.

| Item | Version |
|---|---|
| OS (host) | Microsoft Windows 11 Pro, 10.0.26300.10251 |
| Node.js / npm (host) | 24.22.1 / 11.19.1 |
| next | 16.5.2 (the builds print `Next.js 16.5.2 (Turbopack)`) |
| react, react-dom | 19.3.1 |
| radix-ui | 1.8.4 (its `Dialog` is `@radix-ui/react-dialog` 1.3.4) |
| @base-ui/react | 1.9.0 |
| react-aria-components | 1.23.0 |
| @headlessui/react | 2.2.10 |
| sharp (installed by next) | 0.35.6 |
| typescript / @types/react / @types/react-dom / @types/node | 7.0.2 / 19.3.4 / 19.3.0 / 26.6.12 |
| esbuild (bundles the React-only client code of runs B and C) | 0.28.2 |
| Browser | Microsoft Edge 159.0.4402.55, system install, headless, driven by playwright-core 1.66.0 (reports itself as `chromium 159.0.4402.55`) |

## Layout

| Path | What it is |
|---|---|
| `app/` | The Next.js app of runs D and E (App Router, TypeScript, no `cacheComponents`). |
| `cache-app/` | A second, tiny app for run A with `cacheComponents: true`. It has no `package.json`; it is built with `npx next build cache-app` and uses the lab's `node_modules`. `app/cookies-page/page.tsx` holds the run A3 control (with `<Suspense>`). |
| `variants/` | Pages that fail on purpose, set aside as `.txt` so the other builds pass: `cookies-no-suspense.page.tsx.txt` (runs A1, A2, at `cache-app/app/cookies-page/page.tsx`), `d-aria.page.tsx.txt` (run D, at `app/d-aria/page.tsx`). |
| `react-only/` | Runs B and C, no Next.js: `hydration-app.mjs` (the component, plain `createElement`), `hydration-client.jsx`, `refs-client.jsx`. |
| `scripts/react-browser.mjs` | Bundles a `react-only/` client with esbuild (`process.env.NODE_ENV="development"`), server-renders run B's component with `renderToString`, and serves both to headless Edge from memory through `page.route` (no server process). Prints the browser console. |
| `scripts/entry-lines.mjs` | Prints the first line of each library entry file (run D). |
| `scripts/d-click.mjs` | Loads one page in headless Edge, prints console messages, clicks a selector and prints its `aria-expanded` (run D). |
| `scripts/title-position.mjs` | Reads HTML on stdin and says whether each `<title>` sits inside `<head>` or `<body>` (run E). |
| `out/*.txt` | Real output of each command, not edited. Each file starts with the command that produced it. In the curl files, `page.html` stands for a temporary file. `out/D-E-next-start-stderr.txt` is empty (nothing was written to stderr). |

Lab-only settings, not part of any how-to: both `next.config.ts` files set `turbopack.root` and `outputFileTracingRoot` to the folder that holds `node_modules`, because the lab sits inside a repository that has its own `pnpm-lock.yaml` (the same reason as in `research/nextjs/lab-2026-12-16/README.md`). Servers were started with `-H 127.0.0.1`, so the logs show no LAN address.

## Setup

```bash
npm install --save-exact next@16.5.2 react@19.3.1 react-dom@19.3.1 radix-ui@1.8.4 @base-ui/react@1.9.0 react-aria-components@1.23.0 @headlessui/react@2.2.10
npm install --save-exact --save-dev typescript @types/react @types/react-dom @types/node playwright-core@1.66.0 esbuild
```

npm 11.19.1 did not run esbuild's `postinstall` ("1 package has install scripts not yet covered by allowScripts"); esbuild worked anyway from its platform package `@esbuild/win32-x64`.

## A. `cacheComponents: true` and `await cookies()` with no `<Suspense>`

| Run | Command | Observed on these versions | Evidence |
|---|---|---|---|
| A1 build | `npx next build cache-app` with `variants/cookies-no-suspense.page.tsx.txt` at `cache-app/app/cookies-page/page.tsx` (an async component awaits `cookies()`; no `<Suspense>` in the page or the layout) | Build failed, **exit code 1**. `Error: Route "/cookies-page": Next.js encountered uncached or runtime data during prerendering.` It lists three fixes: `[stream]` a `<Suspense fallback>`, `[cache]` `"use cache"` (not for `connection()`), `[block]` `export const instant = false`. Then `Error occurred prerendering page "/cookies-page"` and `Export encountered an error on /cookies-page/page: /cookies-page, exiting the build.` | `out/A1-build-no-suspense.txt` |
| A2 dev | Same page; `node node_modules/next/dist/bin/next dev cache-app -H 127.0.0.1 -p 34131`, then `curl http://127.0.0.1:34131/cookies-page` | **HTTP 200**; the HTML holds the rendered value (`cookies: 0`). The stdout log shows `GET /cookies-page 200 in 333ms`. Stderr prints `Error: Route "/cookies-page": Next.js encountered runtime data during prerendering.` (wording for runtime data: `cookies()`, `headers()`, `params`, `searchParams`; link `blocking-prerender-runtime`) with a code frame pointing at `await cookies()` (`page.tsx:5:30`). The page was served; the error is a report, not a failed request. | `out/A2-dev-curl.txt`, `out/A2-next-dev-log.txt`, `out/A2-next-dev-stderr.txt` |
| A3 control | `npx next build cache-app` with the reader wrapped in `<Suspense fallback>` (`cache-app/app/cookies-page/page.tsx`) | Build passed, **exit code 0**; `/cookies-page` shown as `◐ (Partial Prerender)`. | `out/A3-build-with-suspense.txt` |

Both the build and `next dev` also printed the warning seen in the earlier lab: `cacheComponents` is enabled without a `partialPrefetching` option. `next dev` wrote `cache-app/AGENTS.md` ("Generated AGENTS.md for AI agents"); it was deleted.

## B. React 19.3.1 hydration mismatch (development build, no Next.js)

Command: `NODE_ENV=development node scripts/react-browser.mjs hydration`. Output: `out/B-hydration-mismatch.txt`.

The server renders `<p id="mismatch">server-text</p>` (`typeof window === 'undefined'`); the client renders `client-text`; `hydrateRoot` runs in headless Edge. Three page loads:

| Variant | `hydrateRoot` options | Observed on these versions |
|---|---|---|
| `default` | none | No `console.error`. The error reached the page as an **uncaught error**: a `window` `error` event with `Uncaught Error: Hydration failed because the server rendered text didn't match the client. As a result this tree will be regenerated on the client.` (followed by the list of causes: `typeof window` branch, `Date.now()`, locale date formatting, external data), and Playwright's `pageerror` fired with the same message. DOM text after hydration: **`client-text`**. |
| `handlers` | `onRecoverableError`, `onUncaughtError`, `onCaughtError` all logging | Only **`onRecoverableError`** was called, with the same `Hydration failed ...` message (`error.cause`: none). No `window` error event, no `pageerror`. DOM text: **`client-text`**. |
| `suppress` | `suppressHydrationWarning` on the `<p>`, handlers as above | No handler called, no console error, no page error. DOM text: **`server-text`** (the server text stayed). |

Reading: with no `onRecoverableError`, React 19.3.1's default reported the recoverable hydration error as a global uncaught error (window `error` event), not through `console.error`; the tree was re-rendered on the client either way.

## C. React 19.3.1 ref callbacks on unmount (development build, browser, no StrictMode)

Command: `NODE_ENV=development node scripts/react-browser.mjs refs`. Output: `out/C-ref-callbacks.txt`.

Two `<p>` elements, each with a module-level ref callback, mounted with `createRoot` and then removed with `setState(false)` (both inside `flushSync`):

| Ref callback | On mount | On unmount |
|---|---|---|
| Returns nothing (`refNoCleanup`) | called with `P#a` | **called with `null`** |
| Returns a cleanup function (`refWithCleanup`) | called with `P#b` | **only the cleanup function was called**; the callback was not called with `null` |

Not checked: `<StrictMode>` (which adds extra ref calls in development).

## D. Headless UI libraries imported in a Server Component file (Next.js 16.5.2 App Router)

Entry files (`node scripts/entry-lines.mjs`, output `out/D-entry-first-lines.txt`):

| Library, import used | Entry file | First line has `'use client'` | File that defines the component |
|---|---|---|---|
| `import { Dialog } from 'radix-ui'` | `radix-ui/dist/index.mjs` (`// src/index.ts`) | No | `@radix-ui/react-dialog/dist/index.mjs`: first line `"use client";` |
| `import { Dialog } from '@base-ui/react/dialog'` | `@base-ui/react/dialog/index.mjs` (`export * as Dialog from "./index.parts.mjs";`) | No | `dialog/root/DialogRoot.mjs` and `dialog/trigger/DialogTrigger.mjs`: first line `'use client';` |
| `import { Button } from 'react-aria-components'` | `react-aria-components/dist/exports/index.mjs` (an `import {...}` line) | No | `dist/private/Button.mjs`: no `'use client'`; a search of `dist/private/*.mjs` and `dist/exports/*.mjs` found no file containing `use client` |
| `import { Menu, MenuButton } from '@headlessui/react'` | `@headlessui/react/dist/headlessui.esm.js` (`export*from'./components/button/button.js';...`) | No | `dist/components/menu/menu.js`: first line `"use client";` |

Pages (one per library, each a Server Component file with no `'use client'`): `app/d-radix`, `app/d-baseui`, `app/d-headless`, `app/d-radix-server-child`, and `variants/d-aria.page.tsx.txt`.

| Run | Command | Observed on these versions | Evidence |
|---|---|---|---|
| D1 build, all five pages | `npx next build` | **Failed, exit code 1**, at "Collecting page data": `Error: Failed to collect configuration for /d-aria` caused by `TypeError: h.default.createContext is not a function`, then `Build error occurred` / `Failed to collect page data for /d-aria`. | `out/D-build-1-with-aria.txt` |
| D2 build, React Aria page set aside | `npx next build` | Passed, exit code 0. `/d-baseui`, `/d-headless`, `/d-radix`, `/d-radix-server-child` all `○ (Static)`. | `out/D-E-build-2.txt` |
| D3 render | `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 34130`, then curl each page | All four **HTTP 200**, trigger in the HTML: Radix `<button id="radix-trigger" type="button" aria-haspopup="dialog" aria-expanded="false" data-state="closed">`; Base UI `<button type="button" tabindex="0" data-base-ui-click-trigger="" id="baseui-trigger" aria-haspopup="dialog" aria-expanded="false">`; Headless UI `<button data-headlessui-state="" id="headless-trigger" type="button" aria-haspopup="menu" aria-expanded="false">`. | `out/D-next-start-render.txt`, `out/D-E-next-start-log.txt` |
| D4 Server Component as `asChild` child | `/d-radix-server-child`: `<Dialog.Trigger asChild><ServerButton /></Dialog.Trigger>`, where `ServerButton` is an `async` Server Component returning a `<button>` | Built and returned HTTP 200. The HTML button carries both the Server Component's attributes and Radix's: `<button id="radix-server-child" data-from="server-rendered" type="button" aria-haspopup="dialog" aria-expanded="false" data-state="closed">`. In Edge, one click changed `aria-expanded` from `false` to `true` (the click handler was attached). The page had no `Dialog.Content`, so no `[role=dialog]` appeared (0 before and after). The console showed one `Failed to load resource: ... 404` (URL not captured; the app has no favicon). | `out/D-next-start-render.txt`, `out/D-server-child-click.txt` |

Reading: the dot form (`Dialog.Root`, `Dialog.Trigger`) worked from a Server Component file for Radix and Base UI because their entry files are plain re-export modules without `'use client'`, and the component files that hold the directive become the client references. React Aria Components 1.23.0 has no `'use client'` in its files, so its module ran in the server (React Server Components) environment, where `createContext` is not available.

## E. Static vs streamed metadata, and sharp

Pages: `app/e-static/page.tsx` (`export const metadata = { title: 'Lab static' }`) and `app/e-slow/page.tsx` (`generateMetadata` awaits 500 ms; the page awaits `connection()` so it renders per request; build shows it as `ƒ`). Same `next start` server as run D.

Command per fetch: `curl -s -A '<user agent>' -o page.html http://127.0.0.1:34130/<page>`, then `node scripts/title-position.mjs < page.html`.

| Page | User-Agent | HTTP, time | Where `<title>` is | Evidence |
|---|---|---|---|---|
| `/e-static` | Edge 159 browser string | 200, 0.049 s | **inside `<head>`** | `out/E-title-position.txt` |
| `/e-static` | Googlebot (`Mozilla/5.0 (compatible; Googlebot/2.1; ...)`) | 200, 0.004 s | **inside `<head>`** | `out/E-title-position.txt` |
| `/e-slow` | Edge 159 browser string | 200, 0.551 s | **inside `<body>`**, after the streamed RSC payload (`<title>Lab slow</title>` at byte 5083; `</head>` at 590) | `out/E-title-position.txt` |
| `/e-slow` | Googlebot | 200, 0.518 s | **inside `<body>`**, same position as the browser fetch | `out/E-title-position.txt` |
| `/e-slow` (extra) | `facebookexternalhit/1.1` | 200, 0.522 s | **inside `<head>`** | `out/E-title-position-limited-bot.txt` |

The extra fetch was added because Googlebot got the streamed form. The same file shows Next.js 16.5.2's built-in `HTML_LIMITED_BOT_UA_RE`, which lists `facebookexternalhit`, `Bingbot`, `Twitterbot` and others, and matches `Google-` only as `[\w-]-Google|Google-[\w-]`; plain `Googlebot` does not match it. Note: the command line echoed in that file for the second `grep` shows the pattern `HTML_LIMITED_BOT_UA_RE_STRING = [^;]*`, but the command that ran used `HTML_LIMITED_BOT_UA_RE[A-Z_]* = [^;]*` (an echo typo; the output lines are what that second pattern matched).

sharp (`out/E-sharp.txt`): after the `npm install` of the setup, `node_modules/sharp` exists, **version 0.35.6**, with `@img/sharp-win32-x64` and `@img/colour`. `npm ls sharp` shows it under `next@16.5.2`; `next`'s `optionalDependencies` list `"sharp":"^0.35.6"`. The install also added the other libraries in the same command, but only `next` depends on sharp.

## Not run, and deviations

- Run A: `next start` of the failing build (it never produced a build) and the `[cache]` and `[block]` fixes the error message offers were not run.
- Run B: only a text mismatch; attribute mismatches and a mismatch inside `<Suspense>` were not run. The default variant's error went to the window `error` event; whether a framework (Next.js) routes it differently was not run.
- Run C: no `<StrictMode>`; no object refs (`useRef`).
- Run D: the React Aria page was checked with `next build` only, not under `next dev`. Clicking was checked only for the Server Component `asChild` page.
- Run E: only `next start` (production); `next dev` was not run. The extra `facebookexternalhit` fetch is outside the four requested.
- The app was written by hand; `create-next-app` was not run.

## Cleanup done

Every server started by the lab was stopped by its process id: the first `next start` (PID 24200 and its child 7304, restarted with `-H 127.0.0.1`), the second `next start` (10212 and child 25664), and `next dev` (7268 and children 15752, 2020). Deleted: `node_modules`, `.next`, `cache-app/.next`, `next-env.d.ts`, `cache-app/next-env.d.ts`, the generated `cache-app/AGENTS.md`, and the two temporary HTML files. No browser was downloaded; Docker was not used. To rerun: `npm ci`, then the commands above.
