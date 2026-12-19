# Lab 2026-12-16: standalone Docker image, TanStack Query hydration, Mantine, fetch caching

One real run per claim, to give three how-tos real output for their "Verify" sections, plus one observation for a caching doc.
Every result below is an observation on the versions listed here, not a rule.

How-tos followed:
- `knowledge/nextjs/build-and-deployment/self-host-with-docker-standalone.md` (run A)
- `knowledge/react/data-fetching/prefetch-and-hydrate-tanstack-query.md` (run B)
- `knowledge/react/ui-libraries/set-up-mantine-in-the-app-router.md` (run C)

## Versions

Full list: `out/versions.txt`.

| Item | Version |
|---|---|
| OS (host) | Microsoft Windows 11 Pro, 10.0.26300.10251 |
| Node.js / npm (host) | 24.22.1 / 11.19.1 |
| Node.js / npm (in the image) | 24.13.0 / 11.6.2 |
| next | 16.5.2 (the build prints `Next.js 16.5.2 (Turbopack)`) |
| react, react-dom | 19.3.1 |
| @tanstack/react-query | 5.108.7 |
| @mantine/core, @mantine/hooks | 9.9.1 |
| postcss / postcss-preset-mantine / postcss-simple-vars | 8.5.35 / 1.18.0 / 7.0.1 |
| typescript / @types/react | 7.0.2 / 19.3.4 |
| Docker (client and server, Docker Desktop, linux/amd64) | 29.9.2 |
| Base image | `node:24.13.0-slim`, `node@sha256:4660b1ca8b28d6d1906fd644abe34b2ed81d15434d26d845ef0aced307cf4b6f` |
| Browser | Microsoft Edge, system install, headless, driven by playwright-core 1.66.0; reports itself as Chromium 159.0.4402.55 |

## Layout

| Path | What it is |
|---|---|
| `app/` | The lab app (App Router, TypeScript). `layout.tsx` is the Mantine layout of how-to C plus the `Providers` of how-to B. |
| `cache-app/` | A second, tiny app for run D2 with `cacheComponents: true`. It has no `package.json`; it is built with `npx next build cache-app` and uses the lab's `node_modules`. |
| `variants/` | Two pages that fail on purpose, set aside as `.txt` so the main build passes. |
| `Dockerfile` | The `with-docker` example's Dockerfile at tag v16.5.2 (taken from the saved copy `research/nextjs/build-and-deployment-2026-12-16/cache/e0d5da2f05dc.txt`), plus the two `ARG`/`ENV` lines of how-to step 5 for `NEXT_PUBLIC_LAB`. |
| `Dockerfile.nostatic` | The same file with the two `COPY` lines for `public` and `.next/static` commented out. |
| `.dockerignore` | The example's file at tag v16.5.2, plus three lab lines at the end (`cache-app/`, `scripts/`, `variants/`). |
| `scripts/upstream.mjs` | A Node http server on port 34111 that counts and logs each request (run D). |
| `scripts/browser.mjs` | Loads one page in headless Edge and prints the calls to `/api/counter` (run B). |
| `out/*.txt` | Real output of each command. Trimmed only of noise (download progress, npm notices, progress counters); the LAN address is replaced by `<lan-ip>`. |

Lab-only settings, not part of any how-to: `next.config.ts` sets `turbopack.root` and `outputFileTracingRoot` to the lab folder, because the lab sits inside a repository that has its own `pnpm-lock.yaml`. Without them the first build printed "Next.js inferred your workspace root, but it may not be correct" and chose the repository root (see the top of `out/C-dot-form-error.txt`).

## Commands

Setup (app written by hand, not with create-next-app):
```bash
npm install --save-exact next@16.5.2 react@19.3.1 react-dom@19.3.1 @tanstack/react-query@5 @mantine/core@9 @mantine/hooks@9
npm install --save-exact --save-dev typescript @types/react @types/react-dom @types/node postcss postcss-preset-mantine postcss-simple-vars playwright-core
```

Run A:
```bash
NEXT_PUBLIC_LAB=local-build-value npx next build
ls -a .next/standalone .next/standalone/.next
docker build --progress=plain --build-arg NEXT_PUBLIC_LAB=build-time-value -t kb-nextjs-lab-standalone:2026-12-16 .
docker build --progress=plain --build-arg NEXT_PUBLIC_LAB=build-time-value -f Dockerfile.nostatic -t kb-nextjs-lab-nostatic:2026-12-16 .
docker run -d -p 127.0.0.1:34120:3000 -e NEXT_PUBLIC_LAB=run-time-value -e LAB_SERVER_VALUE=run-time-server-value kb-nextjs-lab-standalone:2026-12-16
docker run -d -p 127.0.0.1:34121:3000 -e NEXT_PUBLIC_LAB=run-time-value -e LAB_SERVER_VALUE=run-time-server-value kb-nextjs-lab-nostatic:2026-12-16
docker exec <id> id
curl -i http://127.0.0.1:34120/            # and /lab.txt, /_next/static/chunks/<name>.css, <name>.js; the same on :34121
curl -s http://127.0.0.1:34120/env ; curl -s http://127.0.0.1:34120/api/env
MSYS_NO_PATHCONV=1 node scripts/browser.mjs http://127.0.0.1:34120 /env '#client-env'
```

Runs B, C (render) and D1, one server process:
```bash
node scripts/upstream.mjs &
PORT=34110 npx next start -p 34110 &
curl -s -i http://127.0.0.1:34110/posts ; curl -s -i http://127.0.0.1:34110/posts-dynamic
MSYS_NO_PATHCONV=1 node scripts/browser.mjs http://127.0.0.1:34110 /posts-dynamic
MSYS_NO_PATHCONV=1 node scripts/browser.mjs http://127.0.0.1:34110 /posts-stale0
MSYS_NO_PATHCONV=1 node scripts/browser.mjs http://127.0.0.1:34110 /posts
curl -s -i http://127.0.0.1:34110/mantine-flat
curl -s -i http://127.0.0.1:34110/fetch-default      # three times
```

Run C (errors): with `variants/mantine-dot.page.tsx.txt` placed at `app/mantine-dot/page.tsx`, `npx next build`; then `npx next dev -p 34110` and `curl http://127.0.0.1:34110/mantine-dot`. The same under `next dev` for `variants/mantine-flat-text.page.tsx.txt` at `app/mantine-flat-text/page.tsx`.

Run D2:
```bash
npx next build cache-app
npx next start cache-app -p 34110 &
curl -s -i http://127.0.0.1:34110/cached             # three times
curl -s -i http://127.0.0.1:34110/plain              # three times
```

## Results: claim → observed → evidence file

### A. Standalone output and container

| Claim | Observed on these versions | Evidence |
|---|---|---|
| `output: 'standalone'` builds; which bundler | Build passed; first line `▲ Next.js 16.5.2 (Turbopack)`. Route table: `/`, `/mantine-flat`, `/posts` static (○); `/api/counter`, `/api/env`, `/env`, `/fetch-default`, `/posts-dynamic`, `/posts-stale0` dynamic (ƒ). | `out/A-next-build.txt` |
| The standalone folder does not contain `public` and `.next/static` | `.next/standalone` held `.next`, `node_modules`, `package.json`, `server.js` (19 MB). `public`: not inside. `.next/static`: not inside. | `out/A-standalone-contents.txt` |
| The example's three-stage Dockerfile builds the image | Built with exit code 0 as written (plus the step 5 lines); `npm ci` path taken because of `package-lock.json`. Image size 386 MB. | `out/A-docker-build.txt` |
| The container serves the page and its static files | `GET /` 200 `text/html` (`x-nextjs-cache: HIT`); `GET /lab.txt` (from `public`) 200 with `Cache-Control: public, max-age=0`; a CSS and a JS file under `/_next/static/chunks/` 200 with `Cache-Control: public, max-age=31536000, immutable`. | `out/A-container-standalone.txt` |
| The container runs as the `node` user | `uid=1000(node) gid=1000(node) groups=1000(node)`; `/app/.next` is owned by `node`, `/app` itself by `root`. No env file in `/app`. | `out/A-container-standalone.txt` |
| Without the two `COPY` lines the assets return 404 | `GET /` still 200 (the HTML is in the standalone output); `/lab.txt` 404 (the HTML not-found page); the same CSS and JS URLs 404 `text/plain`. Nothing about it in the container log. | `out/A-container-nostatic.txt`, `out/A-docker-build-nostatic.txt` |
| A `NEXT_PUBLIC_` value is fixed at build time | Built with `build-time-value`, run with `-e NEXT_PUBLIC_LAB=run-time-value`: the client bundle contains `build-time-value` (1 file) and not `run-time-value` (0 files); the browser shows `build-time-value` after hydration. Server code showed `build-time-value` too (a dynamic Server Component and a Route Handler), although `echo $NEXT_PUBLIC_LAB` in the container prints `run-time-value`. | `out/A-env-vars.txt` |
| A server-only value read at request time comes from the run-time environment | `LAB_SERVER_VALUE` was absent at build and passed with `-e`: the dynamic page and the Route Handler both returned `run-time-server-value`; the string is in no file of the image. | `out/A-env-vars.txt` |

### B. TanStack Query prefetch and hydrate

`environmentManager`, `queryClient.query(...)` and `noop` all exist in 5.108.7: the how-to's code type-checked and built. `noop` was imported from `@tanstack/react-query`.

| Claim | Observed on these versions | Evidence |
|---|---|---|
| The server-rendered HTML already contains the data (page of step 3 as written) | Not in this lab. `/posts` was prerendered at build time (○ in the route table). The data source is a Route Handler of the same app, which is not running during `next build`, and `.catch(noop)` swallowed the failed fetch. HTML from curl: `status=pending data=NO-DATA`. In the browser the query then ran on the client (1 request from the browser). | `out/B-curl-html.txt` part 1, `out/B-browser-calls.txt` third block, `out/A-next-build.txt` |
| The same page with `await connection()` (rendered per request) | HTML from curl contains the data: `status=success data=counter-value-2`; `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`. One data-source call per curl. | `out/B-curl-html.txt` part 2 |
| No client request after load with the default `staleTime` above 0 (60 s in the provider) | One page load in the browser: the data source was called 1 time (the server prefetch); requests from the browser to `/api/counter`: 0. | `out/B-browser-calls.txt` first block |
| With `staleTime: 0` the query refetches right after load | One page load: the data source was called 2 times (server prefetch, then 1 `fetch` from the browser). This route prefetches with `prefetchQuery` instead of `query`. | `out/B-browser-calls.txt` second block |
| Each call is logged by the data source | 6 log lines: 4 from Node (2 curls, 2 server prefetches), 2 from the browser. | `out/B-D1-next-start-log.txt` |

### C. Mantine

| Claim | Observed on these versions | Evidence |
|---|---|---|
| The setup of steps 2 to 5 renders Mantine components | `/mantine-flat` 200 with the trigger button in the HTML; the home page's `Button` has `class="... mantine-Button-root ..."`; `<html data-mantine-color-scheme="light">`; the page's stylesheet contains Mantine's rules. No `'use client'` in any page file. | `out/C-mantine-render.txt` |
| Flat form (`PopoverTarget`) in a Server Component file: no error | No error when the target's child is an element (`<button>`). | `out/C-mantine-render.txt` |
| The how-to's Verify 1 code as written (`<PopoverTarget>Trigger</PopoverTarget>`, bare text child) | HTTP 500 under `next dev`: `Error: Popover.Target component children should be an element or a component that accepts ref. Fragments, strings, numbers and other primitive values are not supported`. | `out/C-flat-form-text-child-error.txt` |
| Dot form (`Popover.Target`) in a Server Component file throws | `next build` failed (exit code 1) while prerendering: `Error occurred prerendering page "/mantine-dot"` / `Error: Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: undefined.` Under `next dev` the request returned 500 with the same error, followed by "You likely forgot to export your component from the file it's defined in, or you might have mixed up default and named imports." | `out/C-dot-form-error.txt` |

### D. `fetch` in a Server Component, with and without Cache Components

| Run | Config | Observed on these versions | Evidence |
|---|---|---|---|
| D1 | `next.config.ts`: `output: 'standalone'` (plus the two lab-only root settings); no `cacheComponents`. Page: `await connection()` then `await fetch(upstream)` with no options. | 3 page requests → 3 upstream hits (`upstream-hit=3`, `4`, `5`). | `out/D1-fetch-default.txt` |
| D2 `/cached` | `cache-app/next.config.ts`: `cacheComponents: true`. Page: `<Suspense>` around a component that awaits `connection()` and then calls a function whose first statement is `'use cache'` and that does the `fetch`. | Built without error (route shown as ◐ Partial Prerender; no upstream hit during the build). 3 page requests → 1 upstream hit (`upstream-hit=6` three times). | `out/D2-build.txt`, `out/D2-use-cache.txt` |
| D2 `/plain` (control) | Same config; the `fetch` is not inside a `'use cache'` function. | 3 page requests → 3 upstream hits (`7`, `8`, `9`). | `out/D2-use-cache.txt` |

The build and `next start` with `cacheComponents: true` both printed a warning, not an error: "`cacheComponents` is enabled without a corresponding `partialPrefetching` option. Set `partialPrefetching` to either `true` or `false`." The lab did not set it.

## Where a how-to's step did not work as written

1. **`prefetch-and-hydrate-tanstack-query.md`, step 3 and "End state".** The page as written has nothing that makes it render per request, so Next.js 16.5.2 prerendered `/posts` at build time. The prefetch ran during `next build`, failed because the lab's data source is the app's own Route Handler, and `.catch(noop)` hid the failure: the HTML had no data and the browser fetched it. With `await connection()` added before the prefetch, the end state held. (Not run: a data source that is reachable during the build.)
2. **`set-up-mantine-in-the-app-router.md`, Verify 1.** The example passes bare text to `PopoverTarget` and is labelled "No error"; it returned HTTP 500 with `Popover.Target component children should be an element or a component that accepts ref. Fragments, strings, numbers and other primitive values are not supported`. With `<button>Trigger</button>` as the child it rendered.
3. **`set-up-mantine-in-the-app-router.md`, Verify 2.** Not a disagreement, an addition: the error text of the dot form does not mention Server Components or compound components (`Element type is invalid ... but got: undefined`), and it fails `next build` when the page is prerendered.
4. **`self-host-with-docker-standalone.md`.** Every step worked as written. Additions seen in the lab: `next start` on a build with `output: 'standalone'` prints `⚠ "next start" does not work with "output: standalone" configuration. Use "node .next/standalone/server.js" instead.` (the server still answered); and `NEXT_PUBLIC_` values read in server code were the build-time value as well.

## Not run, and deviations

- The app was created by hand, with npm; `yarn create next-app --typescript` and the `yarn add` commands of the Mantine how-to were not run.
- TanStack how-to step 6 (streaming without `await`, `useSuspenseQuery`) and the Verify rows 2 to 4 were not run.
- Docker how-to: the "same output without Docker" `cp` commands, `PORT`/`HOSTNAME` overrides, the optional build cache mount and the Alpine row were not run.
- The dot-form page was checked at build time and under `next dev`; the text-child page under `next dev` only.
- D1: one page request right after restarting the upstream returned 500 (`ECONNREFUSED`, the upstream was not listening yet); it is noted in `out/D1-fetch-default.txt` and is not part of the three counted requests.
- `next dev` wrote an `AGENTS.md` into the lab folder ("Generated AGENTS.md for AI agents"); it was deleted with the other generated files.

## Cleanup done

Containers removed by id; images `kb-nextjs-lab-standalone:2026-12-16`, `kb-nextjs-lab-nostatic:2026-12-16` and the pulled `node:24.13.0-slim` removed; the build-cache records created by these two builds pruned one by one with `docker buildx prune --filter id=<id>`; `node_modules`, `.next`, `cache-app/.next`, `next-env.d.ts` and the generated `AGENTS.md` deleted. No browser was downloaded. To rerun: `npm ci`, then the commands above.
