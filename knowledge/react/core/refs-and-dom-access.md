---
schema: knowledge-doc/v1
type: concept
topic: react/core
status: verified
applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, react-19, useRef, refs, ref-callback, ref-cleanup, ref-as-prop, forwardRef, useImperativeHandle, dom]
derived-from: [react/core/refs-hooks-and-hydration-deep-dive.md]
ranked-sources: true
---

# React refs and DOM access: `useRef`, ref callbacks, `ref` as a prop and imperative handles

## Summary
**TL;DR:** A ref is a plain object with one property, `current`, that React keeps between renders but does not watch, so changing it never re-renders the component; do not read or write `ref.current` while the component renders, except to initialize it. React puts DOM nodes into refs during the commit, and in React 19 a function component receives `ref` as an ordinary prop and a ref callback can return a cleanup function.
**Use this when:** you store a timer id, a DOM node or another value that the screen does not show; you pass a ref to your own component; you write a ref callback or `useImperativeHandle`; or a value read from a ref is `null` or out of date.
**Not this doc:** the render and commit phases in general, and Strict Mode's extra calls → `react/core/render-commit-and-state.md`; the 18 → 19 ref changes as an upgrade checklist (`forwardRef`, string refs, `useRef` needing an argument, TypeScript) → `react/core/upgrade-react-18-to-19.md`; the full research notes → `react/core/refs-hooks-and-hydration-deep-dive.md`.

## Problem
A ref looks like a mutable variable that survives re-renders, so it gets used like state: a click count shown as `{countRef.current}` stays at 0 on the screen while the real count climbs. The opposite mistake reads a DOM ref while the component renders and gets `null`, because the node does not exist yet. A third mistake changes DOM nodes that React manages (removing a `<p>` by hand, for example) and later crashes when React tries to show that node again. Each of these comes from not knowing when React reads, writes and ignores a ref.

## Mental model
**Analogy:** a ref is a sticky note in the component's pocket. React re-reads props and state each time it draws the component, but it never looks in the pocket, so writing a new number on the note changes nothing on screen. For a DOM ref, React itself slips the real DOM (Document Object Model, the browser's tree of page elements) node into the pocket once the node is on the page, and takes it out again when the node leaves.

**Artifact:** a stopwatch keeps the interval id in a ref, because the id is needed to stop the timer but never to draw the screen:
```jsx
import { useRef } from 'react';

function Stopwatch() {
  const intervalRef = useRef(0);          // { current: 0 }, the same object on every render

  function handleStartClick() {
    intervalRef.current = setInterval(() => { /* tick */ }, 1000); // no re-render
  }
  function handleStopClick() {
    clearInterval(intervalRef.current);   // read in an event handler, not during render
  }
  // ...
}
```

## How it works
Three actors take part:
- **Your component** — its job: create the ref and decide where it is read and written, via `useRef` and the `ref` attribute in JSX (JavaScript XML, the HTML-like syntax components return).
- **React** — its job: keep the ref object between renders and fill DOM refs, via its render and commit phases.
- **The browser DOM** — its job: hold the real nodes that a DOM ref points to, via the node objects React creates.

```
render (your component runs)        commit (React updates the DOM)            later
─────────────────────────────       ──────────────────────────────────        ─────────────────────
useRef(0) → same { current }        1. affected ref.current = null            event handlers and
DOM ref.current: null (1st          2. DOM updated                            Effects read and write
render) or the old node             3. ref.current = new node;                ref.current
→ do not read or write here            ref callbacks called with the node
```

1. **Creating the ref.** `useRef(initialValue)` returns an object with a single property, `current`, set at first to `initialValue`; on the next renders it returns the same object, and the argument is ignored after the initial render ✅[^useref].
2. **Changing it.** When code changes `ref.current`, React does not re-render the component, because a ref is a plain JavaScript object and React is not aware of the change ✅[^useref]. The new value is there at once: after `ref.current = 5`, `console.log(ref.current)` prints 5, unlike state, which acts like a snapshot for every render ✅[^refvalues].
3. **The render rule.** Do not write or read `ref.current` during rendering, except for initialization ✅[^useref]. React expects the body of a component to behave like a pure function, and reading or writing a ref during rendering breaks that expectation; read or write refs from event handlers or Effects instead ✅[^useref].
4. **DOM refs.** When a ref object is passed as the `ref` attribute of a JSX node, React sets `ref.current` to that DOM node after it creates the node and puts it on the screen, and sets it back to `null` when the node is removed from the screen ✅[^useref]. During the first render the node does not exist yet, so `ref.current` is `null`; during the render of an update the DOM is not updated yet; React sets `ref.current` during the commit, first to `null` for the affected refs before it updates the DOM and to the matching nodes right after ✅[^domrefs].
5. **Ref callbacks.** A function passed to `ref` is a ref callback: React calls it with the DOM node when the node is added to the screen, and calls the cleanup function it returned when the node is removed ✅[^common]. React 19 added these cleanup functions ✅[^common], and they also work for refs to class components and for `useImperativeHandle` ✅[^r19]. When a different callback is passed on a re-render (an inline arrow function is a new function every render), React calls the previous function's cleanup and then the next function with the node; if no cleanup was returned, it calls the previous function with `null` instead ✅[^common].
6. **`ref` as a prop.** Starting in React 19, a function component can access `ref` as a prop; refs passed to class components are not passed as props, since they reference the component instance ✅[^r19]. Your own components do not expose their inner DOM nodes by default: the component adds `ref` to the props it accepts and passes it to a built-in child such as `<input>` ✅[^useref].
7. **Imperative handles.** `useImperativeHandle` makes React give the parent your own object as the ref's value instead of the DOM node ✅[^domrefs]. Its form is `useImperativeHandle(ref, createHandle, dependencies?)`: `ref` is the ref received as a prop, `createHandle` takes no arguments and returns the handle, and when a dependency changes (compared with `Object.is`) or the list is left out, `createHandle` runs again and the new handle is assigned to the ref ✅[^imph].

## Worked example
A list of 10 cats, each an `<li>` with an image, and three buttons (Neo, Millie, Bella) that scroll to cats 0, 5 and 8. A component cannot call `useRef` once per item, because Hooks must only be called at the top level, not inside a `map()` call ✅[^domrefs]. Instead, one ref holds a `Map` from each cat to its node, and each item's ref callback keeps the `Map` up to date ✅[^domrefs]:

```jsx
function CatFriends({ catList }) {               // catList: 10 items, ids 0 to 9
  const itemsRef = useRef(null);
  const getMap = () => (itemsRef.current ??= new Map()); // created on first use, not during render

  function scrollToCat(cat) {
    getMap().get(cat).scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }

  return (
    <>
      <button onClick={() => scrollToCat(catList[5])}>Millie</button>
      <ul>
        {catList.map(cat => (
          <li key={cat.id} ref={node => {
            getMap().set(cat, node);              // the node was added to the screen
            return () => getMap().delete(cat);    // the node was removed
          }}>
            <img src={cat.imageUrl} />
          </li>
        ))}
      </ul>
    </>
  );
}
```

| Step | Who acts | `Map` size |
|---|---|---|
| First commit | React calls 10 ref callbacks, one per `<li>` | 10 |
| Click "Millie" | The event handler reads the node of `catList[5]` and scrolls it into view | 10 |
| A later re-render | Each inline callback is a new function, so React runs the 10 old cleanups and calls the 10 new callbacks ✅[^common] | 10 after the commit |
| One cat leaves the list | React runs that item's cleanup | 9 |

The `Map` is read only in the event handler, never while the list renders, which keeps to the render rule (How it works 3).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A click count kept in a ref and shown as `{ref.current}` | The number on the screen does not update on click ✅[^useref] | Setting `ref.current` does not trigger a re-render; information used for rendering belongs in state ✅[^useref] |
| `if (playerRef.current === null) playerRef.current = new VideoPlayer();` in the component body | Allowed ✅[^useref] | The result is always the same and the condition only runs during initialization, so it is fully predictable ✅[^useref] |
| `<MyInput ref={inputRef} />` where `MyInput` does not accept `ref` | The console can show `TypeError: Cannot read properties of null` ✅[^useref] | Your own components do not expose refs to their inner DOM nodes until they pass `ref` on (How it works 6) ✅[^useref] |
| An inline arrow function as the ref callback | The callback is cleaned up and re-created during every re-render ✅[^common] | Only the same function reference on every render avoids it ✅[^common] |
| `ref={current => (instance = current)}` in TypeScript | Rejected: since ref cleanup functions exist, any other return value from a ref callback is rejected by TypeScript ✅[^r19] | Write a block body; the codemod is in `react/core/upgrade-react-18-to-19.md` |
| A node React manages is removed by hand, then `setState` shows it again | A crash ✅[^domrefs] | React no longer knows how to manage that DOM; changes by hand are safe only in parts React has no reason to update, such as a `<div>` that is always empty in the JSX ✅[^domrefs] |
| A parent receives the raw `<input>` node | It can call `focus()`, but it can also do something else, such as change the node's CSS (Cascading Style Sheets) styles ✅[^domrefs] | Expose a narrower handle with `useImperativeHandle` when that matters (Trade-offs) |
| A `Modal` exposes `{ open, close }` through a handle | Overuse of refs ✅[^imph] | Refs are for imperative behaviours that props cannot express, such as scrolling, focusing, triggering an animation or selecting text; take `isOpen` as a prop instead ✅[^imph] |
| Strict Mode in development | Ref callbacks run twice ✅[^domrefs] | A stress test of the cleanup; see `react/core/render-commit-and-state.md` |
| `forwardRef` in new code | New function components no longer need it ✅[^r19] | Starting with React 19, `ref` is available as a prop; React 18 and earlier needed `forwardRef` to get it ✅[^imph]. The React team says future versions will deprecate and remove `forwardRef` ✅[^r19] |
| ⚖️ open conflict: the future of the `null` call to a ref callback that returns no cleanup | The common components reference (Rank 1) says this behaviour will be removed in a future version ✅[^common]; the React 19 post (Rank 1) says calling refs with `null` when unmounting will be deprecated in future versions ✅[^r19] | Neither page gives a version; returning a cleanup function avoids the `null` call either way ✅[^r19] |
| Today's behaviour on unmount, next to the open conflict above (lab run, react and react-dom 19.3.1, development build, no `<StrictMode>`) | A ref callback that returned nothing was called with the `<p>` node on mount and with `null` on unmount; one that returned a cleanup function was called with its node on mount and, on unmount, only the cleanup function ran, with no `null` call ✅[^lab] | It matches How it works 5 on 19.3.1; it shows only current behaviour, not when the `null` call will be removed or deprecated, so the open conflict above stays open |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| A ref for a value the screen does not show | Changing it does not re-render; it can be changed outside rendering ✅[^refvalues] | It should not be read or written during rendering ✅[^refvalues]; if much of your application logic and data flow relies on refs, react.dev suggests rethinking the approach ✅[^refvalues] |
| State for the same value | Changing it re-renders, and it can be read at any time ✅[^refvalues] | Each render has its own snapshot of state, which does not update synchronously ✅[^refvalues] |
| Pass the `ref` straight to the inner DOM node | The parent can call `focus()` on the node ✅[^domrefs] | The parent can also do something else, for example change the node’s CSS styles ✅[^domrefs] |
| Expose a handle with `useImperativeHandle` | The parent gets only the methods you choose, such as `focus` and `scrollIntoView`, and no full access to the `<input>` node ✅[^imph] | One more Hook and a dependency list to keep correct (How it works 7) |

## Takeaways
- Keep a value in a ref only when the screen never shows it; anything rendered belongs in state. [rule-candidate]
- Read and write `ref.current` in event handlers and Effects, never in the component body, except for a one-time lazy initialization. [rule-candidate]
- Return a cleanup function from every ref callback that registers something, instead of relying on the `null` call. [rule-candidate]
- In React 19 code, accept `ref` as a prop; do not add new `forwardRef` wrappers.
- Prefer a prop to an imperative handle; when a handle is needed, expose only the methods the parent must call.
- Do not add, remove or change children of DOM nodes React manages.

## Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/core/refs-hooks-and-hydration-deep-dive.md` — the deep dive this doc was distilled from (§1, §2, §3.1, §3.2, §4.1, §4.2, §5.1, §6.1, §6.4 to §6.7, §6.10); the run's saved pages are in `research/react/refs-hooks-and-hydration-2026-12-16/cache/`.
- `research/nextjs/lab-gaps-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run C; raw output in `out/C-ref-callbacks.txt`): react and react-dom 19.3.1, development build bundled with esbuild 0.28.2, `createRoot` in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. Two `<p>` elements with module-level ref callbacks, one returning nothing and one returning a cleanup, were mounted and then removed with `setState(false)`. `<StrictMode>` and object refs were not run. Backs: Edge cases (unmount calls). [^lab]
- [useRef](https://react.dev/reference/react/useRef) — React team (react.dev), living. Rank 1. Backs: Summary, How it works 1 to 4 and 6, Edge cases. [^useref]
- [Referencing Values with Refs](https://react.dev/learn/referencing-values-with-refs) — React team (react.dev), living. Rank 1. Backs: How it works 2, Trade-offs (refs and state compared). [^refvalues]
- [Manipulating the DOM with Refs](https://react.dev/learn/manipulating-the-dom-with-refs) — React team (react.dev), living. Rank 1. Backs: How it works 4 and 7, Worked example, Edge cases, Trade-offs. [^domrefs]
- [Common components (e.g. `<div>`)](https://react.dev/reference/react-dom/components/common) — React team (react.dev), living. Rank 1. Backs: How it works 5, Worked example, Edge cases (inline callbacks, open conflict). [^common]
- [useImperativeHandle](https://react.dev/reference/react/useImperativeHandle) — React team (react.dev), living. Rank 1. Backs: How it works 7, Edge cases, Trade-offs. [^imph]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team, 2024. Rank 1. Backs: How it works 5 and 6, Edge cases (TypeScript returns, `forwardRef`, open conflict). [^r19]

## Related
- `react/core/render-commit-and-state.md` — the render and commit phases, and Strict Mode's extra ref callback cycle.
- `react/core/effects.md` — Effects, the other place where refs may be read and written.
- `react/core/upgrade-react-18-to-19.md` — the 18 → 19 ref changes with their codemods.
- `react/core/custom-hooks.md` — sharing logic, including Hooks that take a ref.
- `react/core/react-19-apis-and-rules.md` — the Rules of Hooks (why `useRef` cannot go inside `map()`).
