# Lab 2026-12-16 (conflicts): several Transitions, the React Compiler, `next/link` in a `component` prop, where `updateTag` may be called

One real run per claim, to settle four `⚖️ open conflict` entries in the knowledge base (conflicts 1 to 4 below).
Every result below is an observation on the versions listed here, not a rule.

Conflicts and the entries they come from:
1. Several ongoing Transitions: batched together or rendered independently? `knowledge/react/core/suspense-transitions-and-actions.md` (Edge cases), `knowledge/react/core/react-core-deep-dive.md` §6.4.
2. Does the React Compiler remove the need for manual memoization? `knowledge/react/core/react-compiler.md` (Edge cases), `react-core-deep-dive.md` §6.4.
3. `next/link` passed to a `component` prop from a Server Component. `knowledge/react/ui-libraries/styling-and-server-components.md` (Edge cases), `knowledge/react/ui-libraries/ui-libraries-deep-dive.md` §6.13.
4. Where may `updateTag` be called? `knowledge/nextjs/data-and-caching/caching-and-revalidation-reference.md` (Lookup notes), plus `server-functions.md`, `revalidation.md` and `data-and-caching-deep-dive.md`.

## Versions

Full list: `out/versions.txt`.

| Item | Version |
|---|---|
| OS (host) | Microsoft Windows 11 Pro, 10.0.26300.10251 |
| Node.js / npm (host) | 24.22.1 / 11.19.1 |
| next | 16.5.2 (the builds print `Next.js 16.5.2 (Turbopack)`) |
| react, react-dom | 19.3.1 |
| react, react-dom for the control of run 1 | 19.2.9, installed under the npm aliases `react-19-2` and `react-dom-19-2`; esbuild's `alias` option points `react` and `react-dom` at them |
| babel-plugin-react-compiler | 1.0.0 (the `latest` tag on npm; `react-compiler.md` names no version, its install step uses `@latest`) |
| @babel/core (runs the compiler) | 8.1.8 |
| @mui/material, @mui/material-nextjs | 9.6.0, 9.6.0 |
| @emotion/react / @emotion/styled / @emotion/cache | 11.14.0 / 11.14.1 / 11.14.0 |
| @mantine/core, @mantine/hooks | 9.9.1 |
| postcss / postcss-preset-mantine / postcss-simple-vars | 8.5.35 / 1.18.0 / 7.0.1 |
| typescript / @types/react / @types/react-dom / @types/node | 7.0.2 / 19.3.4 / 19.3.0 / 26.6.12 |
| esbuild (bundles the React-only client code of runs 1 and 2) | 0.28.2 |
| Browser | Microsoft Edge 159.0.4402.55, system install, headless, driven by playwright-core 1.66.0 (reports itself as `chromium 159.0.4402.55`) |

## Layout

| Path | What it is |
|---|---|
| `react-only/` | Runs 1 and 2, no Next.js: `transitions-client.jsx` (two async Actions), `transitions-suspense-client.jsx` (one suspending Transition and one unrelated Transition), `compiler-parents.jsx` (the only file passed through the compiler), `children.jsx` (the child that logs each render; not compiled), `compiler-client.jsx`. |
| `scripts/react-browser.mjs` | Copied from `research/nextjs/lab-gaps-2026-12-16/scripts/react-browser.mjs` and adapted: bundles a `react-only/` client with esbuild (`process.env.NODE_ENV="development"`, so React's **development build**), serves it to headless Edge from memory through `page.route` (no server process), clicks, and prints the browser console. In `compiler` mode an esbuild plugin first runs `compiler-parents.jsx` through Babel with only `babel-plugin-react-compiler` (default options plus a `logger`), and prints the logger events and the compiled code. |
| `app/` | The Next.js app of run 3 (App Router, no `cacheComponents`). Two root layouts in route groups: `app/(mui)/layout.tsx` (Material UI's `AppRouterCacheProvider` from `@mui/material-nextjs/v16-appRouter`, as its Next.js integration page sets up the App Router) and `app/(mantine)/layout.tsx` (Mantine's styles import, `ColorSchemeScript`, `mantineHtmlProps`, `MantineProvider`, as its Next.js guide sets up `app/layout.tsx`). `postcss.config.cjs` is the Mantine PostCSS config of the earlier lab. |
| `components/client-link.tsx` | The `'use client'` wrapper module from Material UI's Next.js page: it re-exports `next/link`. |
| `variants/` | The two pages that fail the build, set aside as `.txt` so the other builds pass: `mui-direct.page.tsx.txt` (at `app/(mui)/mui-direct/page.tsx`) and `mantine-direct.page.tsx.txt` (at `app/(mantine)/mantine-direct/page.tsx`). |
| `scripts/nav-click.mjs` | Adapted from the earlier lab's `d-click.mjs`: loads a page in headless Edge, prints the clicked element, sets a marker on `window`, clicks, and reports the new URL, the target text, whether the marker survived (it would not survive a full page load) and the requests made after the click. |
| `cache-app/` | A second, tiny app for run 4 with `cacheComponents: true` (same layout as the earlier lab's `cache-app`). It has no `package.json`; it is built with `npx next build cache-app` and uses the lab's `node_modules`. |
| `scripts/update-tag-run.mjs` | Drives run 4 against `next start cache-app`: five call sites, the stamp before and after each. |
| `out/*.txt` | Real output of each command, not edited. Each file starts with the command that produced it, except the server logs `out/3-next-start-*.txt` and `out/4-next-start-*.txt`, which are the raw stdout and stderr of the `next start` commands given below. In `out/3-next-start-render.txt`, `page.html` stands for a temporary file. `out/3-next-start-stderr.txt` is empty. `out/source-excerpts.txt` holds the lines of the installed packages quoted below. |

Lab-only settings, not part of any how-to: both `next.config.ts` files set `turbopack.root` and `outputFileTracingRoot` to the folder that holds `node_modules`, because the lab sits inside a repository that has its own `pnpm-lock.yaml` (the same reason as in `research/nextjs/lab-2026-12-16/README.md`). Servers were started with `-H 127.0.0.1`.

## Setup

```bash
npm install --save-exact next@16.5.2 react@19.3.1 react-dom@19.3.1 @mui/material@9.6.0 @mui/material-nextjs@9.6.0 @emotion/react @emotion/styled @emotion/cache @mantine/core@9.9.1 @mantine/hooks@9.9.1
npm install --save-exact --save-dev typescript@7.0.2 @types/react@19.3.4 @types/react-dom@19.3.0 @types/node@26.6.12 playwright-core@1.66.0 esbuild@0.28.2 @babel/core babel-plugin-react-compiler@1.0.0 postcss@8.5.35 postcss-preset-mantine@1.18.0 postcss-simple-vars@7.0.1
npm install --save-exact --save-dev react-19-2@npm:react@19.2.9 react-dom-19-2@npm:react-dom@19.2.9
```

As in the earlier lab, npm 11.19.1 did not run esbuild's `postinstall` ("1 package has install scripts not yet covered by allowScripts"); esbuild worked from its platform package.

## 1. Several ongoing Transitions (React development build, no Next.js, no StrictMode)

Two variants, each run once on react 19.3.1 and once, as a control, on react 19.2.9 with the same client code. Times are milliseconds since the click, from `performance.now()` in the page; "commit" lines come from a `useLayoutEffect` in the component, "DOM now" lines from a `MutationObserver`.

| Run | Command | Observed on these versions | Evidence |
|---|---|---|---|
| 1a async Actions, 19.3.1 | `NODE_ENV=development node scripts/react-browser.mjs transitions` | One click starts Transition A (its async Action awaits 300 ms, then calls `setA('done')` inside `startA`) and Transition B (awaits 1500 ms, then `setB('done')` inside `startB`); two separate `useTransition` hooks. A's Action resumed at **309 ms**, but its update did **not** commit then: the next commit was at **1513 ms**, after B's Action resumed (1510 ms), with `a=done b=done isPendingA=false isPendingB=false`. Between 7 ms and 1513 ms both `isPending` stayed `true`. | `out/1-transitions-react-19.3.1.txt` |
| 1a control, 19.2.9 | `NODE_ENV=development node scripts/react-browser.mjs transitions-19.2` | Same pattern: A resumed at 312 ms, the single commit of both values at 1508 ms. | `out/1-transitions-control-react-19.2.9.txt` |
| 1b suspending Transition, 19.3.1 | `NODE_ENV=development node scripts/react-browser.mjs transitions-suspense` | The click calls `startB(() => setQ('slow'))`; the new `q` makes a component inside an already revealed `<Suspense>` call `use()` on a Promise that resolves after 1500 ms. At 313 ms a timer calls `startA(() => setA('done'))`, an unrelated update that does not suspend. **A committed at 315 ms** (`a=done q=initial isPendingA=false isPendingB=true`; DOM `A: done` / `B: initial loaded`) while B was still pending; B committed at 1511 ms. | `out/1-transitions-suspense-react-19.3.1.txt` |
| 1b control, 19.2.9 | `NODE_ENV=development node scripts/react-browser.mjs transitions-suspense-19.2` | A was started at 310 ms (a commit at 311 ms only set `isPendingA=true`), but **A's value committed only at 1516 ms**, together with B's. | `out/1-transitions-suspense-control-react-19.2.9.txt` |

Reading: on react 19.3.1, a Transition no longer waited for an unrelated Transition that was suspended on data (1b), which 19.2.9 still did; this matches the 19.3.0 release notes. Updates from two async Actions that were in flight at the same time were still committed together, when the slower Action finished (1a), on both versions; this matches the `useTransition` reference's "batches them together".

Not run: the production build of React; `<StrictMode>`; a slow render without Suspense; Transitions started from `startTransition` imported from `react` instead of `useTransition`; a framework (Next.js).

## 2. React Compiler: memoization without `useMemo`/`memo`, and a skipped component (development build, no Next.js)

Command: `NODE_ENV=development node scripts/react-browser.mjs compiler`. Output: `out/2-compiler.txt` (compiler logger events, the compiled code, then the browser run).

`compiler-parents.jsx` has three parents. Each owns a counter state and renders `<Child label="..." />` with a constant prop; none uses `useMemo`, `useCallback` or `memo`. `Child` lives in `children.jsx`, which is not compiled, and logs every render. The script clicks each parent's button 3 times (3 parent re-renders each).

| Parent | Compiler logger (default options, `panicThreshold` not set) | Compiled output | `Child` renders after 3 parent updates |
|---|---|---|---|
| `CleanParent` (follows the Rules of React) | `CompileSuccess fn=CleanParent` | Rewritten with `_c(9)` from `react/compiler-runtime`; the `<Child label="child of CleanParent" />` element is created once and kept in cache slot `$[6]` | **1** (the mount only) |
| `RuleBreakingParent` (writes `renders.current` during render) | `CompileError line=18 reason="Cannot access refs during render"` (logged twice) | **Left as written**: no `_c`, no cache | **4** (mount + every parent update) |
| `RuleBreakingParentWithMemo` (same rule break; the child is `memo(Child)`, written by hand) | `CompileError line=31 reason="Cannot access refs during render"` (logged twice) | Left as written | **1** |

Reading: the compiler memoized the clean parent's output without any manual memoization, and skipped the parent that broke a Rule of React without failing the build; in the skipped parent only the hand-written `memo` kept the child from re-rendering. This shows that manual memoization can still matter where the compiler bails out; it cannot show whether the compiler covers "all" or "many" components of a real codebase.

Not run: `panicThreshold` (its default was kept; with the logger the skip is visible); `eslint-plugin-react-hooks`; React DevTools' "Memo ✨" badge; a production build; Next.js's `reactCompiler` option.

## 3. `next/link` passed to a `component` prop from a Server Component file (Next.js 16.5.2 App Router)

Pages, each a Server Component file with no `'use client'`: `<Button id="nav" component={Link} href="/<library>-target">` where `Button` is `@mui/material/Button` or Mantine's `Button` from `@mantine/core`. "Direct" imports `Link` from `next/link` (Mantine's guide); "wrapped" imports it from `components/client-link.tsx` (Material UI's fix, the control). The targets are `/mui-target` and `/mantine-target` (not `/target`), because each library's pages sit under their own root layout.

| Run | Command | Observed on these versions | Evidence |
|---|---|---|---|
| 3.1 build, all four pages | `npx next build` | **Failed, exit code 1**, while prerendering `/mantine-direct`: `Error: Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server". Or maybe you meant to call this function rather than return it.`, pointing at `{id: "nav", component: function i, href: ..., children: ...}`. | `out/3-build-1-all-pages.txt` |
| 3.2 build, Mantine direct page set aside | `npx next build` | **Failed, exit code 1**, while prerendering `/mui-direct`, with the same error (`{id: "nav", component: function i, href: ..., variant: ..., children: ...}`). | `out/3-build-2-mui-direct.txt` |
| 3.3 build, both direct pages set aside | `npx next build` | Passed, exit code 0; `/mui-wrapped`, `/mantine-wrapped` and both targets `○ (Static)`. | `out/3-build-3-wrapped-controls.txt` |
| 3.4 render | `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 34140`, then curl each wrapped page | Both **HTTP 200**, and the button is an anchor: Material UI `<a class="MuiButtonBase-root MuiButton-root ..." tabindex="0" id="nav" href="/mui-target">`; Mantine `<a style="--button-color:var(--mantine-color-white)" class="... mantine-Button-root ..." id="nav" href="/mantine-target">`. | `out/3-next-start-render.txt`, `out/3-next-start-log.txt` |
| 3.5 click | `node scripts/nav-click.mjs http://127.0.0.1:34140/<page> "#nav"` for each wrapped page | Both navigated to the target (`#target` text `MUI target` / `Mantine target`), the marker set on `window` before the click was still there (no full page load), and no request was made after the click (the target had been prefetched). Each page load logged one `Failed to load resource: ... 404` (URL not captured; the app has no favicon). | `out/3-click-mui-wrapped.txt`, `out/3-click-mantine-wrapped.txt` |

Source lines (`out/source-excerpts.txt`): both `@mui/material/Button/Button.js` and `@mantine/core`'s `Button.mjs` start with `'use client'`, so `Button` is a Client Component. `next/dist/client/app-dir/link.js` starts with `'use client'`, but next's webpack alias table (`dist/build/create-compiler-aliases.js`) maps `next/link` in the server-only layer to `link.react-server.js`, which has no `'use client'` and defines a plain `function LinkComponent(props)` that renders the client `./link`. The build error's `component: function i` fits that: a plain function, not a client reference. These builds used Turbopack, whose alias table is not in the JavaScript sources; that it applies the same mapping is an inference from the error, not confirmed.

Reading: in a Server Component file, `component={Link}` with `Link` from `next/link` failed the build for both libraries, and the `'use client'` re-export made both work, render an `<a href>` and navigate client-side.

Not run: the direct pages under `next dev` or as dynamic pages; a `'use client'` page passing `next/link` directly; Material UI's `Link` component or other polymorphic props.

## 4. Where `updateTag` may be called (`cacheComponents: true`, production server)

App: `cache-app/`. `app/data.ts` holds `getStamp()`, a `'use cache'` function with `cacheTag('stamp')` that returns the current ISO time plus a random suffix; the page `/` shows it as `#stamp`. Every call site wraps `updateTag('stamp')` in `try`/`catch` and logs `[lab] ...` with the outcome.

Commands: `npx next build cache-app` (passed, exit code 0; `/` is `○` with Revalidate 15m, `/render-call` is `◐`, `/api/bump` is `ƒ`: `out/4-build-cache-app.txt`), then `node node_modules/next/dist/bin/next start cache-app -H 127.0.0.1 -p 34141` (log `out/4-next-start-log.txt`, stderr `out/4-next-start-stderr.txt`) and `node scripts/update-tag-run.mjs http://127.0.0.1:34141` (`out/4-update-tag-run.txt`). Baseline: two GETs of `/` 1 s apart returned the same stamp.

| Case | Call site | Threw? (exact message) | Tagged data refreshed? |
|---|---|---|---|
| (a) | Server Action in `actions.ts` (`'use server'`), bound to `<form action>` in the Server Component page | No (`[lab] (a) form action: updateTag('stamp') returned without throwing`) | **Yes**: the page in the browser showed a new stamp after the POST, and the next two GETs of `/` returned it |
| (b) | Server Function from the same file, called from a Client Component's `onClick` with `await bumpDirect()`: not a form action, not inside `startTransition` | No (the page showed `(b) direct call from onClick: no throw`) | **Yes**, same evidence |
| (c) | The same, inside `startTransition(async () => ...)` | No (`(c) call inside startTransition: no throw`) | **Yes**, same evidence |
| (d) | Route Handler, `POST /api/bump` | **Yes**: `updateTag can only be called from within a Server Action. To invalidate cache tags in Route Handlers or other contexts, use revalidateTag instead. See more info here: https://nextjs.org/docs/app/api-reference/functions/updateTag` | No: the next two GETs returned the old stamp |
| (e) | Server Component render, at request time (`await connection()` inside `<Suspense>`, page `/render-call`, HTTP 200) | **Yes**: ``Route "/render-call": `updateTag("stamp")` can't be called during render. Call it from a Server Action or Route Handler instead.`` followed by `Learn more: https://nextjs.org/docs/messages/revalidate-in-use-cache` | No: the next two GETs returned the old stamp |

Source lines (`out/source-excerpts.txt`, `next/dist/server/web/spec-extension/revalidate.js`): `updateTag` throws its own message when there is no work store or the route is a Route Handler (`workStore.page.endsWith('/route')`); otherwise it calls the shared `revalidate()`, which throws for a call inside a `'use cache'` scope and for any call in the render phase. Nothing in it checks whether the Server Function was invoked from a form or a Transition; in this run (b) and (c) were sent as the same kind of request as (a) (`POST /`, HTTP 200).

Reading: on next 16.5.2, `updateTag` worked from a Server Function invoked by the client in all three ways and threw in a Route Handler and during a Server Component render. The render-time message suggests a Route Handler, where the call threw in case (d).

Not run: `updateTag` inside a `'use cache'` function, in Proxy (`proxy.ts`), inside `after()`, in `next dev`, and without `cacheComponents`.

## Cleanup done

Every server started by the lab was stopped by its process id: `next start` for run 3 (PID 31912 and its child 25504) and `next start cache-app` for run 4 (PID 672 and its child 18132). `next dev` was not run, so no `AGENTS.md` was generated. Deleted: `node_modules`, `.next`, `cache-app/.next`, `next-env.d.ts`, `cache-app/next-env.d.ts`, and the temporary HTML file of run 3.4. No browser was downloaded; Docker was not used. Before run 4, one stray `HEAD /api/bump` was sent by hand to check the server was up (HTTP 405, the handler only exports `POST`; it did not call `updateTag`). To rerun: `npm ci`, then the commands above (each `*-direct` page goes back to its `app/` path for runs 3.1 and 3.2).
