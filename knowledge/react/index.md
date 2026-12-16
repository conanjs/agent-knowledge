---
schema: topic-index/v1
kind: topic
topic: react
last-updated: 2026-12-16
---

# React

React 19 (19.0 to 19.3) on the web and the libraries around it, written from the official documentation of React and of each library as read on 2026-12-16, with two small probes run on Node.js 24.22.1 and two how-tos run in a lab on Next.js 16.5.2 (`research/nextjs/lab-2026-12-16/`): how rendering, state, Effects, Suspense, Transitions, Actions and the React Compiler work; where a piece of state belongs and how five stores (Redux Toolkit, Zustand 5, Jotai 3, MobX 7, XState 5) differ; what a client cache of server data does in TanStack Query 5, SWR 2, RTK Query and Apollo Client 4; four families of UI libraries and their styling; and what each of these needs when the Next.js App Router also renders the app on a server. Start with `learning-path.md`, which gives a reading order, maps the sections of react.dev and each library to these docs, and shows what is not covered yet (among them refs, custom Hooks, most of `react-dom`, streaming server rendering and hydration, and testing). Not covered here: Server Components and Server Functions themselves and the Next.js caches (see `nextjs/`), forms (see `react-hook-form/`), React Native, and the JavaScript language and its runtimes (see `javascript/` and `js-runtime/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | Nine reading stages, a map of react.dev's Learn chapters and Reference groups and of each library to these docs, and what is not covered yet | verified |
| [best-practices.md](best-practices.md) | reference | Forty practices (`RB-1` to `RB-40`) for rendering, Effects, Transitions and Actions, the compiler, state, client caches, the App Router and UI libraries, each with its official source and its source's modal verb | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [core/](core/index.md) | Render, commit and state snapshots; Effects; Suspense, Transitions and Actions; the React Compiler; the 19.3 API inventory with the Rules of React; the upgrade from React 18 |
| [state-management/](state-management/index.md) | Where a piece of state belongs (component, parent, reducer, context, external store); Redux Toolkit, Zustand, Jotai, MobX and XState side by side; a store per request in the Next.js App Router |
| [data-fetching/](data-fetching/index.md) | What a client cache of server data does; TanStack Query, SWR, RTK Query and Apollo Client side by side; such a cache next to Server Components, with prefetching and hydration |
| [ui-libraries/](ui-libraries/index.md) | Unstyled primitives, open code (shadcn/ui), component libraries and utility CSS: who owns behaviour, look and source; styling under Server Components; nine projects side by side; Mantine setup |

## References
- [React documentation](https://react.dev/) — Meta and the React team, living. Backs: topic scope.
- [Style Guide | Redux](https://redux.js.org/style-guide/) — Redux maintainers, living. Backs: `state-management/`.
- [Comparison - Zustand Docs](https://zustand.docs.pmnd.rs/learn/getting-started/comparison) — Zustand maintainers (pmndrs), living. Backs: `state-management/`.
- [Documentation — Jotai](https://jotai.org/docs) — Jotai maintainers (pmndrs), living. Backs: `state-management/`.
- [About MobX](https://mobx.js.org/README.html) — MobX maintainers, living. Backs: `state-management/`.
- [Stately & XState docs](https://stately.ai/docs) — Stately, living. Backs: `state-management/`.
- [TanStack Query documentation](https://tanstack.com/query/latest) — TanStack, living. Backs: `data-fetching/`.
- [API](https://swr.vercel.app/docs/api) — SWR docs, living. Backs: `data-fetching/`.
- [RTK Query Overview](https://redux-toolkit.js.org/rtk-query/overview) — Redux Toolkit docs, living. Backs: `data-fetching/`.
- [Caching in Apollo Client](https://www.apollographql.com/docs/react/caching/overview) — Apollo GraphQL docs, living. Backs: `data-fetching/`.
- [Introduction (Radix Primitives)](https://www.radix-ui.com/primitives/docs/overview/introduction) — Radix, living. Backs: `ui-libraries/`.
- [About Base UI](https://base-ui.com/react/overview/about) — Base UI, living. Backs: `ui-libraries/`.
- [React Aria](https://react-spectrum.adobe.com/react-aria/index.html) — Adobe, living. Backs: `ui-libraries/`.
- [Introduction](https://ui.shadcn.com/docs) — shadcn/ui, living. Backs: `ui-libraries/`.
- [Material UI - Overview](https://mui.com/material-ui/getting-started/) — MUI, living. Backs: `ui-libraries/`.
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Backs: `ui-libraries/`.
- [Announcing v3](https://chakra-ui.com/blog/announcing-v3) — Chakra UI, 2024. Backs: `ui-libraries/`.
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Backs: `ui-libraries/`.
- `research/react/` — the four research runs of 2026-12-16 behind the subtopics: saved source pages, ledgers, verdicts and probes.

## Related
- `nextjs/` — the App Router, Server Components, Server Functions and the Next.js caches.
- `javascript/` — the language React apps are written in.
- `js-runtime/` — the engines and the event loop underneath.
- `react-hook-form/` — form state and validation.
- `javascript/best-practices/browser-component-frameworks.md` — review rules `JB-F1` to `JB-F9` for React code.
