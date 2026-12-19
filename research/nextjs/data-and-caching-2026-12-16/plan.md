# Plan: Next.js 16 data fetching, caching, revalidation and Server Functions

Run: `research/nextjs/data-and-caching-2026-12-16` · requested 2026-12-16 · status: awaiting V's approval

## Question

How does Next.js 16 (the Active LTS line; latest 16.5.2) with React 19.3 fetch, cache and revalidate data in the App Router, and how do Server Functions (Server Actions) mutate data safely? The doc must answer:

- how a Server Component fetches data (`fetch`, an ORM or database call), parallel versus sequential fetching, and preloading;
- which caching layers exist in 16, who owns each (React or Next.js, server or client), and what each one keys and stores: request memoization / React `cache`, the `use cache` directive with `cacheLife` and `cacheTag`, the older fetch Data Cache options and `unstable_cache` (and their status in 16), the Full Route Cache / prerendered shell, the client Router Cache;
- the defaults in 16 (is `fetch` cached by default?), and how they changed from 14 to 15 to 16;
- revalidation: time-based, `revalidateTag` and its profile argument, `updateTag`, `revalidatePath`, `refresh`, and where each may be called;
- Server Functions / Server Actions: `'use server'`, how they are called (forms, `formAction`, event handlers), `useActionState`, revalidating and redirecting after a mutation, and their security model (public HTTP endpoints, action ids, input validation, authorization, closures and encrypted bound values, allowed origins).

## Sub-questions per profile

- **taxonomy** — The exact names Next.js 16 and React 19.3 use for every mechanism above, and for each: the owner (React or Next.js; server or client), its scope (one request, across requests and deployments, one browser session), and its status in 16 (stable, current default, "previous model", deprecated, `unstable_`). Must settle: "Server Function" versus "Server Action" (React's and Next.js's terms); "Cache Components" and the `cacheComponents` config flag; the `use cache` variants the docs list; `cacheLife` profiles and their fields; "Data Cache", "Full Route Cache", "Router Cache", "Request Memoization" — whether the 16 docs still use these names or call them the previous caching model; "prerendered/static shell" and "Partial Prerendering"; "Request-time APIs" / dynamic APIs (`cookies`, `headers`, `searchParams`, `connection`).
- **ground-truth** — The mechanism and the exact values, from Rank 1 sources (nextjs.org docs and API reference, the docs' Markdown in `vercel/next.js`, react.dev): what `fetch` does by default in 16 with and without `cacheComponents`; the fetch options (`cache`, `next.revalidate`, `next.tags`) and segment config that still apply; what forms the `use cache` cache key (build id, function id, serializable arguments, closed-over values), where the directive may go (file, component, function), what it may not read (request-time APIs) and what the docs say to do instead; `cacheLife` preset profiles with their `stale`/`revalidate`/`expire` values and custom profiles; `cacheTag` limits; the signatures and allowed call sites of `revalidateTag(tag, profile)`, `updateTag`, `revalidatePath(path, type)`, `refresh`; React `cache` scope (one server request, Server Components only); parallel fetching with `Promise.all` and the preload pattern; the client Router Cache and `staleTimes`; how a Server Function is defined and called, `useActionState` and `useFormStatus` signatures, progressive enhancement without JavaScript; what react.dev says Server Functions are and are not for. Likely also the 15 and 16 upgrade guides (`/docs/app/guides/upgrading/version-15`, `version-16`) for the change of defaults.
- **practitioner** — How the Next.js team and recognised practitioners say to use these in real apps: the data-security guide (Data Access Layer, DTOs, `server-only`, the taint APIs, checking auth inside every Server Function), the "How to Think About Security in Next.js" post (actions as public endpoints, unguessable but not secret ids, dead-code elimination of unused actions, closure encryption and `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, POST-only and Origin/Host checks, `serverActions.allowedOrigins`), the Next.js 16 release post (Cache Components, the new caching APIs), input validation with a schema before use, tag naming and invalidation granularity, choosing between `use cache`, React `cache` and no cache, avoiding request waterfalls. Rank 1–4; release posts and the official blog count as Rank 1 or 2 per the classifier.
- **pitfall** — For each misconception below, the source that refutes it, what holds instead, and the harm of acting on it (what breaks, for whom, how badly), and for practices the alternative:
  1. "`fetch` is cached by default in Next.js" — true in 14; state exactly what 15 and 16 do, with and without `cacheComponents`.
  2. "Server Actions are private functions, not endpoints."
  3. "`revalidatePath`/`revalidateTag` refresh the data in the current response" — what `revalidateTag` with a profile (stale-while-revalidate) does, what `updateTag` (read-your-own-writes) and `refresh` do instead.
  4. "`use cache` and `'use server'` are the same kind of thing."
  5. "Server Actions are a good way to fetch data" — what the docs say (POST, sequential dispatch, no caching) and what to use instead.

  Also, when a Rank 1–4 source names it: calling `revalidateTag` without the profile argument in 16; `updateTag` outside a Server Action; reading `cookies()`/`headers()` inside `use cache`; non-serializable arguments to a cached function; per-user data in a shared cache; stale client Router Cache after a mutation; closures capturing secrets; closure encryption keys differing across self-hosted instances; relying on `proxy` alone for authorization (one line, link to the build-and-deployment sibling).

## Out of scope

- Rendering and routing mechanics (Server/Client Component boundaries, streaming and Suspense, layouts, navigation, Partial Prerendering internals beyond what the cache needs): sibling run `nextjs/rendering-and-routing`.
- `proxy`, build output, self-hosting and custom cache handlers (`cacheHandler`/`cacheHandlers` config), Vercel platform caching: sibling run `nextjs/build-and-deployment`; this doc names cache handlers only where a caching fact needs it.
- Client fetching and caching libraries (TanStack Query, SWR, RTK Query): sibling run `react/data-fetching`.
- React's own hooks beyond their Next.js use (`useActionState`, `useOptimistic`, `useTransition` in general): `react/core`.
- Route Handlers beyond one line on how they cache; the Pages Router (`getStaticProps`, Pages ISR); the Edge runtime.
- General HTTP, cookie and token security; form validation libraries.

### Already in `knowledge/` (link, do not repeat)

- `knowledge/javascript/browser/network-requests-in-depth.md` — the browser `fetch` `cache` option (`default`, `no-store`, `force-cache`…), whose names Next.js reuses on the server with its own meaning.
- `knowledge/performance/optimization/caching.md` — hit ratio, eviction, cache-aside and invalidation in general.
- `knowledge/performance/overload-and-coalescing.md` — request coalescing and stale-while-revalidate in general (the idea behind request memoization and `revalidateTag` profiles).
- `knowledge/javascript/best-practices/browser-component-frameworks.md` — React Server Components and `'use client'` practices.
- `knowledge/security/jwt-storage-and-revocation-deep-dive.md` — cookies, CSRF and backend-for-frontend, for the Server Action security section.
- `knowledge/web-apis/http-error-mapping.md` — HTTP status codes for errors returned from mutations.
- `knowledge/react-hook-form/validation-modes.md` — client-side form validation next to Server Action validation.
- Sibling subtopics (empty today, linked as indexes): `knowledge/nextjs/rendering-and-routing/index.md`, `knowledge/nextjs/build-and-deployment/index.md`, `knowledge/react/data-fetching/index.md`, `knowledge/react/core/index.md`.

## Doc

- `topic: nextjs/data-and-caching` (folder exists, empty index); `schema: deep-dive/v1`; `applies-to`: Next.js 16.x (16.5.x docs) and React 19.3, as the sources state them.
- `MODE: full-verified`; `CAP: 4` sources per profile.
- At most 80 ✅ claims. The scope is wide, so the claims go first to: the layer map and the 16 defaults, the revalidation APIs and where each may run, the Server Function security rules, then the worked examples. Points that do not fit are listed in the report, not dropped silently.
- Probes: none planned. The available runtimes (`node24`, `python3`, `c`, `tsc`) cannot run a Next.js server without installing it in the lab, so every claim rests on saved pages.

## Seeds (workers confirm each)

| Profile | Seeds |
|---|---|
| taxonomy | https://nextjs.org/docs/app/guides/caching |
| ground-truth | https://nextjs.org/docs/app/getting-started/fetching-data ; https://nextjs.org/docs/app/getting-started/caching-and-revalidating ; https://nextjs.org/docs/app/api-reference/directives/use-cache ; https://nextjs.org/docs/app/getting-started/updating-data ; https://react.dev/reference/rsc/server-functions |
| practitioner | https://nextjs.org/docs/app/guides/data-security ; https://nextjs.org/blog/next-16 ; https://nextjs.org/blog/security-nextjs-server-components-actions |
| pitfall | https://nextjs.org/docs/app/api-reference/functions/revalidateTag |

Fallback for a page that saves badly: its Markdown source under `github.com/vercel/next.js/tree/canary/docs` (Rank 1). Ground-truth has five seeds and a cap of 4: the worker keeps the four that carry the most facts and saves the fifth only if a fact needs it.

Rate limits: eight other sessions fetch at the same time; workers back off on a rate-limit response instead of retrying hard.

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers × ~135k (cap 4) | ~540k |
| Judge round 1: ~80 claims × ~2.6k | ~210k |
| Orchestrator (passages, writing, scripts) | ~200k |
| **Expected total (one judge round)** | **~950k** |
| Worst case (2 patch rounds, 3 judge rounds) | ~1.4M |
