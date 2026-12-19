---
schema: knowledge-doc/v1
type: reference
topic: react/core
status: verified
applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, react-dom, ssr, streaming-ssr, hydrateRoot, renderToPipeableStream, renderToReadableStream, prerender, prerenderToNodeStream, resume, resumeAndPrerender, bootstrapScripts, onShellReady, onError]
derived-from: [react/core/refs-hooks-and-hydration-deep-dive.md]
ranked-sources: true
---

# React server rendering and hydration APIs: entry points, options and returns

## Summary
**TL;DR:** Streaming server rendering lives in `react-dom/server` (`renderToPipeableStream` for Node.js Streams, `renderToReadableStream` for Web Streams, and the 19.2 `resume` APIs), static generation in `react-dom/static` (`prerender` and its relatives), and hydration in `react-dom/client` (`hydrateRoot`). This page lists what each returns, which options it takes, and which release added it where the sources say so.
**Use this when:** you wire a server entry or a client entry by hand and need an option name, a callback's timing, a return shape, or whether an API exists in your React version and runtime.
**Not this doc:** how streaming and hydration work, mismatches and status codes → `react/core/hydration-and-streaming-ssr.md`; the full `react` and `react-dom` API list → `react/core/react-19-apis-and-rules.md`; `ReactDOM.hydrate` and other removed APIs → `react/core/upgrade-react-18-to-19.md`.

## Scope
The server rendering, static generation and hydration entry points of `react-dom` 19.0 to 19.3, with the options and returns their react.dev reference pages (labelled v19.3, read 2026-12-16) give, and the release that added an API where the React 19 and React 19.2 posts name one. SSR is server-side rendering; SSG is static site generation; the shell is the part of the app outside any `<Suspense>` boundary; Node.js Streams and Web Streams are the two stream interfaces (Node's own `stream` module, and the `ReadableStream` standard found in browsers, Deno and some modern edge runtimes). Left out: `renderToString` and `renderToStaticMarkup`, and the options `formState`, `importMap`, `maxHeadersLength`, `namespaceURI`, `nonce`, `onHeaders`, `onBrowserBailout` and `progressiveChunkSize`. A dash (—) in the Added column means the saved pages give no release for that API.

## Catalog
### Entry points

| API | Package | Runs where | Returns | Added |
|---|---|---|---|---|
| `renderToPipeableStream(reactNode, options?)` | `react-dom/server` | Node.js only; environments with Web Streams should use `renderToReadableStream` ✅[^rps] | `{ pipe, abort }`: `pipe` writes the HTML into a Writable Node.js Stream, `abort` stops server rendering and leaves the rest to the client ✅[^rps] | — |
| `renderToReadableStream(reactNode, options?)` | `react-dom/server` | Web Streams ✅[^rrs]; also Node.js since 19.2 ✅[^r192] | A Promise that resolves to a Readable Web Stream if the shell renders and rejects if the shell fails; the stream has an `allReady` Promise ✅[^rrs] | — |
| `resume(reactNode, postponedState, options?)` | `react-dom/server` | Web Streams; on Node.js the page points to `resumeToPipeableStream` ✅[^resume]; available in Node.js since 19.2 ✅[^r192] | A Promise that resolves to a Readable Web Stream if a shell was produced and rejects with the error if the shell fails; the stream has `allReady` ✅[^resume] | 19.2 ✅[^r192] |
| `resumeToPipeableStream` | `react-dom/server` | Node.js Streams ✅[^r192] | — (its page was not saved) | 19.2 ✅[^r192] |
| `prerender(reactNode, options?)` | `react-dom/static` | Web Streams, which includes browsers, Deno and some modern edge runtimes; Node.js has it for compatibility, but it is not recommended there due to worse performance ✅[^static] | A Promise of `{ prelude, postponed }`; rejected if rendering fails ✅[^prerender] | 19.0 ✅[^r19]; returns a postponed state since 19.2 ✅[^r192] |
| `prerenderToNodeStream` | `react-dom/static` | Node.js Streams ✅[^static] | — (its page was not saved) | 19.0 ✅[^r19] |
| `resumeAndPrerender` | `react-dom/static` | Web Streams ✅[^static] | In the 19.2 post's example, an object with `prelude`, the complete HTML for SSG ✅[^r192] | 19.2 ✅[^r192] |
| `resumeAndPrerenderToNodeStream` | `react-dom/static` | Node.js Streams ✅[^static] | — (its page was not saved) | 19.2 ✅[^r192] |
| `hydrateRoot(domNode, reactNode, options?)` | `react-dom/client` | The browser | An object with two methods, `render` and `unmount` ✅[^hydrate] | — |

### Options of the server and static APIs

| Option | Taken by | Meaning |
|---|---|---|
| `bootstrapScripts` | `renderToPipeableStream`, `renderToReadableStream`, `prerender`; not `resume` | An array of URL strings for `<script>` tags to emit; use it to include the `<script>` that calls `hydrateRoot`, and omit it if React should not run on the client at all ✅[^rrs] |
| `bootstrapModules` | the same; not `resume` | Like `bootstrapScripts`, but emits `<script type="module">` ✅[^rrs] |
| `bootstrapScriptContent` | the same; not `resume` | A string placed in an inline `<script>` tag ✅[^rrs] |
| `identifierPrefix` | `renderToPipeableStream`, `renderToReadableStream`, `prerender`; not `resume` | The prefix of the IDs `useId` generates; must be the same prefix as passed to `hydrateRoot` ✅[^rps] |
| `onError` | all of them, `resume` included | Fires on every server error, recoverable or not; by default it only calls `console.error`, and an override that logs crash reports should still call `console.error` ✅[^rrs] ✅[^resume]; on the streaming APIs it can also adjust the status code before the shell is emitted ✅[^rrs] |
| `onShellReady` | `renderToPipeableStream` | Fires right after the initial shell has rendered; set the status code and call `pipe` here to start streaming ✅[^rps] |
| `onShellError` | `renderToPipeableStream` | Fires on an error in the initial shell, with the error; no bytes have been emitted, and neither `onShellReady` nor `onAllReady` will be called, so a fallback HTML shell can be sent ✅[^rps] |
| `onAllReady` | `renderToPipeableStream` | Fires when all rendering is complete, shell and other content; for crawlers and static generation, at the cost of progressive loading ✅[^rps] |
| `signal` | `renderToReadableStream`, `prerender`, `resume` | An abort signal: aborting stops server rendering (or prerendering) and leaves the rest to the client ✅[^rrs] ✅[^prerender] |

### Return values and the hand-over from prerender to resume

| Item | From | Meaning |
|---|---|---|
| `allReady` | the stream of `renderToReadableStream` or `resume` | A Promise that resolves when all rendering is complete; awaiting it before responding gives up progressive loading, and the stream then holds the final HTML ✅[^rrs] |
| `prelude` | `prerender` | A Web Stream of HTML, sent in chunks or read into a string ✅[^prerender] |
| `postponed` | `prerender` | A JSON-serializable, opaque object to pass to `resume` if the prerender did not finish; `null` when the prelude holds all the content and no resume is needed ✅[^prerender] |
| `reactNode` | parameter of `resume` | The node `prerender` was called with ✅[^resume] |
| `postponedState` | parameter of `resume` | The opaque object a prerender API returned, loaded from wherever it was stored ✅[^resume] |

### `hydrateRoot` options

| Option | Called or used when |
|---|---|
| `onCaughtError` | An Error Boundary catches an error; called with the error and an `errorInfo` holding the `componentStack` ✅[^hydrate] |
| `onUncaughtError` | An error is thrown and no Error Boundary catches it ✅[^hydrate] |
| `onRecoverableError` | React recovers from an error automatically; some such errors carry the original cause as `error.cause` ✅[^hydrate] |
| `identifierPrefix` | The prefix of `useId` IDs; must be the same prefix as on the server ✅[^hydrate] |

## Lookup notes
- **`resume` takes no bootstrap options.** `bootstrapScripts`, `bootstrapScriptContent` and `bootstrapModules` go to the `prerender` call that produced the postponed state, and `identifierPrefix` is not accepted because it must be the same in `prerender` and `resume` ✅[^resume].
- **`prerender` is not a streaming render.** It waits for all data to load before resolving, unlike `renderToString`; to stream content as it loads, the page points to a streaming SSR API such as `renderToReadableStream` ✅[^prerender]. The React 19 post says the same of both prerender APIs: they do not support streaming content as it loads ✅[^r19].
- **Pick the stream type by runtime.** On Node.js the 19.2 post still highly recommends `renderToPipeableStream`, `resumeToPipeableStream`, `prerenderToNodeStream` and `resumeAndPrerenderToNodeStream`, because Node Streams are much faster there and Web Streams do not support compression by default ✅[^r192].
- **Where errors surface.** `onShellError` exists only on `renderToPipeableStream`; with `renderToReadableStream`, `prerender` and `resume`, a shell failure rejects the returned Promise (see the Entry points table). How errors inside and outside the shell decide the status code is in `react/core/hydration-and-streaming-ssr.md`.
- **One `hydrateRoot` per app.** An app will likely have only one `hydrateRoot` call, and a framework may make it for you ✅[^hydrate].

## Takeaways
- On Node.js, use the Node Streams APIs; use the Web Streams APIs on runtimes that only have Web Streams. [rule-candidate]
- Give `identifierPrefix` the same value on the server and in `hydrateRoot`, or leave it out on both.
- Pass bootstrap scripts to `prerender`, never to `resume`.
- Await `allReady` (or use `onAllReady`) only for crawlers and static generation.

## Verification status
- Verified: 49 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/core/refs-hooks-and-hydration-deep-dive.md` — the deep dive this doc was distilled from (§2, §5.3 to §5.5); the run's saved pages are in `research/react/refs-hooks-and-hydration-2026-12-16/cache/`.
- [hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot) — React team (react.dev), living. Rank 1. Backs: Catalog (`hydrateRoot` row and options), Lookup notes. [^hydrate]
- [renderToReadableStream](https://react.dev/reference/react-dom/server/renderToReadableStream) — React team (react.dev), living. Rank 1. Backs: Catalog (entry point, bootstrap options, `onError`, `signal`, `allReady`). [^rrs]
- [renderToPipeableStream](https://react.dev/reference/react-dom/server/renderToPipeableStream) — React team (react.dev), living. Rank 1. Backs: Catalog (entry point, `identifierPrefix`, shell callbacks, `onAllReady`). [^rps]
- [Static React DOM APIs](https://react.dev/reference/react-dom/static) — React team (react.dev), living. Rank 1. Backs: Catalog (where each static API runs). [^static]
- [prerender](https://react.dev/reference/react-dom/static/prerender) — React team (react.dev), living. Rank 1. Backs: Catalog (returns, `signal`), Lookup notes. [^prerender]
- [resume](https://react.dev/reference/react-dom/server/resume) — React team (react.dev), living. Rank 1. Backs: Catalog (entry point, parameters, `onError`), Lookup notes. [^resume]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team, 2024. Rank 1. Backs: Catalog (prerender APIs added in 19.0), Lookup notes. [^r19]
- [React 19.2](https://react.dev/blog/2025/10/01/react-19-2) — React team, 2025. Rank 1. Backs: Catalog (resume APIs, postponed state, Web Streams on Node.js), Lookup notes. [^r192]

## Related
- `react/core/hydration-and-streaming-ssr.md` — how these APIs work together, mismatches, status codes.
- `react/core/react-19-apis-and-rules.md` — every `react` and `react-dom` API in 19.3.
- `react/core/upgrade-react-18-to-19.md` — `ReactDOM.hydrate` replaced by `hydrateRoot`, and the new root error options.
- `nextjs/rendering-and-routing/rendering-modes-and-streaming.md` — how Next.js calls these for you.
