# Joined judge input: 2 typed docs of knowledge/react/ (round 3)

This file joins 2 `knowledge-doc/v1` docs so that one judge can check the added claims left unsampled by rounds 1 and 2 (round 3); each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. `claims.json` lists the claims to ground, each with its doc.


## [D1] React refs and DOM access: `useRef`, ref callbacks, `ref` as a prop and imperative handles
Doc D1: `knowledge/react/core/refs-and-dom-access.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]

## [D1] Summary
**TL;DR:** A ref is a plain object with one property, `current`, that React keeps between renders but does not watch, so changing it never re-renders the component; do not read or write `ref.current` while the component renders, except to initialize it. React puts DOM nodes into refs during the commit, and in React 19 a function component receives `ref` as an ordinary prop and a ref callback can return a cleanup function.
**Use this when:** you store a timer id, a DOM node or another value that the screen does not show; you pass a ref to your own component; you write a ref callback or `useImperativeHandle`; or a value read from a ref is `null` or out of date.
**Not this doc:** the render and commit phases in general, and Strict Mode's extra calls → `react/core/render-commit-and-state.md`; the 18 → 19 ref changes as an upgrade checklist (`forwardRef`, string refs, `useRef` needing an argument, TypeScript) → `react/core/upgrade-react-18-to-19.md`; the full research notes → `react/core/refs-hooks-and-hydration-deep-dive.md`.

## [D1] Problem
A ref looks like a mutable variable that survives re-renders, so it gets used like state: a click count shown as `{countRef.current}` stays at 0 on the screen while the real count climbs. The opposite mistake reads a DOM ref while the component renders and gets `null`, because the node does not exist yet. A third mistake changes DOM nodes that React manages (removing a `<p>` by hand, for example) and later crashes when React tries to show that node again. Each of these comes from not knowing when React reads, writes and ignores a ref.

## [D1] Mental model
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

## [D1] How it works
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

1. **Creating the ref.** `useRef(initialValue)` returns an object with a single property, `current`, set at first to `initialValue`; on the next renders it returns the same object, and the argument is ignored after the initial render ✅[^D1-useref].
2. **Changing it.** When code changes `ref.current`, React does not re-render the component, because a ref is a plain JavaScript object and React is not aware of the change ✅[^D1-useref]. The new value is there at once: after `ref.current = 5`, `console.log(ref.current)` prints 5, unlike state, which acts like a snapshot for every render ✅[^D1-refvalues].
3. **The render rule.** Do not write or read `ref.current` during rendering, except for initialization ✅[^D1-useref]. React expects the body of a component to behave like a pure function, and reading or writing a ref during rendering breaks that expectation; read or write refs from event handlers or Effects instead ✅[^D1-useref].
4. **DOM refs.** When a ref object is passed as the `ref` attribute of a JSX node, React sets `ref.current` to that DOM node after it creates the node and puts it on the screen, and sets it back to `null` when the node is removed from the screen ✅[^D1-useref]. During the first render the node does not exist yet, so `ref.current` is `null`; during the render of an update the DOM is not updated yet; React sets `ref.current` during the commit, first to `null` for the affected refs before it updates the DOM and to the matching nodes right after ✅[^D1-domrefs].
5. **Ref callbacks.** A function passed to `ref` is a ref callback: React calls it with the DOM node when the node is added to the screen, and calls the cleanup function it returned when the node is removed ✅[^D1-common]. React 19 added these cleanup functions ✅[^D1-common], and they also work for refs to class components and for `useImperativeHandle` ✅[^D1-r19]. When a different callback is passed on a re-render (an inline arrow function is a new function every render), React calls the previous function's cleanup and then the next function with the node; if no cleanup was returned, it calls the previous function with `null` instead ✅[^D1-common].
6. **`ref` as a prop.** Starting in React 19, a function component can access `ref` as a prop; refs passed to class components are not passed as props, since they reference the component instance ✅[^D1-r19]. Your own components do not expose their inner DOM nodes by default: the component adds `ref` to the props it accepts and passes it to a built-in child such as `<input>` ✅[^D1-useref].
7. **Imperative handles.** `useImperativeHandle` makes React give the parent your own object as the ref's value instead of the DOM node ✅[^D1-domrefs]. Its form is `useImperativeHandle(ref, createHandle, dependencies?)`: `ref` is the ref received as a prop, `createHandle` takes no arguments and returns the handle, and when a dependency changes (compared with `Object.is`) or the list is left out, `createHandle` runs again and the new handle is assigned to the ref ✅[^D1-imph].

## [D1] Worked example
A list of 10 cats, each an `<li>` with an image, and three buttons (Neo, Millie, Bella) that scroll to cats 0, 5 and 8. A component cannot call `useRef` once per item, because Hooks must only be called at the top level, not inside a `map()` call ✅[^D1-domrefs]. Instead, one ref holds a `Map` from each cat to its node, and each item's ref callback keeps the `Map` up to date ✅[^D1-domrefs]:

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
| A later re-render | Each inline callback is a new function, so React runs the 10 old cleanups and calls the 10 new callbacks ✅[^D1-common] | 10 after the commit |
| One cat leaves the list | React runs that item's cleanup | 9 |

The `Map` is read only in the event handler, never while the list renders, which keeps to the render rule (How it works 3).

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
| A click count kept in a ref and shown as `{ref.current}` | The number on the screen does not update on click ✅[^D1-useref] | Setting `ref.current` does not trigger a re-render; information used for rendering belongs in state ✅[^D1-useref] |
| `if (playerRef.current === null) playerRef.current = new VideoPlayer();` in the component body | Allowed ✅[^D1-useref] | The result is always the same and the condition only runs during initialization, so it is fully predictable ✅[^D1-useref] |
| `<MyInput ref={inputRef} />` where `MyInput` does not accept `ref` | The console can show `TypeError: Cannot read properties of null` ✅[^D1-useref] | Your own components do not expose refs to their inner DOM nodes until they pass `ref` on (How it works 6) ✅[^D1-useref] |
| An inline arrow function as the ref callback | The callback is cleaned up and re-created during every re-render ✅[^D1-common] | Only the same function reference on every render avoids it ✅[^D1-common] |
| `ref={current => (instance = current)}` in TypeScript | Rejected: since ref cleanup functions exist, any other return value from a ref callback is rejected by TypeScript ✅[^D1-r19] | Write a block body; the codemod is in `react/core/upgrade-react-18-to-19.md` |
| A node React manages is removed by hand, then `setState` shows it again | A crash ✅[^D1-domrefs] | React no longer knows how to manage that DOM; changes by hand are safe only in parts React has no reason to update, such as a `<div>` that is always empty in the JSX ✅[^D1-domrefs] |
| A parent receives the raw `<input>` node | It can call `focus()`, but it can also do something else, such as change the node's CSS (Cascading Style Sheets) styles ✅[^D1-domrefs] | Expose a narrower handle with `useImperativeHandle` when that matters (Trade-offs) |
| A `Modal` exposes `{ open, close }` through a handle | Overuse of refs ✅[^D1-imph] | Refs are for imperative behaviours that props cannot express, such as scrolling, focusing, triggering an animation or selecting text; take `isOpen` as a prop instead ✅[^D1-imph] |
| Strict Mode in development | Ref callbacks run twice ✅[^D1-domrefs] | A stress test of the cleanup; see `react/core/render-commit-and-state.md` |
| `forwardRef` in new code | New function components no longer need it ✅[^D1-r19] | Starting with React 19, `ref` is available as a prop; React 18 and earlier needed `forwardRef` to get it ✅[^D1-imph]. The React team says future versions will deprecate and remove `forwardRef` ✅[^D1-r19] |
| ⚖️ open conflict: the future of the `null` call to a ref callback that returns no cleanup | The common components reference (Rank 1) says this behaviour will be removed in a future version ✅[^D1-common]; the React 19 post (Rank 1) says calling refs with `null` when unmounting will be deprecated in future versions ✅[^D1-r19] | Neither page gives a version; returning a cleanup function avoids the `null` call either way ✅[^D1-r19] |
| Today's behaviour on unmount, next to the open conflict above (lab run, react and react-dom 19.3.1, development build, no `<StrictMode>`) | A ref callback that returned nothing was called with the `<p>` node on mount and with `null` on unmount; one that returned a cleanup function was called with its node on mount and, on unmount, only the cleanup function ran, with no `null` call ✅[^D1-lab] | It matches How it works 5 on 19.3.1; it shows only current behaviour, not when the `null` call will be removed or deprecated, so the open conflict above stays open |

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| A ref for a value the screen does not show | Changing it does not re-render; it can be changed outside rendering ✅[^D1-refvalues] | It should not be read or written during rendering ✅[^D1-refvalues]; if much of the logic relies on refs, react.dev suggests rethinking the approach ✅[^D1-refvalues] |
| State for the same value | Changing it re-renders, and it can be read at any time ✅[^D1-refvalues] | Each render has its own snapshot of state, which does not update synchronously ✅[^D1-refvalues] |
| Pass the `ref` straight to the inner DOM node | The parent can call `focus()` on the node ✅[^D1-domrefs] | The parent can also do anything else to the node ✅[^D1-domrefs] |
| Expose a handle with `useImperativeHandle` | The parent gets only the methods you choose, such as `focus` and `scrollIntoView`, and no full access to the `<input>` node ✅[^D1-imph] | One more Hook and a dependency list to keep correct (How it works 7) |

## [D1] Takeaways
- Keep a value in a ref only when the screen never shows it; anything rendered belongs in state. [rule-candidate]
- Read and write `ref.current` in event handlers and Effects, never in the component body, except for a one-time lazy initialization. [rule-candidate]
- Return a cleanup function from every ref callback that registers something, instead of relying on the `null` call. [rule-candidate]
- In React 19 code, accept `ref` as a prop; do not add new `forwardRef` wrappers.
- Prefer a prop to an imperative handle; when a handle is needed, expose only the methods the parent must call.
- Do not add, remove or change children of DOM nodes React manages.

## [D1] Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] React server rendering and hydration APIs: entry points, options and returns
Doc D2: `knowledge/react/core/server-rendering-apis-reference.md` · type: reference · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]

## [D2] Summary
**TL;DR:** Streaming server rendering lives in `react-dom/server` (`renderToPipeableStream` for Node.js Streams, `renderToReadableStream` for Web Streams, and the 19.2 `resume` APIs), static generation in `react-dom/static` (`prerender` and its relatives), and hydration in `react-dom/client` (`hydrateRoot`). This page lists what each returns, which options it takes, and which release added it where the sources say so.
**Use this when:** you wire a server entry or a client entry by hand and need an option name, a callback's timing, a return shape, or whether an API exists in your React version and runtime.
**Not this doc:** how streaming and hydration work, mismatches and status codes → `react/core/hydration-and-streaming-ssr.md`; the full `react` and `react-dom` API list → `react/core/react-19-apis-and-rules.md`; `ReactDOM.hydrate` and other removed APIs → `react/core/upgrade-react-18-to-19.md`.

## [D2] Scope
The server rendering, static generation and hydration entry points of `react-dom` 19.0 to 19.3, with the options and returns their react.dev reference pages (labelled v19.3, read 2026-12-16) give, and the release that added an API where the React 19 and React 19.2 posts name one. SSR is server-side rendering; SSG is static site generation; the shell is the part of the app outside any `<Suspense>` boundary; Node.js Streams and Web Streams are the two stream interfaces (Node's own `stream` module, and the `ReadableStream` standard found in browsers, Deno and some modern edge runtimes). Left out: `renderToString` and `renderToStaticMarkup`, and the options `formState`, `importMap`, `maxHeadersLength`, `namespaceURI`, `nonce`, `onHeaders`, `onBrowserBailout` and `progressiveChunkSize`. A dash (—) in the Added column means the saved pages give no release for that API.

## [D2] Catalog
### Entry points

| API | Package | Runs where | Returns | Added |
|---|---|---|---|---|
| `renderToPipeableStream(reactNode, options?)` | `react-dom/server` | Node.js only; environments with Web Streams should use `renderToReadableStream` ✅[^D2-rps] | `{ pipe, abort }`: `pipe` writes the HTML into a Writable Node.js Stream, `abort` stops server rendering and leaves the rest to the client ✅[^D2-rps] | — |
| `renderToReadableStream(reactNode, options?)` | `react-dom/server` | Web Streams ✅[^D2-rrs]; also Node.js since 19.2 ✅[^D2-r192] | A Promise that resolves to a Readable Web Stream if the shell renders and rejects if the shell fails; the stream has an `allReady` Promise ✅[^D2-rrs] | — |
| `resume(reactNode, postponedState, options?)` | `react-dom/server` | Web Streams; on Node.js the page points to `resumeToPipeableStream` ✅[^D2-resume]; available in Node.js since 19.2 ✅[^D2-r192] | A Promise that resolves to a Readable Web Stream if a shell was produced and rejects with the error if the shell fails; the stream has `allReady` ✅[^D2-resume] | 19.2 ✅[^D2-r192] |
| `resumeToPipeableStream` | `react-dom/server` | Node.js Streams ✅[^D2-r192] | — (its page was not saved) | 19.2 ✅[^D2-r192] |
| `prerender(reactNode, options?)` | `react-dom/static` | Web Streams: browsers, Deno and some modern edge runtimes; Node.js has it for compatibility, but it is not recommended there due to worse performance ✅[^D2-static] | A Promise of `{ prelude, postponed }`; rejected if rendering fails ✅[^D2-prerender] | 19.0 ✅[^D2-r19]; returns a postponed state since 19.2 ✅[^D2-r192] |
| `prerenderToNodeStream` | `react-dom/static` | Node.js Streams ✅[^D2-static] | — (its page was not saved) | 19.0 ✅[^D2-r19] |
| `resumeAndPrerender` | `react-dom/static` | Web Streams ✅[^D2-static] | In the 19.2 post's example, an object with `prelude`, the complete HTML for SSG ✅[^D2-r192] | 19.2 ✅[^D2-r192] |
| `resumeAndPrerenderToNodeStream` | `react-dom/static` | Node.js Streams ✅[^D2-static] | — (its page was not saved) | 19.2 ✅[^D2-r192] |
| `hydrateRoot(domNode, reactNode, options?)` | `react-dom/client` | The browser | An object with two methods, `render` and `unmount` ✅[^D2-hydrate] | — |

### Options of the server and static APIs

| Option | Taken by | Meaning |
|---|---|---|
| `bootstrapScripts` | `renderToPipeableStream`, `renderToReadableStream`, `prerender`; not `resume` | An array of URL strings for `<script>` tags to emit; use it to include the `<script>` that calls `hydrateRoot`, and omit it if React should not run on the client at all ✅[^D2-rrs] |
| `bootstrapModules` | the same; not `resume` | Like `bootstrapScripts`, but emits `<script type="module">` ✅[^D2-rrs] |
| `bootstrapScriptContent` | the same; not `resume` | A string placed in an inline `<script>` tag ✅[^D2-rrs] |
| `identifierPrefix` | `renderToPipeableStream`, `renderToReadableStream`, `prerender`; not `resume` | The prefix of the IDs `useId` generates; must be the same prefix as passed to `hydrateRoot` ✅[^D2-rps] |
| `onError` | all of them, `resume` included | Fires on every server error, recoverable or not; by default it only calls `console.error`, and an override that logs crash reports should still call `console.error` ✅[^D2-rrs] ✅[^D2-resume]; on the streaming APIs it can also adjust the status code before the shell is emitted ✅[^D2-rrs] |
| `onShellReady` | `renderToPipeableStream` | Fires right after the initial shell has rendered; set the status code and call `pipe` here to start streaming ✅[^D2-rps] |
| `onShellError` | `renderToPipeableStream` | Fires on an error in the initial shell, with the error; no bytes have been emitted, and neither `onShellReady` nor `onAllReady` will be called, so a fallback HTML shell can be sent ✅[^D2-rps] |
| `onAllReady` | `renderToPipeableStream` | Fires when all rendering is complete, shell and other content; for crawlers and static generation, at the cost of progressive loading ✅[^D2-rps] |
| `signal` | `renderToReadableStream`, `prerender`, `resume` | An abort signal: aborting stops server rendering (or prerendering) and leaves the rest to the client ✅[^D2-rrs] ✅[^D2-prerender] |

### Return values and the hand-over from prerender to resume

| Item | From | Meaning |
|---|---|---|
| `allReady` | the stream of `renderToReadableStream` or `resume` | A Promise that resolves when all rendering is complete; awaiting it before responding gives up progressive loading, and the stream then holds the final HTML ✅[^D2-rrs] |
| `prelude` | `prerender` | A Web Stream of HTML, sent in chunks or read into a string ✅[^D2-prerender] |
| `postponed` | `prerender` | A JSON-serializable, opaque object to pass to `resume` if the prerender did not finish; `null` when the prelude holds all the content and no resume is needed ✅[^D2-prerender] |
| `reactNode` | parameter of `resume` | The node `prerender` was called with ✅[^D2-resume] |
| `postponedState` | parameter of `resume` | The opaque object a prerender API returned, loaded from wherever it was stored ✅[^D2-resume] |

### `hydrateRoot` options

| Option | Called or used when |
|---|---|
| `onCaughtError` | An Error Boundary catches an error; called with the error and an `errorInfo` holding the `componentStack` ✅[^D2-hydrate] |
| `onUncaughtError` | An error is thrown and no Error Boundary catches it ✅[^D2-hydrate] |
| `onRecoverableError` | React recovers from an error automatically; some such errors carry the original cause as `error.cause` ✅[^D2-hydrate] |
| `identifierPrefix` | The prefix of `useId` IDs; must be the same prefix as on the server ✅[^D2-hydrate] |

## [D2] Lookup notes
- **`resume` takes no bootstrap options.** `bootstrapScripts`, `bootstrapScriptContent` and `bootstrapModules` go to the `prerender` call that produced the postponed state, and `identifierPrefix` is not accepted because it must be the same in `prerender` and `resume` ✅[^D2-resume].
- **`prerender` is not a streaming render.** It waits for all data to load before resolving, unlike `renderToString`; to stream content as it loads, the page points to a streaming SSR API such as `renderToReadableStream` ✅[^D2-prerender]. The React 19 post says the same of both prerender APIs: they do not support streaming content as it loads ✅[^D2-r19].
- **Pick the stream type by runtime.** On Node.js the 19.2 post still highly recommends `renderToPipeableStream`, `resumeToPipeableStream`, `prerenderToNodeStream` and `resumeAndPrerenderToNodeStream`, because Node Streams are much faster there and Web Streams do not support compression by default ✅[^D2-r192].
- **Where errors surface.** `onShellError` exists only on `renderToPipeableStream`; with `renderToReadableStream`, `prerender` and `resume`, a shell failure rejects the returned Promise (see the Entry points table). How errors inside and outside the shell decide the status code is in `react/core/hydration-and-streaming-ssr.md`.
- **One `hydrateRoot` per app.** An app will likely have only one `hydrateRoot` call, and a framework may make it for you ✅[^D2-hydrate].

## [D2] Takeaways
- On Node.js, use the Node Streams APIs; use the Web Streams APIs on runtimes that only have Web Streams. [rule-candidate]
- Give `identifierPrefix` the same value on the server and in `hydrateRoot`, or leave it out on both.
- Pass bootstrap scripts to `prerender`, never to `resume`.
- Await `allReady` (or use `onAllReady`) only for crawlers and static generation.

## [D2] Verification status
- Verified: 49 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `react/core/refs-and-dom-access.md`
- `react/core/refs-hooks-and-hydration-deep-dive.md` — the deep dive this doc was distilled from (§1, §2, §3.1, §3.2, §4.1, §4.2, §5.1, §6.1, §6.4 to §6.7, §6.10); the run's saved pages are in `research/react/refs-hooks-and-hydration-2026-12-16/cache/`.
- `research/nextjs/lab-gaps-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run C; raw output in `out/C-ref-callbacks.txt`): react and react-dom 19.3.1, development build bundled with esbuild 0.28.2, `createRoot` in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. Two `<p>` elements with module-level ref callbacks, one returning nothing and one returning a cleanup, were mounted and then removed with `setState(false)`. `<StrictMode>` and object refs were not run. Backs: Edge cases (unmount calls). [^D1-lab]
- [useRef](https://react.dev/reference/react/useRef) — React team (react.dev), living. Rank 1. Backs: Summary, How it works 1 to 4 and 6, Edge cases. [^D1-useref]
- [Referencing Values with Refs](https://react.dev/learn/referencing-values-with-refs) — React team (react.dev), living. Rank 1. Backs: How it works 2, Trade-offs (refs and state compared). [^D1-refvalues]
- [Manipulating the DOM with Refs](https://react.dev/learn/manipulating-the-dom-with-refs) — React team (react.dev), living. Rank 1. Backs: How it works 4 and 7, Worked example, Edge cases, Trade-offs. [^D1-domrefs]
- [Common components (e.g. `<div>`)](https://react.dev/reference/react-dom/components/common) — React team (react.dev), living. Rank 1. Backs: How it works 5, Worked example, Edge cases (inline callbacks, open conflict). [^D1-common]
- [useImperativeHandle](https://react.dev/reference/react/useImperativeHandle) — React team (react.dev), living. Rank 1. Backs: How it works 7, Edge cases, Trade-offs. [^D1-imph]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team, 2024. Rank 1. Backs: How it works 5 and 6, Edge cases (TypeScript returns, `forwardRef`, open conflict). [^D1-r19]

### D2: `react/core/server-rendering-apis-reference.md`
- `react/core/refs-hooks-and-hydration-deep-dive.md` — the deep dive this doc was distilled from (§2, §5.3 to §5.5); the run's saved pages are in `research/react/refs-hooks-and-hydration-2026-12-16/cache/`.
- [hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot) — React team (react.dev), living. Rank 1. Backs: Catalog (`hydrateRoot` row and options), Lookup notes. [^D2-hydrate]
- [renderToReadableStream](https://react.dev/reference/react-dom/server/renderToReadableStream) — React team (react.dev), living. Rank 1. Backs: Catalog (entry point, bootstrap options, `onError`, `signal`, `allReady`). [^D2-rrs]
- [renderToPipeableStream](https://react.dev/reference/react-dom/server/renderToPipeableStream) — React team (react.dev), living. Rank 1. Backs: Catalog (entry point, `identifierPrefix`, shell callbacks, `onAllReady`). [^D2-rps]
- [Static React DOM APIs](https://react.dev/reference/react-dom/static) — React team (react.dev), living. Rank 1. Backs: Catalog (where each static API runs). [^D2-static]
- [prerender](https://react.dev/reference/react-dom/static/prerender) — React team (react.dev), living. Rank 1. Backs: Catalog (returns, `signal`), Lookup notes. [^D2-prerender]
- [resume](https://react.dev/reference/react-dom/server/resume) — React team (react.dev), living. Rank 1. Backs: Catalog (entry point, parameters, `onError`), Lookup notes. [^D2-resume]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team, 2024. Rank 1. Backs: Catalog (prerender APIs added in 19.0), Lookup notes. [^D2-r19]
- [React 19.2](https://react.dev/blog/2025/10/01/react-19-2) — React team, 2025. Rank 1. Backs: Catalog (resume APIs, postponed state, Web Streams on Node.js), Lookup notes. [^D2-r192]
