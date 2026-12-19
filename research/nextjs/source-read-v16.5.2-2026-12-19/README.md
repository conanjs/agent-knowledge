# Next.js v16.5.2 source read: Server Actions and request data (2026-12-19)

Settles the two definitional conflicts of tracker item T-0az0t0 for the `knowledge/nextjs/data-and-caching/` docs: what makes a Server Function a Server Action, and which APIs read request data. No run can settle a definition, so the source at the tag the docs apply to was read instead.

- **Tag:** `v16.5.2` of `vercel/next.js`, commit `48b4194cf6864e85853d656e8f0a12ad090726bc` (`gh api repos/vercel/next.js/git/ref/tags/v16.5.2`, 2026-12-19).
- **Files:** fetched one by one from `https://raw.githubusercontent.com/vercel/next.js/<commit>/<path>` into `cache/` (git-ignored; the file name is the path with `/` replaced by `_`). Nothing was built or run. Line numbers below are those of the files at that commit.

## 1. What makes a Server Function a Server Action

| Step | File (at v16.5.2) | What it shows |
|---|---|---|
| Build: the reference ID | `crates/next-custom-transforms/src/transforms/server_actions.rs` lines 351–435 | `generate_server_reference_id(export_name, is_cache, params)` prepends one byte to the SHA-1 ID: bit 7 is the type bit, `1` for a cache function, `0` otherwise (line 402, `let type_bit = if is_cache { 1u8 } else { 0u8 };`). |
| Build: `"use server"` exports | same file, lines 1049–1073 | `register_server_action_export` ("Registers a server action export (for a 'use server' file directive)") calls `generate_server_reference_id(export_name, false, params)`: every export of a `"use server"` file gets type bit `0`. |
| Build: client layer | same file, lines 2236–2290 | In the client layer every export of a `"use server"` or `"use cache"` file is wrapped in `createServerReference(...)`, imported with `callServer` and `findSourceMapURL` from `private-next-rsc-action-client-wrapper`. |
| Decode | `packages/next/src/shared/lib/server-reference-info.ts` lines 1–60 | `ServerReferenceInfo.type` is `'server-action' \| 'use-cache'`; `extractInfoFromServerReferenceId` returns `'use-cache'` when the type bit is 1 and `'server-action'` otherwise (line 49). |
| Client wrapper | `packages/next/src/build/webpack/loaders/next-flight-loader/action-client-wrapper.ts` | Re-exports `callServer` from `next/dist/client/app-call-server` and `createServerReference` from `react-server-dom-webpack/client`. |
| Client: references sent as props | `packages/next/src/client/app-index.tsx` lines 16, 323, 347, 361 | The RSC payload is read with `createFromFetch` / `createFromReadableStream` given the same `callServer`, so a server reference that arrives as a prop calls it too. |
| Client: the call | `packages/next/src/client/app-call-server.ts` line 11; `client/sequential-call-server.ts` lines 17–29 | Doc comment: "Invoke a Server Action." `callServer(actionId, actionArgs)` dispatches `ACTION_SERVER_ACTION` inside `startTransition`, for every call. |
| Server: recognising the request | `packages/next/src/server/lib/server-action-request-meta.ts` lines 38–56 | `isFetchAction`: a POST with the `next-action` header (`ACTION_HEADER`, `client/components/app-router-headers.ts` line 2); `isPossibleServerAction` also covers multipart and URL-encoded POSTs. |
| Server: running it | `packages/next/src/server/app-render/action-handler.ts` lines 906–908, 1548 | `handleAction` runs the function inside `actionAsyncStorage.run({ isAction: true }, ...)` and sets `requestStore.phase = 'action'`. Line 1335 reads the ID's type to skip dev logging for `use-cache` functions only. |

**Result.** In v16.5.2 the type of a server reference is fixed at build time from its directive alone: `"use server"` gives `'server-action'`, `"use cache"` gives `'use-cache'`. How the function later reaches the client (a prop, a form `action`, an import into a Client Component) and how it is called (from an action prop, an event handler, an effect) are not inputs to that decision, and every client call goes through the same `callServer` → POST with `next-action` → `handleAction` path. The Next.js glossary's definition (passed to a Client Component as a prop or bound to a form action) and React's (passed to an action prop or called from inside an action) describe usage; neither matches a branch in the code.

## 2. Which APIs read request data

| API | File (at v16.5.2) | In a Cache Components prerender (work unit `'prerender'`) | Other notes |
|---|---|---|---|
| `cookies()` | `server/request/cookies.ts` lines 42, 75–76, 159–173 | `makeHangingCookies`: a promise that never resolves (`makeSessionDataHangingPromise`) | Checks `isRequestApiAllowedInCurrentPhase`; in a request render calls `trackDynamicDataInDynamicRender`; in a legacy prerender (`'prerender-legacy'`) `throwToInterruptStaticGeneration` |
| `headers()` | `server/request/headers.ts` lines 49, 98–99 | `makeHangingHeaders` | Same pattern as `cookies()` |
| `connection()` | `server/request/connection.ts` lines 36, 79–88 | `makeDynamicHangingPromise` | Checks `isRequestApiAllowedInCurrentPhase` |
| `searchParams` | `server/request/search-params.ts` lines 212–235 | `makeHangingSearchParams` (comment: "We are in a cacheComponents (PPR or otherwise) prerender") | Legacy prerender: `makeErroringSearchParams` |
| `params` | `server/request/params.ts` lines 321–400 | Resolves (`makeUntrackedParams`, or delayed to the static stage) when all params are static; `makeHangingParams` only when a param is a fallback param | Legacy prerender: resolves (`case 'prerender-legacy': break`, then `makeUntrackedParams`) |
| `draftMode()` | `server/request/draft-mode.ts` lines 31–77, 157–175 | Returns an empty draft mode (`isEnabled` is `false`); reading does not stop the prerender | Only `enable()` and `disable()` call `trackDynamicDraftMode`; `draftMode()` does not check `isRequestApiAllowedInCurrentPhase` |

`server/request/utils.ts` lines 29–66 (`isRequestApiAllowedInCurrentPhase`) is what the source's comments call the "request APIs" check; `cookies()`, `headers()` and `connection()` call it. `server/dynamic-rendering-utils.ts` lines 844–869 (`RENDER_STAGES_BY_DATA_KIND`) sorts request data into three kinds: `sessionData` (the stage `cookies`, `headers` and `draftMode` wait for in a runtime prerender), `staticUrlData` ("Statically-prerenderable URL data, like static `params`") and `runtimeUrlData` ("URL data that is never statically-prerenderable", `searchParams`).

**Result.** No single list in the source matches either page. `cookies()`, `headers()` and `searchParams` stop a Cache Components prerender in every case; `params` does only for params not known at build time (fallback params); reading `draftMode()` never does (only enabling or disabling it is tracked); `connection()`, on neither page's list, also stops it. The glossary's "Request-time APIs" (`cookies()`, `headers()`, `searchParams`, `draftMode()`) over-includes `draftMode()` reads; the Caching page's "runtime APIs" (`cookies`, `headers`, `searchParams`, `params`) is right for `params` only with its own caveat that `generateStaticParams` prerenders known values.

## Docs updated

- `knowledge/nextjs/data-and-caching/server-functions.md` (Edge cases)
- `knowledge/nextjs/data-and-caching/caching-layers.md` (Edge cases)
- `knowledge/nextjs/data-and-caching/data-and-caching-deep-dive.md` (§6 Conflicts and version notes)

The new claims cite the files above at `github.com/vercel/next.js/blob/v16.5.2/...` (Rank 1 by the `github.com/vercel/next.js/` rule). No knowledge-judge round has checked them yet (tracker T-bda7xm covers judging the typed docs).
