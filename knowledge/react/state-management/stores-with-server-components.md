---
schema: knowledge-doc/v1
type: concept
topic: react/state-management
status: verified
applies-to: ["Next.js App Router (the Redux and Zustand setup guides, read 2026-12-16)", "Redux Toolkit with React-Redux (redux.js.org; the pages name no version)", "Zustand 5", "React 19", "Node.js 24.22.1 (probe)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [react, nextjs, app-router, server-components, client-components, redux-toolkit, zustand, store-per-request, hydration]
derived-from: [react/state-management/state-management-deep-dive.md]
ranked-sources: true
---

# Client stores in the Next.js App Router: one store per request

## Summary
**TL;DR:** A Next.js server can handle several requests at the same time, so the Redux guide says the store should be created per request and not shared across requests, and React Server Components (RSC) should not read or write it ✅[^redux-next]. Both the Redux and the Zustand guide create the store inside a Client Component with a `useState` initializer and pass it down through context ✅[^redux-next][^z-next]. A store defined at the top of a module lives as long as the server process; Zustand's guide calls it safe only as long as nothing writes to it on the server ✅[^z-next].
**Use this when:** you add Redux Toolkit or Zustand to an App Router app, review a `const store = …` at the top of a module that server code imports, or debug a hydration error that involves store state.
**Not this doc:** whether the value needs a store at all → `react/state-management/where-state-belongs.md`; how the stores differ → `react/state-management/stores-compared.md`; Server and Client Components themselves → `nextjs/rendering-and-routing/`.

## Problem
In a single-page application (SPA) the store is a module-level variable and that is fine: SPAs do not execute on the server and can define stores as global variables ✅[^redux-next]. In the App Router the same line runs on a server. Global variables such as the Redux store are shared across requests, so the store could be contaminated with data from other requests ✅[^redux-next]; if anything writes to a module-level Zustand store on the server, the next request, possibly from another user, sees that state ✅[^z-next]. Marking the module `'use client'` does not make it browser-only, because Client Components are also rendered on the server and import the same module there ✅[^z-next].

## Mental model
**Analogy:** a restaurant kitchen. A whiteboard on the kitchen wall is seen by every waiter serving every table: an order written there for table 4 is read by the waiter of table 7. An order pad is handed out per table and thrown away when the table leaves. A module-level store on a server is the whiteboard; a store created per request is the order pad.

**Artifact:** the provider from Zustand's guide, a Client Component that creates the store once per mount and puts the store itself, not its state, into context ✅[^z-next]:
```tsx
'use client'
export const CounterStoreProvider = ({ initState, children }: CounterStoreProviderProps) => {
  const [store] = useState(() => createCounterStore(initState))
  return <CounterStoreContext.Provider value={store}>{children}</CounterStoreContext.Provider>
}
```

## How it works
Four actors take part:
- **The Next.js server** — its job: render the component tree for each incoming request, several requests at the same time.
- **Server Components** — their job: read data on the server; they cannot call hooks or read context and are not meant to hold state ✅[^z-next].
- **Client Components** — their job: hold state and handle events; they render on the server for the first HTML and again in the browser ✅[^z-next].
- **The store** — its job: hold client state, reached through React context.

1. **A factory, not an instance.** The module exports a function that returns a new store: the Redux guide moves from a global or module-singleton `store` to a `makeStore` function that returns a new store for each request ✅[^redux-next]; the Zustand guide exports a function that creates the store from an initial state, with `createStore` from `zustand/vanilla`, because the store is passed through context instead of being used as a global hook ✅[^z-next].
2. **A provider Client Component creates the store.** It calls the factory in a `useState` initializer, which runs only on the first render, so the store is created once per mount: once per request on the server and once in the browser ✅[^z-next]. The Redux guide says the same of its `StoreProvider`: it is rendered once per request on the server but might be re-rendered several times on the client, and the lazy initializer keeps the store created exactly once ✅[^redux-next].
3. **Context carries the store.** Any component that creates, provides, reads or writes the Redux store needs to be a Client Component, because accessing the store requires React context, and context is only available in Client Components ✅[^redux-next]. Context holds the store itself, not its state, so components still re-render only when the values they select change ✅[^z-next].
4. **Where the provider sits decides the store's lifetime.** In the root layout, one store is shared across the whole app; the layout is a Server Component, which can render the provider but not read the store ✅[^z-next]. Rendered in a page, the provider scopes the store to that route: it is created when the page mounts and discarded on navigating away ✅[^z-next].
5. **Server data enters as props.** Read data in a Server Component and pass it to Client Components as props ✅[^z-next]. Props passed from a Server Component to a Client Component must be serializable, so pass only data, never the store or its actions ✅[^z-next]. In the Redux guide the data is a prop on the client `StoreProvider`, and a Redux action on the slice sets it in the store ✅[^redux-next].
6. **Hydration.** Hydration is React attaching to the HTML the server sent. The first render in the browser must match that HTML, so the browser store is created from the same initial state the server used; with either setup, do not read browser-only values such as `localStorage` or `window` during render ✅[^z-next]. The Redux guide names the failure a "hydration error" and has the store initialized on the server and re-initialized on the client with the same data ✅[^redux-next].

## Worked example
**The leak, observed once.** A probe stood in for a store defined at the top of a module and imported by a request handler: a plain Node.js HTTP server (not Next.js) whose handler imports one module holding `{ cart: [] }`. User A's request added `book`; user B's request then read the cart. On Node.js 24.22.1, in one run, the probe printed `user B sees cart=book`: the second request read what the first had written ✅[^probe-01]. This is an observation of one runtime, not a rule; the probe's code is in `react/state-management/state-management-deep-dive.md` §4.4.

**The setup that avoids it,** with the values from Zustand's guide ✅[^z-next]:

| Step | Where it runs | Value |
|---|---|---|
| `Home`, an async Server Component in `src/app/page.tsx`, awaits `getInitialCount()` | Server | `5` |
| It renders `<CounterStoreProvider initState={{ count }}>` | Server | The prop `{ count: 5 }`, plain data |
| The provider's `useState` initializer calls `createCounterStore(initState)` | Server, for this request only | A new store with `count: 5` |
| `Counter` reads `useCounterStore((state) => state.count)` | Server, then the browser | `5` in the HTML |
| In the browser the provider mounts and creates the browser store from the same `initState` | Browser, once | `count: 5`, matching the HTML |
| The user clicks "Increment count" | Browser | `count: 6` in that browser's store only |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A module-level Zustand store that the server never writes to | Safe in Next.js ✅[^z-next] | Its state on the server is always the initial state, so there is nothing to leak; in practice the initial state does not depend on the request, and `setState` or an action is never called while rendering, in a Server Component or in a route handler ✅[^z-next] |
| You want a server write to a module-level Zustand store to fail loudly | The `unstable_ssrSafe` middleware replaces `set` and `setState` on the server with functions that throw `Cannot set state of Zustand store in SSR` ✅[^z-next] | It is experimental, and its name and behaviour may change in a minor release ✅[^z-next] |
| The Redux store is provided in a layout and holds per-route data | The store is preserved across route changes, so the route-specific data has to be reset when the route changes ✅[^redux-next] | A store created and provided in a layout is kept for all its routes; this is not a problem if the store is only used for global, mutable data ✅[^redux-next] |
| The store is initialized in a `useEffect` | Hydration errors or flicker ✅[^redux-next] | `useEffect` runs only on the client ✅[^redux-next] |
| The Zustand store is created with `useMemo` | A new store may appear ✅[^z-next] | React may discard memoized values ✅[^z-next] |
| A Server Component needs a value from the store | It cannot read it: RSCs cannot use hooks or context ✅[^redux-next] | Read the data in the Server Component and pass it down as props (step 5) |
| MobX on the server | Not covered by the two guides | The one MobX rule about server rendering is in `react/state-management/stores-compared.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| A store per request, provided with context (Zustand's guide marks it "recommended") | Fits when the initial state comes from the server (cookies, the user, route params, fetched data) or a store should belong to one route ✅[^z-next] | A factory, a provider and a context hook to write; every reader is a Client Component |
| A global (module-level) store | Fits when the initial state is always the same and the store is only updated in the browser ✅[^z-next] | One server write leaks to other requests (Problem) |
| Less store | The Redux guide recommends using Redux only for globally shared, mutable data, and a combination of Next.js state (search params, route parameters, form state), React context and React hooks for all other state management ✅[^redux-next] | The guide names none |

## Takeaways
- In an App Router app, export a store factory and create the store in a provider Client Component with a `useState` initializer. [rule-candidate]
- Never write to a module-level store while rendering, in a Server Component or in a route handler. [rule-candidate]
- Pass server data to the provider as serializable props; never pass the store or its actions across the server-to-client boundary. [rule-candidate]
- Do not create the store in `useEffect` or `useMemo`.
- Reset per-route data yourself when the store lives in a layout.

## Verification status
- Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/state-management/state-management-deep-dive.md` — the deep dive this doc was distilled from (§3.8, §4.4, §5.4, §6.4).
- [`research/react/state-management-2026-12-16/probes/probe-01.js`](../../../research/react/state-management-2026-12-16/probes/probe-01.js) — the probe of the research run of 2026-12-16: one run on Node.js 24.22.1 (`node:24.22.1-alpine`), printed `user B sees cart=book`; the harness result is in `research/react/state-management-2026-12-16/verdicts/round-1.harness.json`. [^probe-01]
- [Redux Toolkit Setup with Next.js | Redux](https://redux.js.org/usage/nextjs) — Redux maintainers, living. Rank 1. Backs: Summary, Problem, How it works 1, 2, 3, 5, 6, Edge cases, Trade-offs. [^redux-next]
- [Setup with Next.js - Zustand Docs](https://zustand.docs.pmnd.rs/learn/guides/nextjs) — Zustand maintainers (pmndrs), living. Rank 1. Backs: Summary, Problem, Mental model artifact, How it works 1 to 6, Worked example, Edge cases, Trade-offs. [^z-next]

## Related
- `react/state-management/where-state-belongs.md` — `useSyncExternalStore` and its server snapshot.
- `react/state-management/stores-compared.md` — the five stores side by side.
- `nextjs/rendering-and-routing/` — Server and Client Components, layouts and pages.
- `react/data-fetching/` — where fetched server data lives.
