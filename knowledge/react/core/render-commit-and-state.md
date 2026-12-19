---
schema: knowledge-doc/v1
type: concept
topic: react/core
status: verified
applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, react-19, rendering, commit, state-snapshot, batching, update-queue, keys, strict-mode, purity]
derived-from: [react/core/react-core-deep-dive.md]
ranked-sources: true
---

# React rendering, commit and state snapshots

## Summary
**TL;DR:** React updates the screen in three steps: something triggers a render, React calls your components to work out what the UI (user interface) should be, and React commits only the differences to the DOM (Document Object Model, the browser's tree of page elements). The state a component reads is a fixed snapshot for that render, so a set function queues a new render instead of changing the variable, and the updates made in one event handler are processed together. In development, Strict Mode calls components and updater functions twice to expose code that is not pure.
**Use this when:** a component re-rendered and you want to know why, a state value looks stale right after a set call, a counter adds 1 where you expected 3, state survives (or is lost) when the data behind a component changes, or something runs twice in development only.
**Not this doc:** code that runs after the commit → `react/core/effects.md`; what React shows while data loads, and non-urgent updates → `react/core/suspense-transitions-and-actions.md`; the full list of rules with their exact wording → `react/core/react-19-apis-and-rules.md`; where a piece of state should live → `react/state-management/where-state-belongs.md`.

## Problem
Three beliefs break React code. The first is that calling a set function changes the variable on the next line: it does not, so `setNumber(number + 1)` three times in one handler adds 1, not 3. The second is that "render" means "the browser redraws": in React it means "React calls your component function", which can happen without any DOM change. The third is that a component function runs exactly once per update: in development under Strict Mode it runs twice, and code that changes something outside itself during render then shows a bug that was already there.

## Mental model
**Analogy:** react.dev compares React to a restaurant: components are cooks in the kitchen, React is the waiter, and an update is an order that is delivered to the kitchen (trigger), prepared (render) and placed on the table (commit) ✅[^render-commit]. The waiter does not run to the kitchen at the first dish mentioned: they let the guest finish the whole order first, which is how updates in one event handler are batched ✅[^queueing]. State works like a photograph taken when the render starts: every line of that render, and every event handler created in it, looks at the same photograph, however many new photographs have been ordered since.

**Artifact:** a counter whose handler asks for three updates and gets one:
```jsx
import { useState } from 'react';

export default function Counter() {
  const [number, setNumber] = useState(0);        // the snapshot for this render
  return (
    <>
      <h1>{number}</h1>
      <button onClick={() => {
        setNumber(number + 1);                    // number is 0 here: queues "replace with 1"
        setNumber(number + 1);                    // still 0: queues "replace with 1"
        setNumber(number + 1);                    // still 0: queues "replace with 1"
      }}>+3</button>
    </>
  );
}
```

## How it works
Three actors take part:
- **Your component** — its job: return JSX (JavaScript XML, the HTML-like syntax a component returns) for its current props and state, via a function React calls.
- **React** — its job: decide when to call components, compare the new output with the previous one and change the DOM, via the root created with `createRoot`.
- **The browser** — its job: draw the changed DOM on screen.

1. **Trigger.** A component renders for one of two reasons: it is its initial render, or its state, or the state of one of its ancestors, has been updated. The initial render is triggered by calling `createRoot` with the target DOM node and then its `render` method with your component; after that, updating a component's state with its set function automatically queues a render ✅[^render-commit].
2. **Render.** "Rendering" is React calling your components. On the initial render React calls the root component; on later renders it calls the function component whose state update triggered the render, and it continues recursively into every component that one returns until no nested component is left. During a re-render React calculates which properties changed since the previous render, and does nothing with that information until the commit ✅[^render-commit].
3. **Purity is what makes step 2 safe.** Rendering must always be a pure calculation: given the same inputs a component should always return the same JSX, and it should not change any objects or variables that existed before rendering ✅[^render-commit]. The Rules of React state it as: components must be idempotent (they are assumed to always return the same output for the same props, state and context), a component's props and state are immutable snapshots with respect to a single render, and side effects should not run in render, because React can render components multiple times ✅[^rules].
4. **Commit, then paint.** For the initial render React uses the `appendChild()` DOM API to put the DOM nodes it created on screen; for re-renders it applies the minimal necessary operations, calculated while rendering, to make the DOM match the latest rendering output, and it changes DOM nodes only if there is a difference between renders. After React has updated the DOM, the browser repaints the screen; the React docs call that step "painting" to keep it apart from React's rendering ✅[^render-commit].
5. **State is a snapshot.** Each render's state values are fixed: inside the first render's event handler `number` is always 0, however many times the handler calls the set function. Setting state does not change the variable in the existing render; it requests a new render ✅[^queueing].
6. **Batching.** React waits until all the code in the event handlers has run before it processes the state updates, so the re-render happens only after all the set calls. This lets one handler update several state variables, even from several components, without triggering too many re-renders. React does not batch across multiple intentional events such as clicks: each click is handled separately ✅[^queueing].
7. **The update queue.** A set function accepts a value or an updater function. An updater function such as `n => n + 1` is added to a queue; any other value, such as `5`, adds "replace with 5" to the queue and ignores what is already queued. During the next render React goes through the queue, passing each updater the result of the previous entry, and returns the final value from `useState`. Updater functions run during rendering, so they must be pure and only return the result ✅[^queueing].
8. **Identity and keys.** Normally React preserves a component's state when the same component is rendered in the same spot. A `key` changes that: two components with different keys are treated as two different components that should not share any state, and whenever the key changes React recreates the DOM and resets the state of that component and all of its children ✅[^no-effect]. Keys on list items are rule `JB-F1` in `javascript/best-practices/browser-component-frameworks.md`.
9. **Strict Mode doubles the pure parts in development.** Inside `<StrictMode>`, React calls some functions twice in development, only the ones that should be pure: the component function body (top-level logic, not the code inside event handlers) and the functions passed to `useState`, set functions, `useMemo` or `useReducer` ✅[^strictmode]. For an updater function React discards the second result ✅[^queueing]. In React 19 the second render reuses the `useMemo` and `useCallback` results of the first, and ref callback functions are double-invoked on initial mount, to simulate a mounted component being replaced by a Suspense fallback ✅[^upgrade]. Strict Mode also runs one extra setup and cleanup cycle for every Effect in development ✅[^strictmode]; `react/core/effects.md` explains what that tests. The checks run only in development ✅[^strictmode].

## Worked example
The counter of the Mental model starts at 0. One click on "+3", four variants of the handler ✅[^queueing]:

| Handler body | Queue after the handler | Next render shows | Why |
|---|---|---|---|
| `setNumber(number + 1)` three times | replace with 1, replace with 1, replace with 1 | 1 | `number` is 0 in this render, so each call is `setNumber(0 + 1)` |
| `setNumber(n => n + 1)` three times | three updater functions | 3 | React passes 0 to the first updater, 1 to the second and 2 to the third, and stores 3 |
| `setNumber(number + 5)`, then `setNumber(n => n + 1)` | replace with 5, one updater | 6 | The updater receives 5 |
| `setNumber(number + 5)`, `setNumber(n => n + 1)`, `setNumber(42)` | replace with 5, one updater, replace with 42 | 42 | A plain value ignores what is already queued |

In every variant React calls `Counter` once more after the handler finishes, compares the new JSX with the old, and changes only the text of the `<h1>`.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A parent re-renders every second and its child holds an `<input>` the user typed into | The typed text stays ✅[^render-commit] | React sees the `<input>` in the same place in the JSX as last time and does not touch it or its value ✅[^render-commit] |
| The same component is rendered in the same spot for different data (a profile page for another user) | Its state is kept: in react.dev's example the comment draft is not reset, and it is easy to post a comment on the wrong user's profile ✅[^no-effect] | State belongs to the position in the tree; pass the user ID as a `key` to make React treat it as a different component ✅[^no-effect] |
| A component calls a set function during its own render | React throws away the returned JSX and immediately retries rendering; a condition such as `items !== prevItems` is necessary to avoid loops ✅[^no-effect] | Allowed only for the same component's state: updating another component's state during a render is an error ✅[^no-effect] |
| A render changes an object or variable that existed before it | Confusing bugs and unpredictable behaviour as the codebase grows in complexity ✅[^render-commit] | Rendering should not change objects or variables that existed before it; in development, Strict Mode's double call can help surface mistakes caused by impure functions ✅[^render-commit] |
| The updated component is very high in the tree | Every component nested inside it renders too, which is not optimal for performance ✅[^render-commit] | Recursion is the default; react.dev points to opt-in fixes and says not to optimize prematurely ✅[^render-commit] |
| `<StrictMode>` wraps only part of the app | Checks run only for the components inside it, and React does not re-run Effects an extra time on initial mount ✅[^strictmode] | React only enables behaviours that are possible in production: child Effects firing twice without the parent's cannot happen there ✅[^strictmode] |
| Render time is measured in development | Each component renders twice when Strict Mode is on, so the timings are not the most accurate ✅[^no-effect] | Build for production and test on a device like your users have ✅[^no-effect] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Batching (what React does) | The app runs much faster, and there are no "half-finished" renders where only some variables are updated ✅[^queueing] | The UI is not updated until the event handler, and any code in it, completes ✅[^queueing] |
| Pass a value to a set function | Reads naturally for "set to this" | Based on this render's snapshot, so several calls in one handler do not accumulate ✅[^queueing] |
| Pass an updater function | Each call builds on the queued state ✅[^queueing] | An uncommon need according to react.dev; the function must be pure ✅[^queueing] |

## Takeaways
- Read "render" as "React calls my function", not "the screen changes". The DOM changes only in the commit, and only where the output differs.
- Never expect a state variable to change inside the handler that set it. Compute the next value into a local variable, or pass an updater function. [rule-candidate]
- Keep render pure: no mutation of props, state or anything created before the render, and no side effects. [rule-candidate]
- When a component must start fresh for different data, give it a `key` made from that data's ID. [rule-candidate]
- Treat a development-only double call as a test of purity, not as a bug to switch off.

## Verification status
- Verified: 36 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§1, §3.1 to §3.4, §3.8, §4.1, §6.1, §6.3, §6.5).
- [Render and Commit](https://react.dev/learn/render-and-commit) — React team (react.dev), living. Rank 1. Backs: Mental model analogy, How it works 1 to 4, Edge cases (input, mutation, tree height). [^render-commit]
- [Rules of React](https://react.dev/reference/rules) — React team (react.dev), living. Rank 1. Backs: How it works 3. [^rules]
- [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) — React team (react.dev blog), 2024. Rank 1. Backs: How it works 9 (Strict Mode changes in React 19). [^upgrade]
- [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates) — React team (react.dev), living. Rank 1. Backs: Mental model, How it works 5 to 7 and 9, Worked example, Trade-offs. [^queueing]
- [&lt;StrictMode&gt;](https://react.dev/reference/react/StrictMode) — React team (react.dev), living. Rank 1. Backs: How it works 9, Edge cases (partial Strict Mode). [^strictmode]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: How it works 8, Edge cases (keys, set state during render, measuring). [^no-effect]

## Related
- `react/core/effects.md` — what runs after the commit, and the extra Effect cycle in development.
- `react/core/suspense-transitions-and-actions.md` — updates marked as non-urgent, and what shows while a component waits.
- `react/core/react-19-apis-and-rules.md` — the Rules of React and of Hooks with their exact wording.
- `react/state-management/where-state-belongs.md` — which component should own a piece of state.
- `javascript/best-practices/browser-component-frameworks.md` — rule `JB-F1` (list keys from a stable ID).
- `javascript/async/event-loop-and-async-await.md` — when an event handler's code runs relative to other tasks.
