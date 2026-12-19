# Joined judge input: 1 typed doc of knowledge/react/ (round 3)

This file joins 1 `knowledge-doc/v1` doc so that one judge can check the added claims left unsampled by rounds 1 and 2 (round 3); each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. `claims.json` lists the claims to ground, each with its doc.


## [D1] React Effects: setup, cleanup, dependencies and when not to use one
Doc D1: `knowledge/react/core/effects.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "Node.js 24.22.1 (probe)"]

## [D1] Summary
**TL;DR:** An Effect is code that keeps a component synchronized with a system React does not control (a network connection, a browser API, a third-party widget). React runs its setup after the commit, runs its cleanup before the next setup and when the component is removed, and decides whether to re-run by comparing each dependency with `Object.is`. Values that can be calculated from props or state, and logic caused by a user's action, do not belong in an Effect.
**Use this when:** you are about to write `useEffect`, an Effect runs more often than expected or in a loop, a fetch shows results for an older input, something happens twice in development, or a review finds state that only mirrors other state.
**Not this doc:** the render and commit steps that come before an Effect → `react/core/render-commit-and-state.md`; loading states with Suspense and `use` → `react/core/suspense-transitions-and-actions.md`; fetching libraries → `react/data-fetching/`; fetch waterfalls as a review rule → `JB-F7` in `javascript/best-practices/browser-component-frameworks.md`.

## [D1] Problem
`useEffect` looks like "run this after render", so it gets used for everything that should happen "when something changes": computing a full name from two fields, showing a notification after a click, resetting a form when a prop changes. Each of those costs an extra render with a stale value, and some cause bugs. The opposite mistake also happens: a real synchronization (a subscription, a fetch for the current query) is written without a cleanup or with a dependency list that does not match the code, and then leaks connections or shows the wrong data.

## [D1] Mental model
**Analogy:** an Effect is a power cord between a component and something outside React. The setup function plugs it in, and the cleanup function unplugs it. When the socket changes (a dependency changed), React unplugs from the old socket first and then plugs into the new one. When the component leaves the screen, React unplugs one last time. A cord with no unplug step stays connected after its owner has gone.

**Artifact:** a component that stays connected to a chat room; `createConnection` stands for any API outside React:
```jsx
import { useEffect } from 'react';
import { createConnection } from './chat.js';

function ChatRoom({ roomId }) {
  useEffect(() => {
    const connection = createConnection(roomId);   // setup: plug in, with this render's roomId
    connection.connect();
    return () => connection.disconnect();          // cleanup: unplug the same connection
  }, [roomId]);                                    // dependencies: every reactive value the setup reads
  return <h1>Room: {roomId}</h1>;
}
```

## [D1] How it works
Three actors take part:
- **Your component** — its job: declare the Effect during render, via `useEffect(setup, dependencies)`.
- **React** — its job: run setup and cleanup at the right commits, via the dependency comparison.
- **The external system** — its job: whatever it does (hold a connection, answer a request); React knows nothing about it.

1. **What an Effect is for.** Effects let a component step outside React and synchronize with an external system such as a non-React widget, the network or the browser DOM (Document Object Model, the browser's tree of page elements); when no external system is involved, you should not need an Effect ✅[^D1-no-effect]. "External" means any piece of code that is not controlled by React ✅[^D1-useeffect].
2. **Setup and cleanup.** When the component commits, React runs the setup function. After every commit with changed dependencies, React first runs the cleanup function with the old values and then the setup function with the new values. After the component is removed from the DOM, React runs the cleanup function ✅[^D1-useeffect].
3. **Dependencies.** The dependency list holds all reactive values referenced inside the setup code: props, state, and all the variables and functions declared directly inside the component body. The list must have a constant number of items and be written inline, and you cannot choose what goes in it: every reactive value used by the Effect's code must be declared ✅[^D1-useeffect].
4. **The comparison.** React compares each dependency with its previous value using `Object.is`. With no dependency array the Effect re-runs after every commit of the component; with an empty array it does not re-run when the component's props or state change ✅[^D1-useeffect].
5. **Why objects and functions count as changed.** An Effect that depends on an object or a function created during rendering might run too often: react.dev's example re-connects after every commit because its `options` object is different for every render. The fix it gives is to create the object, or declare the function, inside the Effect, so that the Effect depends only on the primitive values it reads; creating a function from scratch on every re-render is not a problem by itself ✅[^D1-useeffect]. One run of plain JavaScript shows the cause: on Node.js 24.22.1, a function that builds an arrow function and an object literal was called twice, and `Object.is` reported `false` for the two functions and `false` for the two objects ✅[^probe-01]. That run is an observation about JavaScript on one runtime, not a React rule; the probe is in `react/core/react-core-deep-dive.md` §4.6.
6. **Timing.** When an Effect was not caused by an interaction, React will generally let the browser paint the updated screen before running it; when it was caused by an interaction such as a click, React may run it before the browser paints. Effects only run on the client, not during server rendering ✅[^D1-useeffect].
7. **Reading a value without reacting to it.** Code moved into an Effect Event, declared with the `useEffectEvent` Hook, reads the latest props and state without being reactive; Effect Events must always be omitted from the Effect's dependencies ✅[^D1-useeffect]. `useEffectEvent` was added in React 19.2.0 ✅[^D1-changelog].
8. **The extra cycle in development.** When Strict Mode is on, React runs one extra development-only setup and cleanup cycle before the first real setup, a stress test that the cleanup mirrors the setup and stops or undoes whatever the setup is doing. react.dev's rule of thumb: the user should not be able to tell setup called once (production) from setup, cleanup, setup (development) ✅[^D1-useeffect].

## [D1] Worked example
A search box fetches results for the current `query`. The user types "hello" fast, so `query` goes "h", "he", "hel", "hell", "hello" and each change starts a fetch. Nothing guarantees the order of the responses: if the "hell" response arrives after the "hello" response, it calls `setResults()` last and the page shows results for "hell". This is a race condition, and the fix is a cleanup function that makes the Effect ignore stale responses ✅[^D1-no-effect].

```jsx
useEffect(() => {
  let ignore = false;
  async function load() {
    const json = await fetchResults(query);
    if (!ignore) setResults(json);     // only the newest Effect may set state
  }
  load();
  return () => { ignore = true; };     // runs before the next setup
}, [query]);
```

| Step | What React does | `ignore` in each Effect |
|---|---|---|
| `query` becomes "hell" | Runs the setup for "hell"; fetch 1 starts | "hell": `false` |
| `query` becomes "hello" | Runs the cleanup of "hell", then the setup for "hello"; fetch 2 starts | "hell": `true`, "hello": `false` |
| Fetch 2 ("hello") resolves | `setResults` runs | "hello": `false` |
| Fetch 1 ("hell") resolves late | Nothing: its result is dropped | "hell": `true` |

The `async` function is declared inside the setup, and the Effect still returns a cleanup function, as react.dev requires for the `async` / `await` form ✅[^D1-useeffect].

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
| A value that can be calculated from props or state is kept in state and set in an Effect (`fullName` from `firstName` and `lastName`) | An entire render pass with a stale value, then an immediate re-render ✅[^D1-no-effect] | Calculate it during rendering instead: `const fullName = firstName + ' ' + lastName;`. That also avoids state variables getting out of sync ✅[^D1-no-effect] |
| An Effect shows a notification when `product.isInCart` is true | After a page reload the notification appears again, every time ✅[^D1-no-effect] | The logic is caused by a click, not by the component being displayed: put it in the event handler ✅[^D1-no-effect] |
| A form sends an analytics request on mount and a registration request on submit | The analytics request stays in an Effect; the registration request moves to the submit handler ✅[^D1-no-effect] | The test is why the code runs: because the user saw the component, or because of a particular interaction ✅[^D1-no-effect] |
| Effects that each set state to trigger the next one | The component and its children re-render between each set call: in the worst case three unnecessary re-renders in react.dev's four-step example ✅[^D1-no-effect] | Calculate what you can during rendering and set the rest in the event handler ✅[^D1-no-effect] |
| An Effect subscribes to a store outside React | Works, but `useSyncExternalStore` is the purpose-built Hook and is preferred ✅[^D1-no-effect] | See `react/state-management/where-state-belongs.md` |
| Fetching in an Effect | Allowed, with four downsides react.dev lists: Effects do not run on the server, network waterfalls are easy to create, data is usually not preloaded or cached, and the race-safe code is boilerplate ✅[^D1-useeffect] | react.dev recommends a framework's built-in data fetching, otherwise a client-side cache ✅[^D1-useeffect]. A Suspense boundary does not detect data fetched inside an Effect or event handler ✅[^D1-suspense] |
| An interval Effect with `[]` that calls `setCount(count + 1)` | The counter increments only once: the first render's Effect keeps calling `setCount(0 + 1)` every second ✅[^D1-overreacted] | The Effect reads `count` but the list says it does not. With `setCount(c => c + 1)` the Effect no longer needs to depend on `count` ✅[^D1-useeffect] |
| The linter's dependency warning is suppressed | A high risk of introducing bugs ✅[^D1-useeffect] | The list no longer matches the code; prove a value is not reactive (move it out of the component) instead ✅[^D1-useeffect] |
| An Effect re-runs in a loop although it has a dependency array | One of the dependencies is different on every re-render ✅[^D1-useeffect] | Find the dependency that changes, then use one of react.dev's usual fixes: update state based on the previous state, remove an unnecessary object or function dependency (How it works 5), or read the latest props and state through an Effect Event (How it works 7); wrap its creation in `useMemo` or `useCallback` only as a last resort, if these did not help ✅[^D1-useeffect] |
| An Effect runs twice on mount in development | Expected: a React collaborator closed the bug report with the note that Effects firing twice in `<React.StrictMode>` was added in React 18 ✅[^D1-issue-24502] | Implement the cleanup function ✅[^D1-useeffect]. An `ignore` flag does not prevent the second fetch in development; it ignores the first result, and production makes only one fetch ✅[^D1-issue-24502] |
| A visual Effect flickers (a tooltip that is positioned after paint) | The delay is noticeable ✅[^D1-useeffect] | Replace `useEffect` with `useLayoutEffect` ✅[^D1-useeffect] |
| An app with no caching layer fetches in Effects | Clicking the Back button always shows a spinner instead of cached data ✅[^D1-issue-24502] | Nothing keeps the previous response; see `react/data-fetching/` |

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Fetch in an Effect with a cleanup | No extra dependency; correct with the `ignore` flag | Repetitive, and it is difficult to add optimizations such as caching and server rendering later ✅[^D1-useeffect] |
| A custom Hook around the Effect | Fewer raw `useEffect` calls, and it is easier to adopt an efficient data fetching strategy later ✅[^D1-no-effect] | Not as efficient as a framework's built-in data fetching ✅[^D1-no-effect] |
| A framework's data fetching or a client-side cache | What react.dev recommends first ✅[^D1-useeffect] | A dependency to choose and learn; see `react/data-fetching/` |

## [D1] Takeaways
- Before writing an Effect, name the external system it synchronizes with. If there is none, calculate during rendering or act in the event handler. [rule-candidate]
- Every setup that starts something returns a cleanup that stops or undoes it. [rule-candidate]
- Keep the dependency list equal to what the code reads; never silence the linter to change when an Effect runs. [rule-candidate]
- Depend on primitive values: create objects and functions inside the Effect rather than listing them as dependencies.
- A fetch in an Effect needs a cleanup that discards stale responses.

## [D1] Verification status
- Verified: 41 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `react/core/effects.md`
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§2, §3.5, §4.2, §4.3, §4.6, §5.4, §6.1, §6.2).
- [`research/react/core-2026-12-16/probes/probe-01.js`](../../../research/react/core-2026-12-16/probes/probe-01.js) — the probe of the research run of 2026-12-16: one run on Node.js 24.22.1 (image `node:24.22.1-alpine`), printed `sameFn=false sameObj=false nanEqual=true`. [^probe-01]
- [CHANGELOG.md at v19.3.1](https://github.com/react/react/blob/v19.3.1/CHANGELOG.md) — React repository, 2026 (newest entry 19.2.7). Rank 1. Backs: How it works 7 (`useEffectEvent` in 19.2.0). [^D1-changelog]
- [useEffect](https://react.dev/reference/react/useEffect) — React team (react.dev), living. Rank 1. Backs: How it works 1 to 8, Worked example, Edge cases, Trade-offs. [^D1-useeffect]
- [&lt;Suspense&gt;](https://react.dev/reference/react/Suspense) — React team (react.dev), living. Rank 1. Backs: Edge cases (Suspense does not see an Effect's fetch). [^D1-suspense]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: How it works 1, Worked example, Edge cases, Trade-offs. [^D1-no-effect]
- [Bug: useEffect runs twice on component mount (StrictMode, NODE_ENV=development) · Issue #24502](https://github.com/react/react/issues/24502) — React GitHub issue, 2022. Rank 6. Backs: Edge cases (double Effects in development, the Back button). [^D1-issue-24502]
- [A Complete Guide to useEffect](https://overreacted.io/a-complete-guide-to-useeffect/) — overreacted (personal blog), 2019. Rank 6. Backs: Edge cases (the interval with an empty array). [^D1-overreacted]
