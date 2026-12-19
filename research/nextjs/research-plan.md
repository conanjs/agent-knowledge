# Research plan: Next.js, React and their ecosystem in the knowledge base

Status: **done 2026-12-16** (outcome in section 8) · Written 2026-12-16 · V asked on 2026-12-16 for this topic to be researched end to end; that request is the approval of each run's `plan.md` as long as it stays inside this plan (sections 1 to 5).

This plan covers two topics, `knowledge/nextjs/` and `knowledge/react/`. The React runs live in `research/react/`, the Next.js runs next to this file.

## 1. Goal and scope

Explain how the Active LTS (long-term support) line of Next.js and the React version it runs on work, and how the libraries around them (UI, state, fetching) fit, then turn that into typed docs, a learning path and numbered best practices.

| In scope | Out of scope |
|---|---|
| Next.js 16 App Router: rendering model, Server and Client Components, routing, data fetching, the caching layers, Server Actions/Functions, `proxy` (the former middleware), build, deployment, upgrade notes | The Pages Router beyond what the upgrade notes need; Vercel-only product features |
| React 19: render and commit, hooks, effects, Suspense and transitions, Actions, the React Compiler, upgrade notes | React Native; class-component APIs beyond a mention |
| UI library families: headless primitives, copy-in component sets, full component suites, utility CSS, and when each fits | A catalog of every component of every library |
| State: built-in state and context, Redux Toolkit, Zustand, Jotai, MobX, XState; when server state does not belong in a store | Library tutorials |
| Fetching and caching libraries: TanStack Query, SWR, RTK Query, Apollo Client, and how each meets the Next.js cache | GraphQL server design |

Already in the knowledge base, linked and not repeated: `knowledge/react-hook-form/` (forms), `knowledge/javascript/` (the language and the browser platform), `knowledge/js-runtime/` (Node.js and V8), `knowledge/web-apis/` (HTTP API design), `knowledge/security/` (token storage, cookies), `knowledge/product-tours/` (a React/Next.js integration example).

## 2. Versions (official release pages, read 2026-12-16)

| Product | Version | Source |
|---|---|---|
| Next.js | 16.x is the Active LTS line (released 2025-10-21); latest 16.5.2 (npm, published 2026-12-15). 15.x is Maintenance LTS, with security releases through 2027-01-31 | `https://nextjs.org/support-policy`; npm dist-tag `latest` |
| React | 19.3.1 (npm `latest`, published 2026-10-14); `next@16.5.2` declares the peer range `^18.2.0 \|\| ^19.0.0` | npm registry |
| Node.js floor of `next@16.5.2` | `>=20.9.0` (`engines`) | npm registry |
| TypeScript | 7.0.2 | npm dist-tag `latest` |
| Tailwind CSS | 4.3.5 | npm |
| `radix-ui` 1.8.4 · `@base-ui/react` 1.9.0 · `react-aria-components` 1.23.0 · `@headlessui/react` 2.2.10 · `shadcn` (CLI) 4.24.1 · `@mui/material` 9.6.0 · `@mantine/core` 9.9.1 · `antd`, `@chakra-ui/react`: the worker reads the current major | npm |
| `@reduxjs/toolkit` 2.16.0 · `react-redux` 9.3.1 · `zustand` 5.1.0 · `jotai` 3.1.0 · `mobx` 7.1.8 · `mobx-react-lite` 5.1.4 · `xstate` 5.33.5 · `@xstate/react` 6.1.0 | npm |
| `@tanstack/react-query` 5.108.7 · `swr` 2.5.1 · `@apollo/client` 4.3.11 | npm |

Each run's workers confirm the version a page describes; a doc's `applies-to` lists what its sources describe.

## 3. Target layout

```
knowledge/react/
├── index.md · learning-path.md · best-practices.md
├── core/                      rendering, hooks, effects, Suspense, Actions, compiler, upgrade
├── state-management/          built-in state and context, the stores, server state
├── data-fetching/             TanStack Query, SWR, RTK Query, Apollo Client, with Next.js
└── ui-libraries/              the four families and when each fits
knowledge/nextjs/
├── index.md · learning-path.md · best-practices.md · versions-and-upgrade.md
├── rendering-and-routing/     App Router, Server and Client Components, streaming, navigation
├── data-and-caching/          fetching, caching layers, revalidation, Server Functions
└── build-and-deployment/      proxy, Turbopack, output modes, self-hosting, upgrade to 16
```

Each subtopic holds one deep dive (`deep-dive/v1`, `ranked-sources: true`) and the typed docs synthesized from it (two to four per subtopic). Subtopics are one level deep.

## 4. Runs

Each run uses the `research-orchestrator` agent, `MODE: full-verified`, `CAP` 4 sources per profile, `REPO` = this worktree.

| # | Run folder | Doc `topic:` | Question |
|---|---|---|---|
| R1 | `research/react/core-2026-12-16` | `react/core` | How does React 19 render and update: components and purity, render and commit, state as a snapshot, the Rules of Hooks, effects, Suspense and transitions, `use`, Actions (`useActionState`, `useOptimistic`), the React Compiler; what changed from 18 to 19 |
| R2 | `research/react/state-management-2026-12-16` | `react/state-management` | Which state belongs where: local state, lifted state, context and its re-render cost, `useSyncExternalStore`; how Redux Toolkit, Zustand, Jotai, MobX and XState model state; why server state is not store state; stores with Server Components |
| R3 | `research/react/data-fetching-2026-12-16` | `react/data-fetching` | How TanStack Query, SWR, RTK Query and Apollo Client cache and revalidate, and how each works with the Next.js App Router (prefetch and hydration, streaming, the server cache) |
| R4 | `research/react/ui-libraries-2026-12-16` | `react/ui-libraries` | The four UI families (headless primitives, copy-in component sets, full suites, utility CSS), how each is built and styled, Server Component compatibility, and when each fits |
| R5 | `research/nextjs/rendering-and-routing-2026-12-16` | `nextjs/rendering-and-routing` | How the Next.js 16 App Router renders a route: Server and Client Components and the `'use client'` boundary, layouts and pages, static and dynamic rendering, streaming, Cache Components and prerendering, navigation and prefetching |
| R6 | `research/nextjs/data-and-caching-2026-12-16` | `nextjs/data-and-caching` | How Next.js 16 fetches, caches and revalidates: `fetch` on the server, `use cache`, `cacheLife`, `cacheTag`, `revalidateTag`, `updateTag`, `revalidatePath`, request memoization, the client router cache; Server Functions and their security |
| R7 | `research/nextjs/build-and-deployment-2026-12-16` | `nextjs/build-and-deployment` | How a Next.js 16 app is built and run: `proxy` (the former middleware) and its runtime, Turbopack, output modes (Node.js server, standalone, static export), self-hosting (cache handlers, several instances), and the 15 → 16 upgrade |

Profiles follow the pipeline's four: `taxonomy` (the official names), `ground-truth` (what the official docs and source say), `practitioner` (what maintainers and engineering teams report doing), `pitfall` (false beliefs, their harm, what to do instead).

Seed candidates (not yet fetched; workers confirm each): `react.dev/learn`, `react.dev/reference`, `react.dev/blog` (R1); `react.dev/learn/managing-state`, `redux.js.org`, `redux-toolkit.js.org`, `zustand.docs.pmnd.rs`, `jotai.org`, `mobx.js.org`, `stately.ai/docs` (R2); `tanstack.com/query/latest`, `swr.vercel.app`, `redux-toolkit.js.org/rtk-query`, `apollographql.com/docs/react` (R3); `radix-ui.com`, `base-ui.com`, `react-spectrum.adobe.com/react-aria`, `ui.shadcn.com`, `mui.com`, `mantine.dev`, `tailwindcss.com/docs` (R4); `nextjs.org/docs/app`, `nextjs.org/blog`, `github.com/vercel/next.js` (R5 to R7).

Misconceptions to target: "`useEffect` is for fetching and deriving state", "memoize everything" (R1); "context is a state manager", "every app needs a global store", "put API data in the store" (R2); "Next.js caching makes a client cache unnecessary" and the reverse, "`staleTime: 0` is always right" (R3); "copy-in components need no maintenance", "a full suite works unchanged in Server Components" (R4); "`'use client'` means client-only rendering", "Server Components replace SSR" (R5); "`fetch` is cached by default", "Server Actions are private endpoints" (R6); "middleware is the place for authorization", "static export supports every feature" (R7).

## 5. Phases

| Phase | What | Gate |
|---|---|---|
| 1 | Scaffold the two topic indexes and seven subtopic indexes; two rows in `knowledge/index.md` | validator green |
| 2 | Each orchestrator writes its `plan.md`; the caller checks it against this plan, then restarts it with `APPROVED: yes`. Runs go in two waves (R1 to R4, R5 to R7) because other sessions fetch sources at the same time | judge verdict per run |
| 3 | Promote each deep dive to its subtopic; synthesize typed docs | validator green |
| 4 | Topic-level docs: `learning-path.md`, `best-practices.md` (numbered, each with evidence) for both topics, `nextjs/versions-and-upgrade.md` | — |
| 5 | A small lab (one run per claim) only where the docs leave a behaviour open; versions recorded, leftovers removed | — |
| 6 | `review-knowledge-doc` skill, `pnpm run verify-before-commit`, local commit | V decides on push and PR |

## 6. Token estimate

| Part | Arithmetic | Tokens |
|---|---|---|
| One run (measured on the software-roles runs: 0.64M to 1.06M) | about 0.85M | 0.85M |
| Seven runs | 7 × 0.85M | about 6.0M |
| Synthesis and topic docs | 7 × about 0.2M + 0.4M | about 1.8M |
| **Total** | | **about 7.8M** |

## 7. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Docs sites are "living" and describe the newest minor | A claim may be newer than 16.5.2 | `applies-to` names the version the page shows; lab runs record exact versions |
| Rate limits (eight sibling sessions fetch too) | Fetch failures | Two waves; workers back off rather than retry hard |
| Library docs are rendered client-side | `fetch-source.mjs` saves little text | Workers fall back to the docs' GitHub source (Rank 1 by the project's-own-repository rule) |
| 80-claim cap per deep dive | Breadth runs (R2 to R4) cover each library thinly | Typed docs state what is not covered; gaps go to the tracker |

## 8. Outcome (2026-12-16)

Status: **done 2026-12-16**. All seven runs finished `full-verified` with a final PASS; each deep dive is `status: verified` in `knowledge/`, synthesized into 31 typed docs in the subtopics plus `nextjs/versions-and-upgrade.md`, and each topic has a `learning-path.md` and a `best-practices.md` (40 practices each, `RB-1` to `RB-40` and `XB-1` to `XB-40`). CAP was raised to 6 or 7 sources for the ground-truth profile of every run (section 4 said 4), because each plan's ground-truth seeds already exceeded 4. Each run's `report.md` holds its verdicts, tokens, proposed source-rank rules and the edits made after the judge's PASS.

| Run | Judge rounds | Final score | Agent tokens (run, incl. orchestrator) | Typed docs |
|---|---|---|---|---|
| R1 react/core | FAIL, PASS | 5.0 | 961,500 | 6 |
| R2 react/state-management | PASS | 4.5 | 711,344 | 3 (the "choose a state approach" how-to skipped: no sourced steps) |
| R3 react/data-fetching | FAIL, PASS | 4.75 | 947,013 | 4 |
| R4 react/ui-libraries | FAIL, FAIL, PASS | 4.5 | 1,026,273 | 4 |
| R5 nextjs/rendering-and-routing | FAIL, PASS | 4.5 | 947,828 | 4 |
| R6 nextjs/data-and-caching | FAIL, PASS | 4.5 | 956,382 | 6 |
| R7 nextjs/build-and-deployment | PASS | 4.5 | 758,993 | 4, plus `nextjs/versions-and-upgrade.md` |

Tokens of the agents started by the session (the session's own use not included): research runs 6,309,333; the seven plan steps 334,913; syntheses 1,759,010; topic-level docs 594,302; lab and recording its results 294,394; pre-commit review 307,053; 9,599,005 in all (the estimate was about 7.8M; the plan did not budget the plan steps, the lab or the review).

Lab: `research/nextjs/lab-2026-12-16/` (Next.js 16.5.2, React 19.3.1, @tanstack/react-query 5.108.7, @mantine/core 9.9.1, Node.js 24.22.1 on Windows 11 and 24.13.0 in `node:24.13.0-slim`, Docker 29.9.2) ran the three how-tos once and one caching observation. It changed two how-tos: the TanStack Query prefetch page has to render per request (as written it was prerendered at build time and `.catch(noop)` hid the failed prefetch), and Mantine's `PopoverTarget` needs an element child (a bare-text child returned HTTP 500).

Open at the end, carried to the tracker: the source-rank rules the runs proposed (V decides); five open conflicts between official pages (`⚖️` in the docs); the gaps each `learning-path.md` lists; the claims the synthesis added from saved pages beyond the judged deep dives (sampled in the pre-commit review, not judged); the `sources.json` write race in `fetch-source.mjs`.

## 9. Follow-up runs for the gaps (T-33hcp5, 2026-12-16)

V asked on 2026-12-16, in chat, for the gaps named in tracker item T-33hcp5 to be covered and checked with a quick lab. That request is the approval of each run's `plan.md` below, as long as it stays inside this section. Versions as in section 2.

| Run | Doc topic | Question | Profiles, CAP |
|---|---|---|---|
| R8 `research/react/refs-hooks-and-hydration-2026-12-16` | `react/core` | Refs and DOM access (`useRef`, `ref` as a prop in 19, ref callbacks with cleanup, `useImperativeHandle`); custom Hooks; hydration and streaming server rendering (`hydrateRoot`, `renderToReadableStream`, mismatches, `suppressHydrationWarning`, the 19.2 resume APIs) | all four, 4 |
| R9 `research/nextjs/metadata-and-assets-2026-12-16` | `nextjs/metadata-and-assets` (new subtopic) | The Metadata API (`metadata`, `generateMetadata`, streaming metadata) and the metadata files (`sitemap`, `robots`, `opengraph-image`, `icon`); `next/image` and its 16 defaults; `next/font` | all four, 4 |
| R10 `research/nextjs/client-cache-connection-and-i18n-2026-12-16` | `nextjs/rendering-and-routing` | The `staleTimes` defaults and the Client Cache settings; `connection()`; whether an uncached read outside `<Suspense>` fails `next build`; the Internationalization guide (locale segment, detection in `proxy`, dictionaries) | ground-truth and pitfall, 4 |
| R11 `research/react/rtk-query-with-app-router-2026-12-16` | `react/data-fetching` | RTK Query and Redux Toolkit with the Next.js App Router: a store per request, where RTK Query fits next to Server Components | ground-truth and pitfall, 4 |
| R12 `research/react/primitives-in-server-components-2026-12-16` | `react/ui-libraries` | Radix Primitives, Base UI, React Aria Components and Headless UI in Server Components: which parts need `'use client'`, what can render on the server | ground-truth and pitfall, 4 |

Phases as in section 5: plan, check plan, approved run, synthesis into typed docs, one quick lab for the claims no page settles (one run per claim, leftovers removed), learning paths and best practices updated, review, `verify-before-commit`, local commit. Token estimate: about 0.9M for each of R8 and R9 and about 0.5M for each of R10 to R12, so about 3.3M with synthesis and lab.

### 9.1 Outcome of the follow-up runs (2026-12-16)

| Run | Judge | Score | Workers + judges (tokens) | Typed docs |
|---|---|---|---|---|
| R8 refs, custom Hooks, hydration | PASS, round 1 | 4.5 | 421,168 | `react/core/`: refs-and-dom-access, custom-hooks, hydration-and-streaming-ssr, server-rendering-apis-reference |
| R9 metadata and assets | PASS, round 2 | 4.5 | 691,827 | `nextjs/metadata-and-assets/` (new subtopic): metadata-api-and-files, images-and-fonts, metadata-images-and-fonts-reference |
| R10 Client Cache, `connection()`, i18n | PASS, round 2 | 4.75 | 519,424 | `nextjs/rendering-and-routing/`: client-cache-and-request-time-data, internationalize-routes (how-to) |
| R11 RTK Query with the App Router | PASS, round 1 | 4.5 | 267,954 | `react/data-fetching/`: rtk-query-with-nextjs-app-router |
| R12 primitives in Server Components | FAIL, round 3; PASS 4.5 in a fourth round on 2026-12-16 (T-qdsmdr) | — | 656,480 (+ judge round 4: 155,776) | `react/ui-libraries/`: primitives-in-server-components (only the claims the judge accepted; the deep dive's three ⚠️ claims were fixed from the saved pages and it is now `verified`) |

- **Deviation:** R9's ground-truth cap raised from 4 to 6 (its four seeds filled the cap and left no room for the metadata-file pages).
- **Lab** (`research/nextjs/lab-gaps-2026-12-16/`, one run per claim, leftovers removed): with Cache Components, `await cookies()` outside `<Suspense>` fails `next build` (exit 1) while `next dev` serves 200; React 19.3.1 reports a text hydration mismatch as an uncaught error (or through `onRecoverableError` when given); a ref callback without cleanup is called with `null` on unmount; `react-aria-components` 1.23.0 imported from a Server Component file fails `next build`, Radix, Base UI and Headless UI build and render; static `metadata` lands in `<head>`, a slow `generateMetadata` in `<body>` for browsers and Googlebot; `sharp` 0.35.6 is installed with `next` as an optional dependency.
- **Best practices added:** `RB-41` to `RB-52`, `XB-41` to `XB-52`. Both learning paths point their former gaps to the new docs.
- **Review:** about 380 claims sampled against the saved pages and lab output; 13 React and about 15 Next.js findings fixed (overstated practices, a lab run stated as a rule, `io()` advice reversed from the page, abbreviations, reference titles).
- **Agent tokens:** plan steps 289,523; run orchestrators 809,209; workers and judges 2,556,853; syntheses 1,065,531; lab 113,901; recording the lab 199,747; learning paths and practices 310,274; review 542,685; total about 5.89M against the estimate of 3.3M (the estimate left out the orchestrators, recording and review).
- **Proposed rank rules, not added:** `nextjs.org/blog/` Rank 1 (R10; the data-and-caching run advised against), `raw.githubusercontent.com/vercel/next.js/` Rank 1 (R9), `headlessui.com/` Rank 1 and the npm-scope rules `unpkg.com/@radix-ui/`, `unpkg.com/@base-ui/`, `unpkg.com/@headlessui/` Rank 1 (R12).
