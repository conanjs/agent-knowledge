---
schema: knowledge-doc/v1
type: concept
topic: nextjs/data-and-caching
status: verified
applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, app-router, server-functions, server-actions, use-server, forms, progressive-enhancement, useactionstate, security, authorization, csrf]
derived-from: [nextjs/data-and-caching/data-and-caching-deep-dive.md]
ranked-sources: true
---

# Server Functions in Next.js 16

## Summary
**TL;DR:** A Server Function is an asynchronous function that runs on the server and is called from the client through a network request; it is marked with the `use server` directive ✅[^mutating]. It reads like a local function call, but it is reachable by direct POST requests, not just through the application's UI, so authentication and authorization are verified inside every Server Function ✅[^mutating]. Server Functions are designed for server-side mutations, and the client dispatches and awaits them one at a time ✅[^mutating].
**Use this when:** you write or review a function marked `'use server'`, wire a form to the server, show a pending or error state for a submission, decide what a mutation must check before it writes, or debug "Failed to find Server Action" after a deploy.
**Not this doc:** which invalidation call to make after the write → `nextjs/data-and-caching/revalidation.md`; limits and configuration as tables → `nextjs/data-and-caching/caching-and-revalidation-reference.md`; Actions, `useActionState` and `useOptimistic` as React features → `react/core/suspense-transitions-and-actions.md`; why `proxy.ts` is not the place for authorization → `nextjs/build-and-deployment/proxy.md`.

## Problem
The code hides the network. `await deletePost(id)` in a click handler looks like a call between two functions of one program, so the function gets the trust of a private helper: no session check, because "the button is only rendered for admins". But render-time gating, only rendering a form on an authenticated page, is not a security boundary, because requests can be sent without going through the UI ✅[^server-actions]. A second surprise is speed: a developer who uses Server Functions to read data finds the calls queued one behind another (see Edge cases).

## Mental model
**Analogy:** a letterbox in the front door of an office. Staff hand out printed forms to visitors they have checked, and those forms come back through the slot. But the slot opens onto the street: anyone can push in a sheet of paper that looks like the form, with any name and any amount written on it. So the clerk who empties the box checks every sheet, who sent it and whether that person may ask for this, whoever seems to have sent it.

**Artifact:** a Server Function that checks the sender and the right to act on this one row, from the data-security guide ✅[^data-security]:
```ts
// app/actions.ts
'use server'

import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

export async function deletePost(postId: string) {
  const session = await auth()
  if (!session?.user) throw new Error('Unauthorized')            // authentication

  const post = await db.post.findUnique({ where: { id: postId } })
  if (post.authorId !== session.user.id) throw new Error('Forbidden')  // authorization

  await db.post.delete({ where: { id: postId } })
}
```
Abbreviations: **IDOR** is Insecure Direct Object Reference, acting on someone else's record by sending its ID; **CSRF** is Cross-Site Request Forgery, another site making the user's browser send a request; **DAL** is Data Access Layer; **DTO** is Data Transfer Object, a small object holding only the fields a caller may see.

## How it works
Four actors take part:
- **The compiler** (at `next build`) — its job: keep the function's body on the server and give the client something to call, via an action ID.
- **The client dispatcher** (in the browser) — its job: send the call and apply the answer, via a POST request.
- **The Next.js server** — its job: reject requests that fail its built-in checks, run the function, and re-render the route when asked.
- **Your function** — its job: decide whether this caller may do this to this data.

1. **Marking.** Place `use server` at the top of an asynchronous function to mark that function, or at the top of a separate file to mark all exports of that file ✅[^mutating]. A Server Function can be inlined in a Server Component; it is not possible to define one in a Client Component, which instead imports it from a file that has `"use server"` at the top, or receives it as a prop ✅[^mutating].
2. **What the client gets.** At build time the directive tells the compiler to swap the function's implementation in client bundles for a reference, an action ID plus a dispatcher, that POSTs back to the server. The implementation stays on the server, but the route is reachable to anyone who can send the same POST ✅[^server-actions].
3. **The request.** A Server Action runs as a POST request against the page that invokes it ✅[^server-actions]. Behind the scenes actions use the POST method, and only this HTTP method can invoke them ✅[^mutating].
4. **Calling from a form.** React extends the HTML `<form>` element so that a Server Function can be invoked with the `action` prop; invoked in a form, the function automatically receives the `FormData` object ✅[^mutating]. A function passed to a `<form>` through `action`, or to a `<button>` through `formAction`, is used with `startTransition` automatically ✅[^mutating].
5. **Progressive enhancement.** Server Components support progressive enhancement by default: forms that call Server Actions are submitted even if JavaScript has not loaded yet or is disabled ✅[^mutating]. In Client Components, forms invoking Server Actions queue submissions if JavaScript is not loaded yet and are prioritized for hydration; after hydration, the browser does not refresh on form submission ✅[^mutating].
6. **Calling from an event handler or an effect.** A Client Component can invoke a Server Function from an event handler such as `onClick`, or from `useEffect` ✅[^mutating]; the Server Actions guide describes these calls as wrapped in `startTransition` ✅[^server-actions].
7. **`useActionState`.** The hook returns the current state, a dispatch function and a pending flag: `const [state, dispatchAction, isPending] = useActionState(reducerAction, initialState, permalink?)` ✅[^use-action-state]. Called with a Server Function, the function receives the previous state as its first argument and the submitted `FormData` as its second, and its return value becomes the next state ✅[^react-sf]. When the function passed to it is a Server Function, users can submit the form before hydration finishes, and with a `permalink` the browser navigates to that URL when the form is submitted before the JavaScript bundle loads ✅[^react-sf]. With Server Functions, `initialState` needs to be serializable ✅[^use-action-state].
8. **One at a time.** Next.js dispatches Server Actions one at a time per client: if a user triggers three in quick succession, the second waits for the first to finish, then the third waits for the second, which keeps the re-rendered server tree consistent with the action result that produced it ✅[^server-actions]. This is a property of the client dispatcher: the server does not queue Server Actions, and each one runs in its own request as it arrives ✅[^server-actions].
9. **The answer.** When an action is invoked, Next.js can return both the updated UI and new data in a single server roundtrip ✅[^mutating]. Which invalidation calls put a re-rendered page into that response is covered in `nextjs/data-and-caching/revalidation.md`. After a mutation the function calls `revalidatePath` or `revalidateTag` to revalidate the Next.js cache and show the updated data, or `refresh` to refresh the client router ✅[^mutating].
10. **What the framework checks.** Next.js compares the request's `Origin` header to the `Host` header (or `X-Forwarded-Host`) and aborts the request if they do not match, so Server Actions can only be invoked on the same host as the page that hosts them ✅[^data-security]. It creates encrypted, non-deterministic IDs for the client to reference and call the action, and removes unused Server Actions from the client bundle ✅[^data-security]. Variables that an action defined inside a component closes over are sent to the client and back, and Next.js automatically encrypts them, with a new private key generated for each action every time the application is built ✅[^data-security]. Action requests are capped at 1MB by default ✅[^server-actions].
11. **What you check.** Framework protections are not a substitute for application-level checks ✅[^server-actions]. Inside every action: authenticate and authorize, because a page-level authentication check does not extend to the Server Actions defined within it, and checking permission on the specific resource prevents IDOR ✅[^data-security]; validate input from the client, such as form data, URL parameters, headers and `searchParams` ✅[^data-security]; and return only what the UI needs, not raw database records, because return values are serialized and sent to the client ✅[^data-security].
12. **Where the checks live.** For new projects the guide recommends a Data Access Layer, an internal library that only runs on the server, performs authorization checks and returns safe, minimal DTOs, and it says only the DAL should access `process.env`; the same pattern applies to mutations, so that `"use server"` actions stay thin and delegate to it ✅[^data-security].

## Worked example
**Recorded run** (`probe-14`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). The JavaScript counterpart of the `completeItem` example in the Server Actions guide ✅[^server-actions]: `app/items/actions.js` (`'use server'`) exports `completeItemUnsafe(item)`, which marks `db[item.id].completed = true` with no session or ownership check, and `completeItem(itemId)`, which reads the session cookie in `auth()` and updates the row only when `item.ownerId === session.user.id`:

```ts
// app/items/actions.ts (conceptual TypeScript form from the guide; probe-14 runs the .js equivalent over /tmp/items-db.json)
'use server'

export async function completeItem(itemId: string) {
  const session = await auth()
  if (!session?.user) return

  const item = await db.item.findFirst({
    where: { id: itemId, ownerId: session.user.id },
  })
  if (!item) return

  await db.item.update({ where: { id: item.id }, data: { completed: true } })
}
```

`/tmp/items-db.json` starts with `i1` (owner `u1`), `i7` (owner `u2`) and `i8` (owner `u2`), all with `completed: false`. A Client Component imports both actions so neither is eliminated; the probe reads the built action IDs from `.next/server/server-reference-manifest.json` and sends four direct `POST /items` requests carrying `Cookie: session=u1` and `Next-Action`, each with the call's argument list as a JSON array in the body:

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-14 1

# output (probe-14, exit 0, 7.3 s, trimmed):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
build exit: 0
evilOrigin body: 0:{"a":"$@1","q":"","i":false,"b":"5zLFMBFUYH-YHNezyFCjN"} 1:E{"digest":"2305204540"}
safeForeign body: 0:{"a":"$@1","q":"","i":false,"b":"5zLFMBFUYH-YHNezyFCjN"} 1:{"ok":false,"reason":"forbidden"}
result: evilOrigin status=500 digest=true i7=false; unsafeSameHost status=200 i7=true; safeForeign status=200 reason=forbidden i8=false; safeOwner status=200 i1=true
```

In the `result:` line, `digest=true` means that the response body held an error row with a digest (`E{"digest":"…"}`), and `reason` is the refusal reason in the action's returned object.

The table records what next 16.5.2 did in that run ✅[^probe-14].

| Request (`Cookie: session=u1`) | HTTP status | Outcome in `/tmp/items-db.json` |
|---|---|---|
| `Origin: http://evil.example`, `completeItemUnsafe({ id: 'i7', ownerId: 'u2', completed: false })` (body `[{"id":"i7","ownerId":"u2","completed":false}]`) | `500` (error digest) | `i7.completed` stayed `false` (rejected by the built-in Origin/Host check) |
| `Origin: http://127.0.0.1:3126`, `completeItemUnsafe({ id: 'i7', ownerId: 'u2', completed: false })` (same body) | `200` | `i7.completed` became `true`: with a matching `Origin`, anyone who can POST can mark any item complete ✅[^server-actions] |
| `Origin: http://127.0.0.1:3126`, `completeItem('i8')` (body `["i8"]`) | `200` (`{ ok: false, reason: 'forbidden' }`) | `i8.completed` stayed `false`: ownership check blocked the foreign item |
| `Origin: http://127.0.0.1:3126`, `completeItem('i1')` (body `["i1"]`) | `200` | `i1.completed` became `true`: owner's write succeeded |

Validating the argument with a schema would not have helped the unsafe version: schema validation only checks the shape of the input, and a well-formed `Item` object can still refer to a row the caller does not own. The guide's rule is to send a reference, typically an ID, plus the user's change, and to re-read the rest from a trusted source using the session ✅[^server-actions].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| What makes a Server Function a Server Action (formerly an open conflict; settled for v16.5.2 by the source) | The Next.js glossary: a Server Function that is passed to a Client Component as a prop or bound to a form action ✅[^glossary] (Rank 1). React's docs: a Server Function that is passed to an action prop or called from inside an action ✅[^react-sf] (Rank 1). The v16.5.2 source decides it from the directive alone: the build gives every export of a `"use server"` file a reference ID whose type bit is 0, and in the client bundle wraps each export in `createServerReference(…)` with `callServer` ✅[^src-transform]; an ID whose type bit is 0 is decoded as `'server-action'` (1 is `'use-cache'`) ✅[^src-ref-id]; references that arrive in the RSC payload, such as props, get the same `callServer` ✅[^src-app-index], which is documented as "Invoke a Server Action" ✅[^src-call-server]; and the server treats a POST carrying the `next-action` header as a Server Action request ✅[^src-action-meta] | For Next.js's own behaviour, every client call of a `"use server"` function is a Server Action, whether the function arrived as a prop, sits in a form `action`, was imported into a Client Component or is called from an event handler: no step of the build or request path read at v16.5.2 looks at how the function is used. The two pages define the term by usage; the source read is in `research/nextjs/source-read-v16.5.2-2026-12-19/README.md` |
| Server Functions used to fetch data | Calls wait for each other; `Promise.all` on the client does not parallelize them ✅[^server-actions] | They are designed for mutations. For parallel reads, fetch in Server Components, or do the parallel work inside a single Server Function or Route Handler ✅[^mutating] |
| The same, as reported by a developer | While one Server Action runs, other requests "seem to get blocked" (the author is unsure whether Next.js or TanStack Query causes it), and pending uploads cannot be aborted; a collaborator answers that Server Actions are primarily for mutations and quotes React's docs: frameworks typically process one action at a time and have no way to cache the return value ✅[^discussion] (Rank 6) | One report, consistent with the Rank 1 pages above |
| Older advice: call Server Actions from Client Components to fetch data | A 2024 Vercel blog post suggests calling Server Actions directly from Client Components, instead of writing a `fetch` and a Route Handler, to fetch or mutate data ✅[^mistakes] (Rank 4) | The Rank 1 Mutating Data page governs: the advice holds for mutations only ✅[^mutating] |
| An exported action that nothing imports | It can still be called externally: a created and exported Server Action is reachable via a direct POST request ✅[^data-security] | Dead code elimination removes unused actions from the client bundle, but the guide says to still treat Server Actions as reachable and verify authentication and authorization inside each one ✅[^data-security] |
| The action ID treated as a secret | In-use IDs ship to the client and appear in the `Next-Action` request header; "Obscurity is not a control" ✅[^arcjet] (Rank 4) | An ID that is in use can be called again with different data ✅[^arcjet] |
| Version note: action IDs in 2023 | A security post from October 2023, written before Next.js 14 was released, says the identifier is currently a hash of the source code location ✅[^security-2023] (Rank 4) | The Rank 1 data-security guide of the 16 docs describes encrypted, non-deterministic IDs and governs ✅[^data-security] |
| A secret in a variable that an inline action closes over | It is encrypted, but it is sent to the client and back ✅[^data-security] | The guide does not recommend relying on encryption alone to keep sensitive values from the client ✅[^data-security] |
| Arguments bound with `.bind()` | The 2023 post says these are not encrypted, as an opt-out for performance ✅[^security-2023] (Rank 4) | Stated for Next.js 14; no page of the 16 docs read for this doc repeats or withdraws it |
| Several self-hosted instances | Each instance may end up with a different encryption key ✅[^data-security]; requests that land on a different replica fail if the keys do not match ✅[^arcjet] (Rank 4) | Set `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, so keys are persistent across builds and all instances use the same one ✅[^data-security]; see `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` |
| A reverse proxy in front, so `Origin` and `Host` differ | Requests are aborted ✅[^data-security] | The guide recommends `experimental.serverActions.allowedOrigins` to name additional trusted hosts ✅[^data-security] |
| A deploy while users have the page open | A client still running the previous build may invoke an action ID that no longer exists: "Failed to find Server Action" ✅[^server-actions] | New deployments typically generate new IDs; the guide prefers rolling deployments, a stable encryption key, and showing the error as a retry path ✅[^server-actions] |
| `redirect()` inside the function | Code after it does not run ✅[^mutating] | `redirect` throws a control-flow exception that the framework handles ✅[^mutating] |
| A cookie set or deleted in a Server Action | Next.js re-renders the current page and its layouts on the server ✅[^mutating] | The UI must reflect the new cookie value ✅[^mutating] |
| A mutation triggered while rendering (for example on a `?logout` query parameter) | Next.js prevents setting cookies or triggering cache revalidation within render ✅[^data-security] | Mutations should never be a side effect in Server or Client Components; use a Server Action ✅[^data-security] |
| A check in middleware or Proxy only | Not enough on its own: middleware has been bypassable ✅[^arcjet] (Rank 4) | Put validation and authorization inside the action; `nextjs/build-and-deployment/proxy.md` explains the Proxy side |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Server Function from a `<form action>` in a Server Component | Works before JavaScript loads; `FormData` arrives automatically ✅[^mutating] | One at a time per client ✅[^server-actions] |
| Server Function from an event handler | Callable from handlers such as `onClick`, and from `useEffect` ✅[^mutating] | One at a time per client here too ✅[^server-actions] |
| Route Handler | The guide's choice for non-mutation requests that need parallelism ✅[^server-actions], and for webhooks and other callers outside a Server Action ✅[^revalidate-tag] | No single-roundtrip re-render: a Route Handler call does not immediately refresh an open page's Client Cache ✅[^revalidate-tag] |
| Fetch in a Server Component | The Mutating Data page's answer when parallel data fetching is needed ✅[^mutating] | Not a way to write |

## Takeaways
- Treat every Server Function as a public POST endpoint: authenticate and authorize inside it, on the specific resource. [rule-candidate]
- Accept an ID plus the user's change, never whole records or ownership fields from the client; re-read the rest using the session. [rule-candidate]
- Validate every input, and return only the fields the UI renders. [rule-candidate]
- Keep database access and authorization in a server-only Data Access Layer; keep `'use server'` files thin. [rule-candidate]
- Do not fetch data through Server Functions; read in Server Components or a Route Handler. [rule-candidate]
- Keep secrets out of closures of inline actions, and set one `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` for all instances.

## Verification status
- Verified: 80 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- [Next.js Glossary](https://nextjs.org/docs/app/glossary) — Next.js docs, 2026. Rank 1. Backs: the Next.js definition of a Server Action. [^glossary]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs, 2026. Rank 1. Backs: defining and invoking Server Functions, forms, progressive enhancement, POST, revalidating, redirect, cookies. [^mutating]
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: action references, sequential dispatch, the security boundary, input shape, the worked example, deploys. [^server-actions]
- [How to think about data security in Next.js](https://nextjs.org/docs/app/guides/data-security) — Next.js docs, 2026. Rank 1. Backs: checks inside actions, the Data Access Layer, built-in protections, closures, encryption key, allowed origins, the artifact. [^data-security]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: Route Handlers as the call site outside a Server Action. [^revalidate-tag]
- [Server Functions](https://react.dev/reference/rsc/server-functions) — React docs (v19.3), 2026. Rank 1. Backs: React's definition of a Server Action, `useActionState` with a Server Function, `permalink`. [^react-sf]
- [useActionState](https://react.dev/reference/react/useActionState) — React docs (v19.3), 2026. Rank 1. Backs: the hook's signature, serializable `initialState`. [^use-action-state]
- [server_actions.rs at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/crates/next-custom-transforms/src/transforms/server_actions.rs) — Vercel / Next.js, 2026. Rank 1. Backs: the reference ID's type bit, set from the directive (`"use server"` exports get 0). [^src-transform]
- [server-reference-info.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/shared/lib/server-reference-info.ts) — Vercel / Next.js, 2026. Rank 1. Backs: an ID is decoded as `'server-action'` or `'use-cache'`. [^src-ref-id]
- [app-call-server.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/client/app-call-server.ts) — Vercel / Next.js, 2026. Rank 1. Backs: the client's `callServer`, "Invoke a Server Action". [^src-call-server]
- [app-index.tsx at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/client/app-index.tsx) — Vercel / Next.js, 2026. Rank 1. Backs: the RSC payload is read with the same `callServer`. [^src-app-index]
- [server-action-request-meta.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/server/lib/server-action-request-meta.ts) — Vercel / Next.js, 2026. Rank 1. Backs: a POST with the `next-action` header is a Server Action request. [^src-action-meta]
- `research/nextjs/source-read-v16.5.2-2026-12-19/README.md` — the source read of 2026-12-19 behind the v16.5.2 rows: every file, line range and what it shows. Local artifact.
- [How to Think About Security in Next.js](https://nextjs.org/blog/security-nextjs-server-components-actions) — Next.js blog, 2023. Rank 4. Backs: the 2023 action identifier, `.bind()` arguments. [^security-2023]
- [Are Next.js server actions a security risk?](https://blog.arcjet.com/next-js-server-action-security/) — Arcjet blog, 2024 (updated 2026). Rank 4. Backs: action IDs are not a control, keys across replicas, middleware alone. [^arcjet]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel blog, 2024. Rank 4. Backs: the older advice on fetching with Server Actions. [^mistakes]
- [Next.js innovation vs stability: Server Actions still lack parallelism and abort capabilities (Discussion #84893)](https://github.com/vercel/next.js/discussions/84893) — GitHub discussion, 2025. Rank 6. Backs: one report of queued Server Actions. [^discussion]
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-14/probes/probe-14.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-14/probes/probe-14.js) — the `probe-14` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-14/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network). Its `result:` line, which `expect=` checks whole, carries each request's status and the `completed` flag read back from `/tmp/items-db.json`, whether the cross-origin call's body held an error digest, and the refusal reason of the foreign-item call; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-14/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-14]

## Related
- `nextjs/data-and-caching/revalidation.md` — what to call after the write, and what the response then carries.
- `nextjs/data-and-caching/caching-and-revalidation-reference.md` — Server Function limits and configuration options.
- `nextjs/data-and-caching/fetching-data-in-server-components.md` — where reads belong.
- `nextjs/build-and-deployment/proxy.md` — why authorization must not rest on `proxy.ts`, and how a `matcher` can skip Server Function calls.
- `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` — the encryption key and version skew with several instances.
- `react/core/suspense-transitions-and-actions.md` — Actions, `useActionState` and `useOptimistic` in React itself.
- `security/jwt-storage-and-revocation-deep-dive.md` — sessions, cookies and CSRF.
- `web-apis/http-error-mapping.md` — mapping failures of an endpoint to responses.
