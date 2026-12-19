# Judge input: Re-judge of commit fdeb9fbd (phase-3 patches), React part 1: every claim the commit added or changed in the two React docs of T-y3dtyh, current text (HEAD fdeb9fbd)

This file holds excerpts of 2 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] A client cache next to the Next.js App Router: which layer owns what
Doc D1: `knowledge/react/data-fetching/client-cache-with-nextjs-app-router.md` · type: concept · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"]

## [D1] Summary
**TL;DR:** With React Query in the App Router, a Server Component prefetches into a per-component or per-request `QueryClient` (How it works, step 2) and hands the data to the browser's cache (step 3); React Query has no way to revalidate a Server Component, so data rendered in both a Server Component and a Client Component goes out of sync once the client refetches ✅[^D1-tq-ssr]. A mutation affecting data rendered on both sides therefore touches two layers. For the library's client cache, see How it works, step 8, and the invalidation APIs listed in `react/data-fetching/libraries-compared.md` (Invalidation after a mutation). What Next.js rendered on the server is handled the Next.js way: its docs show `refresh()` in a Server Action to refresh the client router (it does not revalidate tagged data) and `revalidatePath` or `revalidateTag` in a Server Function to revalidate cached data ✅[^D1-next-mutating].

## [D2] Unstyled primitive libraries and the server-client boundary
Doc D2: `knowledge/react/ui-libraries/primitives-in-server-components.md` · type: concept · status: verified · applies-to: ["radix-ui 1.8.4 (@radix-ui/react-dialog 1.3.4, @radix-ui/react-slot 1.5.3)", "@base-ui/react 1.9.0", "react-aria-components 1.23.0", "@headlessui/react 2.2.10", "React Server Components (react.dev reference, living)", "Next.js App Router"]

## [D2] Summary
**TL;DR:** Whether a Server Component file may import an unstyled ("headless") primitive depends on where the library marks its client code. React's reference says a library updated for Server Components already carries its own `'use client'` markers and can then be used directly from Server Components ✅[^D2-react-use-client]. Base UI 1.9.0 and Headless UI 2.2.10 put the directive at the top of the component files read here while their root entry files have none ✅[^D2-baseui-dialogroot][^D2-baseui-button][^D2-baseui-index][^D2-hui-dialog][^D2-hui-index]; for Radix, the `@radix-ui/react-dialog` 1.3.4 file starts with it while the `radix-ui` 1.8.4 root entry has none ✅[^D2-radix-dialog][^D2-radix-index]; React Aria Components 1.23.0 takes a different approach (How it works, step 3). Across the boundary only serializable props travel (primitives, iterables such as arrays, `Date`, plain objects, Server Functions, elements, Promises): a function that is neither a Server Function nor exported from a client-marked module cannot be passed from a Server Component to a Client Component ✅[^D2-react-use-client].

## [D2] Problem
In an app built on React Server Components (RSC), the app is server-rendered by default, and `'use client'` is what opens a client part of the module tree ✅[^D2-react-use-client]. A component defined in a file with no directive, and that is not a transitive dependency of a client-marked module (imported by one, directly or through other modules), is therefore a Server Component ✅[^D2-react-use-client], and the same one-line import of a dialog behaves differently per library: for three of the four libraries here the component files read carry the directive ✅[^D2-radix-dialog][^D2-baseui-dialogroot][^D2-hui-dialog] (How it works, step 3), while React Aria Components needs the client wrapper described in How it works, step 3. Without knowing which case applies, developers either wrap every primitive in their own client file, which turns the wrapper's whole import subtree into client code ✅[^D2-react-use-client], or, from server code, they pass a render function to a primitive, which React does not support across the boundary unless it is a Server Function or exported from a client-marked module ✅[^D2-react-use-client].

## [D2] How it works
…
3. **Library: where each one marks client code** (files fetched on 2026-12-16):
…
   | Library @ version | A bare import resolves to | Where the client marker sits | From a Server Component file |
   |---|---|---|---|
…
   | `react-aria-components` 1.23.0 | `./dist/exports/index.mjs` for `import`, with `client-only` `^0.0.1` among the dependencies ✅[^D2-rac-pkg] | No `'use client'`; the root entry and `dist/exports/Button.mjs` both contain `import "client-only";` ✅[^D2-rac-index][^D2-rac-button-entry] | Build-time error, per the files' own comment ✅[^D2-rac-index][^D2-rac-button-entry] |
…
7. **Library: each project's own App Router or SSR advice.** Among the files read here, React Aria Components is the only one whose files state a Next.js RSC outcome (step 3). Its `SSRProvider` page gives the React-version rule above ✅[^D2-ra-ssrprovider]. Headless UI's Menu page has a Next.js section, but it concerns `Link` in Next.js v12 or older ✅[^D2-hui-menu]. No saved Radix or Base UI page gives an App Router setup step.

## [D2] Worked example
…
3. **`import { Button } from 'react-aria-components'`.**
…
   - That file contains `import "client-only";` and a comment that this causes a build-time error when the package is imported from a React Server Component in a framework like Next.js ✅[^D2-rac-index].
   - Fix: import `Button` in a file that starts with `'use client'` and render that component from the page. A class-name function such as React Aria styling page's `<ListBoxItem className={({isSelected}) => isSelected ? 'selected' : 'unselected'}>` example ✅[^D2-ra-styling] lives in a `'use client'` file too.

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
…
| Your own `'use client'` wrapper file | Can pass event handlers, render functions and `forwardRef` children ✅[^D2-react-use-client]; the only option for React Aria Components ✅[^D2-rac-index] | The wrapper and its transitive dependencies become client code, sent to and run by the client ✅[^D2-react-use-client] |

## References

### D1: `react/data-fetching/client-cache-with-nextjs-app-router.md`
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: Server Components as loaders, client per request, hydration, streaming, data ownership, Server Actions, the experimental package (Summary, How it works, Worked example, Edge cases, Trade-offs). [^D1-tq-ssr]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs (v16.5.2, last updated 2026-10-14), living. Rank 1. Backs: `refresh`, `revalidatePath`, `revalidateTag`, single roundtrip, one Server Function at a time (Summary, How it works 8, Worked example, Edge cases). [^D1-next-mutating]

### D2: `react/ui-libraries/primitives-in-server-components.md`
- ['use client' directive](https://react.dev/reference/rsc/use-client) — React team, living. Rank 1. Backs: Summary, Problem, How it works 1–3 and 5, Worked example, Edge cases, Trade-offs. [^D2-react-use-client]
- [SSRProvider (React Aria)](https://react-spectrum.adobe.com/react-aria/SSRProvider.html) — Adobe, living. Rank 1. Backs: How it works 6–7, Edge cases. [^D2-ra-ssrprovider]
- [Styling (React Aria)](https://react-spectrum.adobe.com/react-aria/styling.html) — Adobe, living. Rank 1. Backs: How it works 4, Worked example 3. [^D2-ra-styling]
- [Menu (Headless UI)](https://headlessui.com/react/menu) — Tailwind Labs, living. Rank 1. Backs: How it works 4 and 7. [^D2-hui-menu]
- [radix-ui@1.8.4 dist/index.mjs](https://unpkg.com/radix-ui@1.8.4/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D2-radix-index]
- [@radix-ui/react-dialog@1.3.4 dist/index.mjs](https://unpkg.com/@radix-ui/react-dialog@1.3.4/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2, 3 and 6, Edge cases. [^D2-radix-dialog]
- [@base-ui/react@1.9.0 index.mjs](https://unpkg.com/@base-ui/react@1.9.0/index.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D2-baseui-index]
- [@base-ui/react@1.9.0 dialog/root/DialogRoot.mjs](https://unpkg.com/@base-ui/react@1.9.0/dialog/root/DialogRoot.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3, Worked example 1. [^D2-baseui-dialogroot]
- [@base-ui/react@1.9.0 button/Button.mjs](https://unpkg.com/@base-ui/react@1.9.0/button/Button.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2–3. [^D2-baseui-button]
- [react-aria-components@1.23.0 package.json](https://unpkg.com/react-aria-components@1.23.0/package.json) — Adobe, npm package file, fetched 2026. Rank 1. Backs: How it works 3, Worked example 3. [^D2-rac-pkg]
- [react-aria-components@1.23.0 dist/exports/index.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/exports/index.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: Summary, Problem, How it works 3 and 7, Worked example 3, Trade-offs. [^D2-rac-index]
- [react-aria-components@1.23.0 dist/exports/Button.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/exports/Button.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D2-rac-button-entry]
- [@headlessui/react@2.2.10 dist/headlessui.esm.js](https://unpkg.com/@headlessui/react@2.2.10/dist/headlessui.esm.js) — Tailwind Labs, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D2-hui-index]
- [@headlessui/react@2.2.10 dist/components/dialog/dialog.js](https://unpkg.com/@headlessui/react@2.2.10/dist/components/dialog/dialog.js) — Tailwind Labs, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2, 3 and 6, Edge cases. [^D2-hui-dialog]
