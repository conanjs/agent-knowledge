---
schema: topic-index/v1
kind: subtopic
topic: react/state-management
last-updated: 2026-12-16
---

# React state management

Where a piece of state belongs in a React 19 app (component, parent, reducer, context, external store), how five stores (Redux Toolkit with React-Redux, Zustand, Jotai, MobX, XState) hold state and subscribe components, and how a store is set up per request in the Next.js App Router. Not covered: data-fetching libraries and server state beyond why it stays out of a client store (see `react/data-fetching/`), form state (see `react-hook-form/`), React Native, class components, Recoil, Valtio and signals; there is no how-to for choosing an approach, because the sources give no ordered steps with a check.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [where-state-belongs.md](where-state-belongs.md) | concept | One owner per piece of state; local, lifted, reducer, context (who re-renders), external store through `useSyncExternalStore`; why server state is not store state | verified |
| [stores-compared.md](stores-compared.md) | reference | Redux Toolkit, Zustand, Jotai, MobX and XState side by side: state model, subscription, each project's stated rules, when each fits, the versions the pages name | verified |
| [stores-with-server-components.md](stores-with-server-components.md) | concept | A store per request in the Next.js App Router: factory, provider Client Component, serializable props, hydration, and one probe of a module-level store read across two requests | verified |
| [state-management-deep-dive.md](state-management-deep-dive.md) | deep-dive | The research run of 2026-12-16 end to end: vocabulary, context and `useSyncExternalStore` re-renders, the five stores, the App Router setup, four misconceptions and three pitfalls; synthesized into the three docs above | verified |

## References
- [Managing State](https://react.dev/learn/managing-state) — Meta and the React team, living. Backs: subtopic scope.
- `research/react/state-management-2026-12-16/` — the research run behind these docs: saved source pages, ledgers, the judge's verdict and the probe.

## Related
- `react/core/` — components, rendering and hooks.
- `react/data-fetching/` — server state and the libraries that hold it.
- `nextjs/rendering-and-routing/` — Server and Client Components, layouts and pages.
- `javascript/best-practices/browser-component-frameworks.md` — rules `JB-F2` to `JB-F4` (selectors, `useSyncExternalStore` snapshots, context values).
- `react-hook-form/` — form state.
