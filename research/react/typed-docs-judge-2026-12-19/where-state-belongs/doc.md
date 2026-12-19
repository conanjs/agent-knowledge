---
schema: knowledge-doc/v1
type: concept
topic: react/state-management
status: verified
applies-to: ["React 19 (react.dev pages showing react@19.3, read 2026-12-16)", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "TanStack Query docs (the page on client state, read 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, state-management, useState, useReducer, context, useSyncExternalStore, derived-state, server-state]
derived-from: [react/state-management/state-management-deep-dive.md]
ranked-sources: true
---

# Where a piece of React state belongs

## Summary
**TL;DR:** Every piece of state gets one owning component, which React calls a "single source of truth" ✅[^rd-sharing], and state should not hold redundant or duplicated information: a value that can be calculated from other state can be calculated while rendering instead of being stored ✅[^rd-managing]. Start with React's own tools (local state, lifting, a reducer, context): React recommends `useState` and `useReducer` over `useSyncExternalStore` when possible ✅[^rd-uses]. Data that a backend owns is server state: TanStack Query's docs say client-state libraries can store it, "albeit inefficiently" compared with a server-state library ✅[^tanstack].
**Use this when:** you decide whether a value lives in a component, a parent, a context or a store; you review a context that re-renders too much; someone proposes copying fetched data into a client store.
**Not this doc:** how the five stores differ → `react/state-management/stores-compared.md`; a store in the Next.js App Router → `react/state-management/stores-with-server-components.md`; form state → `react-hook-form/`.

## Problem
React's docs name redundant or duplicate state as a common source of bugs: if there is unnecessary state, it is easy to forget to update it ✅[^rd-managing]. Two more habits make it worse. Context is easy to overuse: needing to pass props several levels deep does not by itself mean the information should go into context ✅[^rd-context]. And fetched data ends up in client stores, where libraries such as Redux, MobX and Zustand can hold it but less efficiently than a tool built for it ✅[^tanstack]. Without a rule for where each value lives, the same value is kept in two places and the copies drift apart.

## Mental model
**Analogy:** a household keeps one shopping list on the fridge door. Everyone reads that list and everyone who wants a change writes on that list; nobody keeps a private copy, because private copies stop matching. A photo of the list on your phone is a different thing: it shows the list as it was when you took the picture. State owned by a component is the list on the fridge; data fetched from a backend is the photo.

**Artifact:** React's own example keeps two state variables and calculates the third value during rendering ✅[^rd-managing]:
```jsx
const [firstName, setFirstName] = useState('');
const [lastName, setLastName] = useState('');
const fullName = firstName + ' ' + lastName; // calculated while rendering, not a third useState
```

## How it works
The places a value can live, from the narrowest to the widest. Move one step only when the step before no longer fits.

1. **Local state.** A component holds the value itself with `useState`. Nothing else can read it.
2. **Lifted state.** When two components need the same value, remove the state from both, move it to their closest common parent and pass it down through props; React calls this lifting state up ✅[^rd-sharing]. The parent is now the one owner: having a single source of truth does not mean that all state lives in one place, but that for each piece of state a specific component holds it ✅[^rd-sharing].
3. **A reducer.** A reducer is one function that holds all the state update logic of a component, so that event handlers only specify the user "actions" ✅[^rd-managing]. It changes how updates are written, not where the state lives.
4. **Context.** Context lets a parent make information available to any component in the tree below it without passing it through props ✅[^rd-managing]. `useContext` returns the value passed to the closest provider of that context above the calling component, or the `defaultValue` given to `createContext` when there is no provider ✅[^rd-usecontext]. When a provider receives a different value (compared with `Object.is`), React re-renders all the children that use that context, and skipping re-renders with `memo` does not stop them from receiving the fresh value ✅[^rd-usecontext]. Context holds no state of its own: in React's reducer-plus-context example the state still "lives" in the top-level component, managed with `useReducer`, and context only makes it available below ✅[^rd-scaling]. Before using context, React's docs advise passing props, then extracting components and passing JSX as `children` ✅[^rd-context].
5. **An external store.** A store outside React, including a third-party state management library, is read with `useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot?)` ✅[^rd-uses]. `subscribe` takes a callback and subscribes it to the store; when the store changes it should call the callback, and it should return a function that cleans up the subscription ✅[^rd-uses]. `getSnapshot` returns the data the component needs: while the store has not changed, repeated calls must return the same value, and when the returned value differs by `Object.is`, React re-renders the component ✅[^rd-uses]. `getServerSnapshot` is used only during server rendering and hydration; its snapshot must be the same on the client and the server, and if it is omitted, rendering the component on the server throws an error ✅[^rd-uses]. The difference from context is the unit of re-rendering: a component re-renders when its own snapshot changes, not when any part of a shared value changes.
6. **Server state stays out.** TanStack Query describes itself as a server-state library, responsible for managing asynchronous operations between server and client, and says that for a vast majority of applications, once async code has moved to it, the truly global client state left over is usually very tiny ✅[^tanstack]. Client state is what the browser alone owns (which tab is open); server state is a cached copy of backend data. The libraries that hold server state are covered in `react/data-fetching/`.

## Worked example
React's tasks example, one click from start to finish ✅[^rd-scaling]:

| Step | What happens | Where the state is |
|---|---|---|
| Setup | A `TasksProvider` component manages the task list with a reducer and provides two contexts: `TasksContext` for the current list of tasks and `TasksDispatchContext` for the function that dispatches actions | In `TasksProvider`'s `useReducer` |
| Read | A list component calls `useContext(TasksContext)` | Still in the provider; the list component holds no copy |
| Click | The user ticks a task's checkbox; the component calls `dispatch({ type: 'changed', task: { ...task, done: e.target.checked } })`, with `dispatch` read from `useContext(TasksDispatchContext)` | An action travels up; no state moved |
| Update | The reducer returns a new `tasks` value, so `TasksContext` receives a different value | In the provider, replaced |
| Render | React re-renders the components that read `TasksContext` ✅[^rd-usecontext] | Unchanged |

The provider's full code is in `react/state-management/state-management-deep-dive.md` §4.1.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A context value that is an object holding a function, built in the provider's render | Every component that calls `useContext` on it re-renders whenever the provider's component re-renders; in smaller apps this is not a problem ✅[^rd-usecontext] | The object is a different one on each render; wrapping the function in `useCallback` and the object in `useMemo` is a performance optimization after which readers re-render only when the underlying data changes ✅[^rd-usecontext]. Rule `JB-F4` in `javascript/best-practices/browser-component-frameworks.md` covers the split of fast-changing values |
| A provider above the component passes `value={undefined}` | The component receives `undefined`, not the default ✅[^rd-usecontext] | The default value is used only when there is no matching provider above at all ✅[^rd-usecontext] |
| A component renders a provider and calls `useContext` for the same context | The call is not affected by that provider ✅[^rd-usecontext] | The provider needs to be above the component that calls `useContext` ✅[^rd-usecontext] |
| `getSnapshot` returns a different value on every call | An infinite loop and an error ✅[^rd-uses] | React re-renders whenever the return value differs from the last one; the snapshot must be immutable, and a store with mutable data returns a new snapshot only when the data has changed and a cached one otherwise ✅[^rd-uses]. Rule `JB-F3` in the same doc gives the code |
| A different `subscribe` function is passed on a re-render | React re-subscribes to the store ✅[^rd-uses] | Declaring `subscribe` outside the component prevents it ✅[^rd-uses] |
| A second `useState` kept in sync with other state by a `useEffect` | One practitioner's example: `categories` computed from fetched `data`, stored again and also set by a button, goes back to the computed value when the data refetches, which he calls "a hard to track bug that will only occur every now and then" ✅[^tkdodo-state] | His test: a value you can compute from other state or props is not state; whenever a state setter is only used synchronously in an effect, remove the state ✅[^tkdodo-state] |
| A reducer plus context over a large state that changes often | When `useReducer` produces a new state value, every component subscribed to that context re-renders, even if it cares about only part of the data; this may cause performance issues depending on the size of the state, the number of subscribers and how often they re-render ✅[^erikson] | Context delivers one value to all its readers (step 4) |
| Fetched data copied into a global store once | The local copy is not updated often enough ✅[^tkdodo-rq] | The frontend does not "own" fetched data; it shows a "snapshot" of how the data looked when it was retrieved ✅[^tkdodo-rq] |
| Fetched data kept local and fetched on every mount | It potentially refetches too often, and the data is not there on the second fetch ✅[^tkdodo-rq] | The local state is gone when the component unmounts |
| An app with a massive amount of synchronous client-only state, such as a visual designer | It will probably still want a client state manager, and TanStack Query can run alongside most of them ✅[^tanstack] | A server-state library is not a replacement for client state management ✅[^tanstack] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Props and lifted state | It is very clear which components use which data ✅[^rd-context] | Passing a dozen props down through a dozen components may feel like a slog ✅[^rd-context] |
| Context, alone or with a reducer | Distant components read and change state without props; React's docs call a reducer together with context a common way to manage complex state ✅[^rd-context] | All readers re-render on a new value (step 4). Two practitioners go further: one calls context a form of dependency injection that does not "manage" anything, the other advises using it for dependency injection only ✅[^erikson][^tkdodo-ctx]. React's own docs (Rank 1) govern; the practitioners' view (Rank 6) holds as a performance warning, not as a ban |
| An external store | Each component re-renders on its own snapshot (step 5) | Not every app needs one: the Redux FAQ says not all apps need Redux and encourages learning the UI library's built-in state system first, which might be all you need ✅[^redux-faq]. `react/state-management/stores-compared.md` lists when each store fits |
| A server-state library for backend data | The client store shrinks to what the client owns (step 6) | One more library; outside this doc's sources, see `react/data-fetching/` |

## Takeaways
- Give every piece of state one owner; calculate what can be calculated from it during rendering. [rule-candidate]
- Do not sync two pieces of React state with an effect; derive one from the other.
- Try props, then `children`, then context, and reach for a store only when the built-in tools no longer fit.
- Keep fetched backend data in a server-state library, not in a client store. [rule-candidate]
- Treat a context that holds a large, often-changing value as a re-render risk and measure it before splitting it or moving it to a store.

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/state-management/state-management-deep-dive.md` — the deep dive this doc was distilled from (§1, §2.1, §3.1, §3.2, §4.1, §5.1, §6.1 to §6.3, §6.5, §6.7).
- [Managing State – React](https://react.dev/learn/managing-state) — React team, living (react.dev, read 2026-12-16). Rank 1. Backs: Summary, Problem, Mental model artifact, How it works 3, 4. [^rd-managing]
- [Sharing State Between Components – React](https://react.dev/learn/sharing-state-between-components) — React team, living. Rank 1. Backs: Summary, How it works 2. [^rd-sharing]
- [useSyncExternalStore – React](https://react.dev/reference/react/useSyncExternalStore) — React team, living (page shows react@19.3). Rank 1. Backs: Summary, How it works 5, Edge cases. [^rd-uses]
- [useContext – React](https://react.dev/reference/react/useContext) — React team, living. Rank 1. Backs: How it works 4, Worked example, Edge cases. [^rd-usecontext]
- [Passing Data Deeply with Context – React](https://react.dev/learn/passing-data-deeply-with-context) — React team, living. Rank 1. Backs: Problem, How it works 4, Trade-offs. [^rd-context]
- [Scaling Up with Reducer and Context – React](https://react.dev/learn/scaling-up-with-reducer-and-context) — React team, living. Rank 1. Backs: How it works 4, Worked example. [^rd-scaling]
- [General | Redux (FAQ: When should I use Redux?)](https://redux.js.org/faq/general#when-should-i-use-redux) — Redux maintainers, living. Rank 1. Backs: Trade-offs. [^redux-faq]
- [Does TanStack Query replace Redux, MobX or other global state managers?](https://tanstack.com/query/latest/docs/framework/react/guides/does-this-replace-client-state) — TanStack, living. Rank 1. Backs: Summary, Problem, How it works 6, Edge cases. [^tanstack]
- [Blogged Answers: Why React Context is Not a "State Management" Tool (and Why It Doesn't Replace Redux)](https://blog.isquaredsoftware.com/2021/01/context-redux-differences/) — Mark Erikson, 2021. Rank 6. Backs: Edge cases, Trade-offs. [^erikson]
- [React Query and React Context](https://tkdodo.eu/blog/react-query-and-react-context) — Dominik Dorfmeister (TkDodo), 2023. Rank 6. Backs: Trade-offs. [^tkdodo-ctx]
- [React Query as a State Manager](https://tkdodo.eu/blog/react-query-as-a-state-manager) — Dominik Dorfmeister (TkDodo), 2021. Rank 6. Backs: Edge cases. [^tkdodo-rq]
- [Don't over useState](https://tkdodo.eu/blog/dont-over-use-state) — Dominik Dorfmeister (TkDodo), 2020. Rank 6. Backs: Edge cases. [^tkdodo-state]

## Related
- `react/state-management/stores-compared.md` — the five stores side by side.
- `react/state-management/stores-with-server-components.md` — a store on a server that renders for many users.
- `javascript/best-practices/browser-component-frameworks.md` — rules `JB-F3` (cache the `useSyncExternalStore` snapshot) and `JB-F4` (split fast-changing context values, memoize the provider value).
- `react-hook-form/` — form state.
- `react/data-fetching/` — libraries that hold server state.
- `software-design/design-principles/source-of-truth-placement.md` — single source of truth beyond React.
