---
schema: deep-dive/v1
topic: react/core
status: verified
applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: react/core/refs-and-dom-access.md, on: 2026-12-16 }
  - { path: react/core/custom-hooks.md, on: 2026-12-16 }
  - { path: react/core/hydration-and-streaming-ssr.md, on: 2026-12-16 }
  - { path: react/core/server-rendering-apis-reference.md, on: 2026-12-16 }
tags: [react, react-19, useRef, ref-callback, forwardRef, useImperativeHandle, custom-hooks, hydration, hydrateRoot, suppressHydrationWarning, streaming-ssr, renderToPipeableStream, renderToReadableStream, prerender, resume, partial-pre-rendering]
ranked-sources: true
---

# Refs, custom Hooks, hydration and streaming server rendering in React 19

## Summary
**TL;DR:** A ref holds a value React does not track: changing `ref.current` does not re-render the component, and the rule is not to read or write it during rendering except to initialize it ✅[^useref]. A custom Hook shares stateful logic, not state: each call to it is independent of every other call ✅[^hooks]. On the server, React streams a shell and fills in each Suspense boundary later; on the client, `hydrateRoot` attaches React to that HTML and expects the client's first render to produce the same output, so a mismatch is a bug to fix (sections 3.4, 3.5 and 6.3).
**Use this when:** you reach for `useRef`, a ref callback, `forwardRef` or `useImperativeHandle`; you are about to extract a custom Hook; you set up `renderToPipeableStream`, `renderToReadableStream`, `prerender` or the 19.2 `resume` APIs; or a page shows a hydration error.
**Depth:** refs from render to commit and their rules; the ref callback and its React 19 cleanup function; `ref` as a prop; imperative handles; custom Hook naming and design; hydration and mismatches; streaming with a shell, errors and status codes; prerender, postponed state and resume; four common misconceptions refuted. Not covered: class component refs, `createRef` and string refs; Strict Mode's extra ref callback cycle (see `react/core/render-commit-and-state.md`); `renderToString` and `renderToStaticMarkup`; Fragment refs; `use(browser())`; the options `signal` (aborting a render), `nonce`, `onHeaders`, `progressiveChunkSize`, `onBrowserBailout` and `formState`; the `resumeToPipeableStream`, `prerenderToNodeStream`, `resumeAndPrerender` and `resumeAndPrerenderToNodeStream` reference pages in detail (their Web Streams twins stand in for them here).

## 1. Mental model

**Refs.** `useRef` is a React Hook that lets a component reference a value that is not needed for rendering; when code changes `ref.current`, React does not re-render, because a ref is a plain JavaScript object and React does not know it changed ✅[^useref].
Analogy: a ref is a note in the component's pocket. React re-reads props and state on every render but never looks in the pocket. Example: a stopwatch keeps its `setInterval` id in `intervalRef.current`; the id is needed to stop the timer, never to draw the screen.

**Custom Hooks.** A custom Hook is a function whose name starts with `use` and which calls other Hooks (section 5.2). Custom Hooks let components share stateful logic but not state itself ✅[^hooks].
Analogy: a recipe, not a shared pot. Two cooks who follow one recipe each cook their own soup. Example: `useOnlineStatus()` called in a status bar and in a save button gives each component its own `isOnline` variable (section 6.2).

**Hydration.** `hydrateRoot` "attaches" React to HTML that React already rendered in a server environment; server rendering makes an app seem to load faster by showing an HTML snapshot while the JavaScript loads, and showing different content after it loads breaks that illusion ✅[^hydrate].
Analogy: the server delivers a printed photo of the page; hydration wires the live controls onto the photo, which only works where the photo matches what the client would draw. Example: a server that prints "12:00:01" and a client that renders "12:00:02" in the same `<time>` element disagree.

**Streaming.** With a Suspense boundary, React first sends the HTML of the boundary's loading fallback, then, once the data is loaded, the remaining HTML with an inline `<script>` that replaces the fallback ✅[^rps].

**Scope.** React 19.0 to 19.3 and the entry points `react`, `react-dom/client`, `react-dom/server` and `react-dom/static`.

## 2. Concept architecture

| Part | Entry point | What it is |
|---|---|---|
| Ref object | `react` | `useRef(initialValue)` returns an object with a single property, `current`, set at first to `initialValue`; when the object is passed as a JSX `ref` attribute, React sets `current` ✅[^useref] |
| Ref callback | (a function passed to `ref`) | React calls it with the DOM node when it is time to set the ref, and calls the cleanup function it returned when it is time to clear it ✅[^domrefs] |
| `ref` as a prop | `react`, 19.0 | starting in React 19, a function component can access `ref` as a prop; refs passed to class components are not passed as props, because they reference the component instance ✅[^r19] |
| Imperative handle | `useImperativeHandle` (`react`) | makes React give the parent a custom object as the ref's value instead of the DOM node ✅[^domrefs] |
| Custom Hook | (user code) | Hook names must start with `use` followed by a capital letter, and only Hooks and components can call other Hooks ✅[^hooks] |
| `renderToPipeableStream` | `react-dom/server` | renders a React tree to a pipeable Node.js Stream and returns `{ pipe, abort }` ✅[^rps] |
| Shell | (concept) | the part of the app outside any `<Suspense>` boundary ✅[^rps] |
| Static APIs | `react-dom/static` | `prerender` and `resumeAndPrerender` work only where Web Streams exist (browsers, Deno, some modern edge runtimes); `prerenderToNodeStream` and `resumeAndPrerenderToNodeStream` work where Node.js Streams exist ✅[^static] |
| Resume APIs | 19.2 | `react-dom/server` gained `resume` (Web Streams) and `resumeToPipeableStream` (Node Streams), `react-dom/static` gained `resumeAndPrerender` and `resumeAndPrerenderToNodeStream`, and the prerender APIs now return a postponed state for the resume APIs ✅[^r192] |
| Bootstrap scripts | option of the server APIs | `bootstrapScripts` is an array of script URLs to emit; it is one way to include the script that calls `hydrateRoot` (`bootstrapModules` does the same with `<script type="module">` tags), and the page says to omit it if React should not run on the client at all ✅[^rrs] |

How the parts relate: the server half (`react-dom/server`, `react-dom/static`) produces the HTML and the bootstrap script tags; the client half (`hydrateRoot` from `react-dom/client`) is the script those tags load, and it takes over the HTML. Refs and custom Hooks live inside components.

## 3. How it works

### 3.1 When React sets a ref
1. During the first render the DOM nodes do not exist yet, so a DOM ref's `current` is `null`, and during the render of an update the DOM is not updated yet, so it is too early to read refs; React sets `ref.current` during the commit, to `null` for the affected refs before it updates the DOM and to the matching DOM nodes right after ✅[^domrefs].
2. React sets `current` back to `null` when the node is removed from the screen ✅[^useref].

The render and commit phases themselves are in `react/core/render-commit-and-state.md`.

### 3.2 The ref callback's lifecycle
1. When the DOM node is added to the screen, React calls the ref callback with the node; when the node is removed, React calls the cleanup function the callback returned ✅[^common].
2. React also calls the ref callback when a different callback is passed, such as an inline arrow function, which is a new function on every render: on re-render it calls the previous function's cleanup, then calls the next function with the node, and if no cleanup was returned it calls the previous function with `null` instead; so unless the same function reference is passed on every render, the callback is cleaned up and re-created on every re-render ✅[^common].

### 3.3 Custom Hook calls
The code inside a custom Hook re-runs during every re-render of its component, so a custom Hook needs to be pure like a component ✅[^hooks].

### 3.4 A streaming render
1. `onShellReady` (`renderToPipeableStream`) fires right after the initial shell has rendered; the server can set the status code and call `pipe` there, and React then streams the rest of the content with the inline scripts that replace the loading fallbacks ✅[^rps]. With `renderToReadableStream`, the returned Promise resolves to a Readable Web Stream when the shell renders, and is rejected when the shell fails, which is where a fallback shell is sent ✅[^rrs].
2. An error inside a Suspense boundary: React emits the closest boundary's loading fallback into the HTML, gives up rendering that content on the server and retries it on the client; if the client retry also fails, the closest error boundary shows the error, and if it succeeds the user never sees it, but the server `onError` and the client `onRecoverableError` callbacks still fire ✅[^rrs].
3. Since 19.2, React batches the reveals of server-rendered Suspense boundaries for a short time, so that more content appears together, as on the client; before, streamed content replaced each fallback at once ✅[^r192].

### 3.5 Hydration
`hydrateRoot()` expects the rendered content to be identical to the server-rendered content, and the page says to treat mismatches as bugs and fix them ✅[^hydrate]. It gives no guarantee that attribute differences are patched up, for performance: mismatches are rare in most apps, so validating all markup would cost too much ✅[^hydrate]. When an element rendered on the client does not match the element in the server HTML, React forces a client re-render to fix up the content; React 19 skips unexpected tags in `<head>` and `<body>`, such as those inserted by third-party scripts or browser extensions ✅[^r19].

### 3.6 Prerender, postponed state and resume
`prerender` serves static generation: unlike `renderToString`, it waits for all data to load before resolving; to stream content as it loads, the page points to a streaming API such as `renderToReadableStream` ✅[^prerender]. React 19.2 calls the next step "Partial Pre-rendering": pre-render the static parts of an app, serve them from a CDN (content delivery network), and later resume rendering the shell to fill in the dynamic content ✅[^r192]. When a prerender is aborted, every Suspense boundary with incomplete children goes into the prelude in its fallback state ✅[^prerender]. `resume` then re-renders from the root until it finds a component that was not fully pre-rendered; only fully prerendered components (the component and its children) are skipped ✅[^resume]. Section 4.5 shows the calls.

## 4. Worked examples

### 4.1 One ref for a list of nodes
Hooks must only be called at the top level, so a component cannot call `useRef` inside a `map()` call; instead, one ref holds a `Map` from item to DOM node, and each list item's ref callback adds its node and returns a cleanup that deletes it ✅[^domrefs]:

```jsx
const itemsRef = useRef(null);
function getMap() {
  if (!itemsRef.current) itemsRef.current = new Map(); // lazy initialization
  return itemsRef.current;
}
// ...
<li
  key={cat.id}
  ref={node => {
    const map = getMap();
    map.set(cat, node);                // added to the screen
    return () => { map.delete(cat); }; // removed from the screen
  }}
>
```

Input: three cats render, so the `Map` holds three nodes. When one cat leaves the list, its cleanup runs and the `Map` holds two.

### 4.2 A narrow imperative handle
`MyInput` keeps the real `<input>` in its own ref and exposes only two methods:

```jsx
function MyInput({ ref }) {
  const inputRef = useRef(null);
  useImperativeHandle(ref, () => ({
    focus() { inputRef.current.focus(); },
    scrollIntoView() { inputRef.current.scrollIntoView(); },
  }), []);
  return <input ref={inputRef} />;
}
```

A parent holding a ref to `MyInput` can call `focus` and `scrollIntoView`, but has no full access to the `<input>` node ✅[^imph].

### 4.3 A status code for a streamed page
Once streaming starts, the response status code can no longer be set; if the shell fails, the `catch` block runs and can set an error status, and otherwise the app may recover on the client, so the server can send "OK" ✅[^rrs]:

```jsx
async function handler(request) {
  try {
    let didError = false;
    const stream = await renderToReadableStream(<App />, {
      bootstrapScripts: ['/main.js'],
      onError(error) { didError = true; console.error(error); },
    });
    return new Response(stream, { status: didError ? 500 : 200, headers: { 'content-type': 'text/html' } });
  } catch (error) {
    return new Response('<h1>Something went wrong</h1>', { status: 500, headers: { 'content-type': 'text/html' } });
  }
}
```

The `didError` flag only sees errors outside the shell that happened while the initial shell was being generated, so it is not exhaustive; content whose errors must be known can be moved up into the shell ✅[^rrs].

### 4.4 Content that differs on purpose
A component that must show something else on the client can do two-pass rendering with a state variable such as `isClient` that an Effect sets to `true`: the first client pass renders what the server rendered, so nothing mismatches, and a second pass runs synchronously right after hydration ✅[^hydrate].

```jsx
const [isClient, setIsClient] = useState(false);
useEffect(() => { setIsClient(true); }, []);
return <h1>{isClient ? 'Is Client' : 'Is Server'}</h1>;
```

### 4.5 Partial pre-rendering in two steps
```jsx
// First: prerender until the signal aborts.
const controller = new AbortController();
const { prelude, postponed } = await prerender(<App />, { signal: controller.signal });
await savePostponedState(postponed); // send prelude to the client or a CDN

// Later, per request: resume into a server-rendering stream.
const resumeStream = await resume(<App />, await getPostponedState(request));
```

The 19.2 post calls `prerender` with an `AbortController`, saves the postponed state, sends the prelude, and later calls `resume` to continue to a server-rendering stream, or `resumeAndPrerender` to get static HTML ✅[^r192].

## 5. Reference & invariants

### 5.1 Refs
- Do not write or read `ref.current` during rendering, except for initialization ✅[^useref].
- A ref callback returns an optional cleanup function; if it returns none, React calls the callback again with `null` when the ref is detached ✅[^common].
- `useImperativeHandle(ref, createHandle, dependencies?)`: `ref` is the ref the component received as a prop; `createHandle` takes no arguments and returns the handle; when a dependency changes (compared with `Object.is`) or the list is left out, `createHandle` runs again and the new handle is assigned to the ref ✅[^imph].
- Avoid changing DOM nodes React manages: modifying, adding children to or removing children from them can lead to inconsistent visual results or crashes ✅[^domrefs].

### 5.2 Custom Hooks
- A function that calls no Hooks should avoid the `use` prefix and be a regular function; a function that uses at least one Hook should get the prefix and so become a Hook ✅[^hooks].
- Avoid custom "lifecycle" Hooks that wrap the `useEffect` API itself, such as `useMount(fn)`, `useEffectOnce(fn)` and `useUpdateEffect(fn)` ✅[^hooks].
- An event handler passed into a custom Hook and added to an Effect's dependencies makes the Effect reconnect on every re-render; the page wraps it in an Effect Event (`useEffectEvent`) to remove it from the dependencies ✅[^hooks]. `useEffectEvent` itself is in `react/core/effects.md`.

### 5.3 `hydrateRoot`
- Signature: `hydrateRoot(domNode, reactNode, options?)`, from `react-dom/client`; it returns an object with two methods, `render` and `unmount` ✅[^hydrate].
- Options: `onCaughtError` (an Error Boundary caught an error), `onUncaughtError` (no Error Boundary caught it), `onRecoverableError` (React recovered automatically; some such errors carry the original cause as `error.cause`), and `identifierPrefix` (the prefix of `useId` IDs, which must be the same prefix as on the server) ✅[^hydrate].
- `hydrateRoot()` is not supported for an app with no server-rendered HTML; use `createRoot()` there ✅[^hydrate].
- `suppressHydrationWarning={true}` is for a single element whose attribute or text content is unavoidably different, such as a timestamp; it only works one level deep, is an escape hatch not to overuse, and React does not try to patch the text content it silences ✅[^hydrate].

### 5.4 Streaming server APIs

| Option or return | Meaning |
|---|---|
| `onError` | fires on every server error, recoverable or not; by default it only calls `console.error`, an override should still call `console.error`, and it can adjust the status code before the shell is emitted ✅[^rrs] |
| `stream.allReady` | a Promise that resolves when the shell and all other content have rendered; awaiting it (for crawlers and static generation) gives up progressive loading ✅[^rrs] |
| `onShellError` | fires on an error in the initial shell; no bytes have been sent and neither `onShellReady` nor `onAllReady` will be called, so a fallback HTML shell can be sent ✅[^rps] |

- React 19.2 made `renderToReadableStream`, `prerender`, `resume` and `resumeAndPrerender` available in Node.js, but in Node.js the post still highly recommends the Node Streams APIs, because they are much faster there and Web Streams do not support compression by default ✅[^r192].

### 5.5 `prerender` and `resume`
- `prerender` resolves to `prelude`, a Web Stream of HTML, and `postponed`, a JSON-serializable opaque object to pass to `resume` if the prerender did not finish, or `null` when the prelude holds all the content ✅[^prerender].
- `resume(reactNode, postponedState, options?)`: `reactNode` is the node `prerender` was called with, and `postponedState` is the opaque object a prerender API returned, loaded from wherever it was stored ✅[^resume].
- `resume` accepts no `bootstrapScripts`, `bootstrapScriptContent` or `bootstrapModules`, which go to the `prerender` call that produced the postponed state, and no `identifierPrefix`, since the prefix must be the same in `prerender` and `resume` ✅[^resume].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "a ref is just a mutable variable I can read during render"
**Why it is false:** React expects a component body to act like a pure function, and reading or writing a ref during rendering breaks that expectation ✅[^useref].
**Harm:** a value shown as `{ref.current}` in the JSX does not update on click, because setting `ref.current` does not trigger a re-render ✅[^useref]; a DOM ref read during the first render is still `null` (section 3.1).
**Do instead:** read or write refs in event handlers or Effects, and keep information that rendering needs in state ✅[^useref]. Lazily initializing a ref during render is the allowed case, because the result is always the same and the condition runs only during initialization ✅[^useref].

### 6.2 Misconception: "two components using the same custom Hook share its state"
**Why it is false:** the page calls it wrong to think that a single `isOnline` state variable is shared between two components that call `useOnlineStatus`; they hold two completely independent state variables and Effects, which have the same value only because both synchronize with the same external value ✅[^hooks].
**Harm:** each call works like declaring a separate state variable, so a change made through one component's call does not reach the other's ✅[^hooks].
**Do instead:** to share the state itself between components, lift it up and pass it down ✅[^hooks].

### 6.3 Misconception: "hydration mismatches are only warnings" and "`suppressHydrationWarning` fixes them everywhere"
**Why it is false:** React 19's message for a mismatch says the tree will be regenerated on the client ✅[^r19]. `suppressHydrationWarning` silences one element, one level deep, and React does not patch the text it silences (section 5.3).
**Harm:** React recovers from some hydration errors, but they must be fixed like other bugs: at best they cause a slowdown, at worst event handlers get attached to the wrong elements ✅[^hydrate].
**Do instead:** remove the cause. The hydrateRoot page lists extra whitespace around the HTML inside the root node, `typeof window !== 'undefined'` checks and browser-only APIs such as `window.matchMedia` in rendering logic, and different data on server and client ✅[^hydrate]. React 19's message adds `Date.now()` or `Math.random()`, date formatting in the user's locale, changing external data sent without a snapshot, invalid HTML tag nesting, and a browser extension that alters the HTML before React loads ✅[^r19]. For content that differs on purpose, use two-pass rendering (section 4.4).

### 6.4 Misconception: "`forwardRef` is still required in React 19"
**Why it is false:** starting with React 19, `ref` is available as a prop; React 18 and earlier needed `forwardRef` to get it ✅[^imph].
**Harm:** new function components no longer need `forwardRef`, and the React team says it will deprecate and remove `forwardRef` in future versions, with a codemod to move components to the `ref` prop ✅[^r19], so components written with it will have to change when that removal ships. The `ref` prop does not apply to class components (section 2).
**Do instead:** add `ref` to the props the component accepts and pass it to the built-in child element ✅[^useref].

### 6.5 Removing nodes React manages
After a DOM element React manages is removed by hand, using `setState` to show it again leads to a crash, because React no longer knows how to manage that DOM; manual changes are safe only in parts React has no reason to update, such as a `<div>` that is always empty in the JSX ✅[^domrefs].

### 6.6 An implicit return from a ref callback
`<div ref={current => (instance = current)} />` returns the `HTMLDivElement`, so TypeScript, which since React 19 rejects any non-cleanup return from a ref callback, cannot tell whether a cleanup was meant; the fix is a block body, `{ instance = current }`, and the codemod `no-implicit-ref-callback-return` rewrites the pattern ✅[^r19].

### 6.7 Overusing `useImperativeHandle`
Refs are for imperative behaviours that props cannot express, such as scrolling to a node, focusing it, triggering an animation or selecting text; a `Modal` should take `isOpen` as a prop rather than expose `{ open, close }` ✅[^imph].

### 6.8 Lifecycle wrapper Hooks
A `useMount` wrapper hides a missing dependency: the page's example does not react to `roomId` or `serverUrl` changes, and the linter does not warn, because it only checks direct `useEffect` calls ✅[^hooks].

### 6.9 Costs of the server-rendering choices
- Two-pass rendering makes hydration slower, since components render twice, and a UI that changes right after hydration may feel jarring when the JavaScript loads much later than the HTML ✅[^hydrate].
- A single `<Suspense>` boundary at the root leaves a shell that is only a spinner; place the boundaries so the shell is a minimal but complete skeleton of the page ✅[^rps].

### 6.10 Where the sources disagree
- ⚖️ open conflict: is a hydration mismatch a warning or an error? The hydrateRoot reference (Rank 1) says that in development mode React warns about mismatches during hydration ✅[^hydrate]. The React 19 release post (Rank 1) shows the single message React 19 logs as `Uncaught Error: Hydration failed because the server rendered HTML didn't match the client` ✅[^r19]. No Rank 1 page saved for this doc says which form React 19.3 uses; both agree a mismatch is a bug to fix.
  - Lab observation since (react-dom 19.3.1, development build, a text mismatch: an uncaught `Hydration failed…` error, no `console.error`; only `onRecoverableError` when passed): see [hydration-and-streaming-ssr.md](hydration-and-streaming-ssr.md), Edge cases, and `research/nextjs/lab-gaps-2026-12-16/README.md`, run B.
- ⚖️ open conflict: the future of the `null` call to a ref callback that returns no cleanup. The common components reference (Rank 1) says this behaviour will be removed in a future version ✅[^common]; the React 19 post (Rank 1) says calling refs with `null` on unmount will be deprecated in future versions ✅[^r19]. Neither page gives a version.

## References
- [useRef](https://react.dev/reference/react/useRef) — React team (react.dev), living. Rank 1. Backs: Summary, §1, §2, §3.1, §5.1, §6.1, §6.4. [^useref]
- [Manipulating the DOM with Refs](https://react.dev/learn/manipulating-the-dom-with-refs) — React team (react.dev), living. Rank 1. Backs: §2, §3.1, §4.1, §5.1, §6.5. [^domrefs]
- [Common components (e.g. `<div>`)](https://react.dev/reference/react-dom/components/common) — React team (react.dev), living. Rank 1. Backs: §3.2, §5.1, §6.10. [^common]
- [useImperativeHandle](https://react.dev/reference/react/useImperativeHandle) — React team (react.dev), living. Rank 1. Backs: §4.2, §5.1, §6.4, §6.7. [^imph]
- [Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks) — React team (react.dev), living. Rank 1. Backs: Summary, §1, §2, §3.3, §5.2, §6.2, §6.8. [^hooks]
- [hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot) — React team (react.dev), living. Rank 1. Backs: §1, §3.5, §4.4, §5.3, §6.3, §6.9, §6.10. [^hydrate]
- [renderToReadableStream](https://react.dev/reference/react-dom/server/renderToReadableStream) — React team (react.dev), living. Rank 1. Backs: §2, §3.4, §4.3, §5.4. [^rrs]
- [renderToPipeableStream](https://react.dev/reference/react-dom/server/renderToPipeableStream) — React team (react.dev), living. Rank 1. Backs: §1, §2, §3.4, §5.4, §6.9. [^rps]
- [Static React DOM APIs](https://react.dev/reference/react-dom/static) — React team (react.dev), living. Rank 1. Backs: §2. [^static]
- [prerender](https://react.dev/reference/react-dom/static/prerender) — React team (react.dev), living. Rank 1. Backs: §3.6, §5.5. [^prerender]
- [resume](https://react.dev/reference/react-dom/server/resume) — React team (react.dev), living. Rank 1. Backs: §3.6, §5.5. [^resume]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team, 2024. Rank 1. Backs: §2, §3.5, §6.3, §6.4, §6.6, §6.10. [^r19]
- [React 19.2](https://react.dev/blog/2025/10/01/react-19-2) — React team, 2025. Rank 1. Backs: §2, §3.4, §3.6, §4.5, §5.4. [^r192]

## Related
- `react/core/render-commit-and-state.md`: render and commit, state snapshots, Strict Mode double calls (including the extra ref callback cycle).
- `react/core/effects.md`: Effects, cleanup, dependencies, `useEffectEvent`.
- `react/core/suspense-transitions-and-actions.md`: Suspense, Transitions and Actions on the client.
- `react/core/react-19-apis-and-rules.md`: the 19.3 API inventory and the Rules of Hooks.
- `react/core/upgrade-react-18-to-19.md`: the 18 to 19 changes, including `forwardRef`, ref callback cleanup and `useRef` requiring an argument.
- `react/core/react-compiler.md`: custom Hooks under the React Compiler.
- `nextjs/rendering-and-routing/rendering-modes-and-streaming.md` and `nextjs/rendering-and-routing/server-and-client-components.md`: streaming and hydration in Next.js.
- `react/data-fetching/client-cache-with-nextjs-app-router.md` and `react/state-management/stores-with-server-components.md`: hydrating client caches and stores.
- `javascript/best-practices/browser-component-frameworks.md`: `'use client'` placement and hydration cost (`JB-F9`).
