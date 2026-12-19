---
schema: knowledge-doc/v1
type: concept
topic: react/core
status: verified
applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, react-19, custom-hooks, hooks, naming, use-prefix, reuse, useEffectEvent, useSyncExternalStore]
derived-from: [react/core/refs-hooks-and-hydration-deep-dive.md]
ranked-sources: true
---

# React custom Hooks: what they share, how to name them and when to extract one

## Summary
**TL;DR:** A custom Hook is your own function whose name starts with `use` and a capital letter and which calls other Hooks. It shares stateful logic between components, never the state itself: every call gets its own state and Effects. Extract one to name a piece of logic, most often an Effect, by its purpose; do not extract every small duplication, and do not wrap `useEffect` in "lifecycle" Hooks such as `useMount`.
**Use this when:** two components repeat the same state-and-Effect code; you are naming a helper and wonder whether it needs the `use` prefix; you expect two components that call one Hook to see the same value; or a review finds `useMount`, `useEffectOnce` or `useUpdateEffect`.
**Not this doc:** how Effects themselves run and when no Effect is needed → `react/core/effects.md`; the Rules of Hooks → `react/core/react-19-apis-and-rules.md`; sharing state between components → `react/state-management/where-state-belongs.md`; the full research notes → `react/core/refs-hooks-and-hydration-deep-dive.md`.

## Problem
Two components that track the same thing (whether the browser is online, the current chat room) end up with the same `useState` plus `useEffect` block copied into each. Pulling that block into a function fixes the duplication, but three mistakes follow: a helper that calls no Hooks gets the `use` prefix and can no longer be called inside a condition; a developer assumes the two components now share one state variable and expects a change in one to reach the other; and a generic `useMount(fn)` wrapper hides a missing dependency that the linter would otherwise report.

## Mental model
**Analogy:** a custom Hook is a recipe, not a shared pot. Two cooks who follow the same recipe each cook their own soup; the soups taste alike only when both cooks use the same ingredients. Here the "ingredients" are an outside source such as the browser's network status.

**Artifact:** the logic that both a status bar and a save button need, written once:
```jsx
import { useState, useEffect } from 'react';

export function useOnlineStatus() {           // "use" + capital letter: a Hook
  const [isOnline, setIsOnline] = useState(true);
  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return isOnline;                             // each caller gets its own isOnline
}
```

## How it works
1. **Naming.** Hook names must start with `use` followed by a capital letter, such as `useState` or `useOnlineStatus` ✅[^hooks]. The convention lets a reader see where state and Effects might hide: a `getColor()` call cannot contain React state, while a `useOnlineStatus()` call most likely calls other Hooks ✅[^hooks]. A linter configured for React enforces it, and only Hooks and components can call other Hooks ✅[^hooks].
2. **When the prefix belongs.** A function that calls no Hooks should avoid the `use` prefix and be a regular function, which can then be called anywhere, including inside conditions; a function that uses at least one Hook should get the prefix ✅[^hooks]. React does not technically enforce this, and the page notes rare cases where the prefix may still be helpful—for example, a function such as `useAuth` that does not call Hooks yet when you plan to add Hook calls to it later ✅[^hooks].
3. **What is shared.** Custom Hooks let components share stateful logic but not state itself: each call to a Hook is completely independent from every other call to the same Hook ✅[^hooks]. Calling `useOnlineStatus()` in two components works the same way as writing the `useState` and `useEffect` pair in each of them ✅[^hooks].
4. **When the code runs.** The code inside a custom Hook re-runs during every re-render of its component, so, like components, custom Hooks need to be pure ✅[^hooks]. Because they re-render together with the component, they always receive the latest props and state ✅[^hooks].
5. **Event handlers passed in.** If a custom Hook receives an event handler and lists it in its Effect's dependencies, the Effect re-connects every time the component re-renders; the page wraps the handler in an Effect Event (`useEffectEvent`) to remove it from the dependencies ✅[^hooks]. How Effect Events work is in `react/core/effects.md`.

## Worked example
A `StatusBar` and a `SaveButton` both call `useOnlineStatus()`:

```jsx
function StatusBar() {
  const isOnline = useOnlineStatus();
  return <h1>{isOnline ? '✅ Online' : '❌ Disconnected'}</h1>;
}
function SaveButton() {
  const isOnline = useOnlineStatus();
  return <button disabled={!isOnline}>{isOnline ? 'Save progress' : 'Reconnecting...'}</button>;
}
```

| Step | `StatusBar`'s `isOnline` | `SaveButton`'s `isOnline` | Screen |
|---|---|---|---|
| First render | `true` (its own `useState(true)`) | `true` (a second, separate `useState(true)`) | The heading says Online; the button says "Save progress" |
| The browser fires `offline` | Its own listener sets it to `false` | Its own listener sets it to `false` | The heading says Disconnected; the button is disabled and says "Reconnecting..." |

Both components change together, yet these are two completely independent state variables and Effects; they hold the same value only because both are synchronized with the same external value, whether the network is on ✅[^hooks].

The payoff comes later. This version assumes the browser is online when the component mounts, which may be wrong if the network already went offline, and reading `navigator.onLine` directly would not work on the server when it generates the initial HTML; react.dev rewrites `useOnlineStatus` with `useSyncExternalStore`, and neither `StatusBar` nor `SaveButton` has to change ✅[^hooks].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Two components must really see one shared value | A custom Hook shares stateful logic, not state itself ✅[^hooks] | Lift the state up and pass it down instead ✅[^hooks] |
| A `useFormInput` Hook that wraps a single `useState` call | Probably unnecessary ✅[^hooks] | Some duplication is fine; not every small duplicated piece needs a Hook ✅[^hooks] |
| A `useSorted(items)` that calls no Hooks | Avoid: name it `getSorted` ✅[^hooks] | A regular function can be called conditionally; a Hook cannot (How it works 2) |
| Custom "lifecycle" Hooks: `useMount(fn)`, `useEffectOnce(fn)`, `useUpdateEffect(fn)` | Avoid them ✅[^hooks] | The page's `useMount` example does not react to `roomId` or `serverUrl` changes, and the linter does not warn, because it only checks direct `useEffect` calls ✅[^hooks] |
| Two Effects in one component fetch different things (cities, then areas) | Keep them as separate Effects; you can extract their shared code into one Hook (`useData(url)`) that is called twice ✅[^hooks] | They synchronize two different things, so they should not be merged into one Effect ✅[^hooks] |
| No clear name comes to mind for the Hook | The Effect may be too coupled to the rest of the component, and not yet ready to be extracted ✅[^hooks] | Ideally, the name is clear enough that even a person who does not write code often could guess what the Hook does, takes and returns ✅[^hooks] |
| A Hook for an external system uses that system's jargon (`useMediaQuery(query)`, `useSocket(url)`) | Fine ✅[^hooks] | It only has to be clear to a person familiar with that system ✅[^hooks] |
| An event handler such as `onReceiveMessage` passed into a Hook | The chat re-connects on every re-render while the handler is a dependency ✅[^hooks] | Wrap it in an Effect Event (How it works 5) |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Wrap an Effect in a custom Hook named after its purpose (`useChatRoom`, `useImpressionLog`) | The data flow in and out is explicit, components show intent instead of implementation, and when React adds new features the Effect can be removed without changing any component ✅[^hooks]; hiding the Effect also keeps others from adding unnecessary dependencies to it ✅[^hooks] | A very abstract custom Hook API that does not constrain its use cases is likely, in the long run, to introduce more problems than it solves ✅[^hooks] |
| Keep the raw `useEffect` calls in the component | What the page recommends as the starting point when writing an Effect ✅[^hooks] | Repeated code across components until a clear purpose and name emerge |

## Takeaways
- Give the `use` prefix to a function that calls at least one Hook, and not to one that calls none and never will. [rule-candidate]
- Never wrap `useEffect` in generic lifecycle Hooks (`useMount`, `useEffectOnce`, `useUpdateEffect`); name a Hook after the concrete purpose it serves. [rule-candidate]
- A custom Hook shares logic, not state: to share one value, lift the state up.
- When you write an Effect, consider whether a custom Hook named after its purpose would make it clearer.
- Keep a custom Hook pure; it runs on every render of its component.
- Wrap event handlers a Hook receives in an Effect Event instead of listing them as dependencies.

## Verification status
- Verified: 30 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/core/refs-hooks-and-hydration-deep-dive.md` — the deep dive this doc was distilled from (§1, §2, §3.3, §5.2, §6.2, §6.8); the run's saved pages are in `research/react/refs-hooks-and-hydration-2026-12-16/cache/`.
- [Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks) — React team (react.dev), living. Rank 1. Backs: How it works 1 to 5, Worked example, Edge cases, Trade-offs. [^hooks]

## Related
- `react/core/effects.md` — what an Effect is for, dependencies and `useEffectEvent`.
- `react/core/react-19-apis-and-rules.md` — the Rules of Hooks.
- `react/core/react-compiler.md` — how the React Compiler treats components and Hooks.
- `react/state-management/where-state-belongs.md` — lifting state up and `useSyncExternalStore`.
- `react/core/refs-and-dom-access.md` — refs, which a custom Hook can take or return.
