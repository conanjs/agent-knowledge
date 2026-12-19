# Patch-round judge input: excerpts of 13 typed docs of knowledge/react/

Round 2 of the check of tracker item T-bda7xm. Round 1 judged a sample of the claims each doc adds beyond its deep dive; the docs were then patched. This file holds only the patched passages, so that one judge can re-check them: for each doc, the lines that were changed or that a round-1 finding named, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). The full text of each doc is in `knowledge/`; sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and the round-1 claim it replaces.

## [D1] React Effects: setup, cleanup, dependencies and when not to use one
Doc D1: `knowledge/react/core/effects.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "Node.js 24.22.1 (probe)"] · round-1 group: `react/effects`

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| An Effect re-runs in a loop although it has a dependency array | One of the dependencies is different on every re-render ✅[^D1-useeffect] | Find the dependency that changes, then use one of react.dev's usual fixes: update state based on the previous state, remove an unnecessary object or function dependency (How it works 5), or read the latest props and state through an Effect Event (How it works 7); wrap its creation in `useMemo` or `useCallback` only as a last resort, if these did not help ✅[^D1-useeffect] |

## [D2] React Compiler: automatic memoization at build time
Doc D2: `knowledge/react/core/react-compiler.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3 (the compiler also supports React 17 and 18)", "babel-plugin-react-compiler (react.dev installation page, read 2026-12-16)", "eslint-plugin-react-hooks, preset recommended-latest", "@vitejs/plugin-react 6.0.0 or later for the Vite preset"] · round-1 group: `react/g-core`

## [D2] Problem
React by default renders every component nested inside an updated component, which is not optimal for performance if that component is very high in the tree ✅[^D2-render-commit]. The manual answer is to wrap calculations in `useMemo`, and react.dev's guidance for that is to measure first: memoizing a calculation might make sense when its logged time adds up to a significant amount, say 1 ms or more ✅[^D2-no-effect]. Done by hand across a codebase, this is easy to get wrong and easy to overdo. The compiler does the wrapping at build time, but only for code that follows the Rules of React, so a team needs to know how to turn it on, how to see what it skipped, and how to limit it to part of the code.

## [D3] React 19 APIs, minor releases and the Rules of React
Doc D3: `knowledge/react/core/react-19-apis-and-rules.md` · type: reference · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "react.dev reference labelled react@19.3 (read 2026-12-16)"] · round-1 group: `react/g-core`

## [D3] Scope
The exports of the `react` package and the entry points of `react-dom` as the react.dev reference labelled react@19.3 lists them; the features each of the four 19.x minor releases (19.0.0 to 19.3.0) added; and the Rules of React, including the Rules of Hooks, with the modal verb each one uses. A Hook is a function such as `useState`: the reference describes Hooks as JavaScript functions that represent a special type of reusable UI (user interface) logic, with restrictions on where they can be called ✅[^D3-ref-index]. Patch releases, Server Components internals and the options of the React Compiler are outside this catalog.

## [D4] Upgrading React 18 to 19: breaking changes, removals and codemods
Doc D4: `knowledge/react/core/upgrade-react-18-to-19.md` · type: reference · status: verified · applies-to: ["react 18.3 to 19.0", "react-dom 18.3 to 19.0", "@types/react and @types/react-dom 19", "React 19 Upgrade Guide (react.dev, read 2026-12-16)"] · round-1 group: `react/g-core`

## [D4] Catalog
…
| Removed | Deprecated since | Replacement | Codemod (`npx codemod@latest …`) |
|---|---|---|---|
…
| `react-dom/test-utils`, every function except `act` ✅[^D4-upgrade] | — | None in the package: they error when called; the warning page lists alternatives | — |
…
| Deprecated | Use instead | Source |
|---|---|---|
…
| `act` from `react-dom/test-utils`, which logs that it is deprecated in favor of `React.act` | `act` from `react` (codemod `react/19/replace-act-import`) | ✅[^D4-upgrade] |

## [D5] A client cache next to the Next.js App Router: which layer owns what
Doc D5: `knowledge/react/data-fetching/client-cache-with-nextjs-app-router.md` · type: concept · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"] · round-1 group: `react/g-data-fetching`

## [D5] Summary
**TL;DR:** In the App Router a Server Component prefetches into a library client that lives for one request and hands the data to the browser's cache; from then on the browser cache owns that data. React Query has no way to revalidate a Server Component, so data rendered in both a Server Component and a Client Component goes out of sync once the client refetches ✅[^D5-tq-ssr]. A mutation therefore touches two layers. The library's client cache is invalidated or updated with the library's own API (How it works, step 8). What Next.js rendered on the server is refreshed the Next.js way, which its docs do with `refresh`, `revalidatePath` or `revalidateTag` in a Server Function ✅[^D5-next-mutating].

## [D6] TanStack Query, SWR, RTK Query and Apollo Client compared
Doc D6: `knowledge/react/data-fetching/libraries-compared.md` · type: reference · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"] · round-1 group: `react/g-data-fetching`

## [D6] Lookup notes
…
- **Apollo Client with Next.js: `fetch` options and tests.** `fetchOptions` on the `HttpLink` pass Next.js-related `fetch` options, and `context.fetchOptions` overrides them for one query ✅[^D6-apollo-nextjs-readme]. The package uses some singleton instances on the browser side; tests must reset them between tests, and the `resetApolloClientSingletons` helper does that (`afterEach(resetApolloClientSingletons)`) ✅[^D6-apollo-nextjs-readme].

## [D7] Prefetch in a Server Component and hydrate with TanStack Query in the App Router
Doc D7: `knowledge/react/data-fetching/prefetch-and-hydrate-tanstack-query.md` · type: how-to · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, @tanstack/react-query 5.108.7, Node.js 24.22.1 on Windows 11, headless Edge (Chromium 159)"] · round-1 group: `react/g-data-fetching`

## [D7] Goal & prerequisites
…
- For async Server Components: if you get a type error with TypeScript lower than 5.1.3 and `@types/react` lower than 18.2.8, the guide recommends updating both to the latest versions, or, as a temporary workaround, adding `{/* @ts-expect-error Server Component */}` where the component is used inside another ✅[^D7-tq-ssr].

## [D7] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
…
| A type error on an async Server Component | With TypeScript lower than 5.1.3 and `@types/react` lower than 18.2.8 ✅[^D7-tq-ssr] | Update both, or as a temporary workaround add `{/* @ts-expect-error Server Component */}` where the component is used ✅[^D7-tq-ssr] |

## [D8] Unstyled primitive libraries and the server-client boundary
Doc D8: `knowledge/react/ui-libraries/primitives-in-server-components.md` · type: concept · status: verified · applies-to: ["radix-ui 1.8.4 (@radix-ui/react-dialog 1.3.4, @radix-ui/react-slot 1.5.3)", "@base-ui/react 1.9.0", "react-aria-components 1.23.0", "@headlessui/react 2.2.10", "React Server Components (react.dev reference, living)", "Next.js App Router"] · round-1 group: `react/g-primitives-in-server-components`

## [D8] Summary
**TL;DR:** Whether a Server Component file may import an unstyled ("headless") primitive depends on where the library marks its client code. React's reference says a library updated for Server Components already carries its own `'use client'` markers and can then be used directly from Server Components ✅[^D8-react-use-client]. Base UI 1.9.0 and Headless UI 2.2.10 put the directive at the top of the component files read here while their root entry files have none ✅[^D8-baseui-dialogroot][^D8-baseui-button][^D8-baseui-index][^D8-hui-dialog][^D8-hui-index]; for Radix, the `@radix-ui/react-dialog` 1.3.4 file starts with it while the `radix-ui` 1.8.4 root entry has none ✅[^D8-radix-dialog][^D8-radix-index]; React Aria Components 1.23.0 imports `client-only` in its entry files, which its own comment says causes a build-time error when imported from a React Server Component ✅[^D8-rac-index][^D8-rac-button-entry]. Across the boundary only serializable props travel (primitives, iterables such as arrays, `Date`, plain objects, Server Functions, elements, Promises): a function that is neither a Server Function nor exported from a client-marked module cannot be passed from a Server Component to a Client Component ✅[^D8-react-use-client].

## [D8] Problem
In an app built on React Server Components (RSC), the app is server-rendered by default, and `'use client'` is what opens a client part of the module tree ✅[^D8-react-use-client]. A component defined in a file with no directive, and imported by no client-marked module, is therefore a Server Component ✅[^D8-react-use-client], and the same one-line import of a dialog behaves differently per library: for three of the four libraries here the component files read carry the directive ✅[^D8-radix-dialog][^D8-baseui-dialogroot][^D8-hui-dialog] (How it works, step 3), while React Aria Components marks its entry files client-only, which per its own comment causes a build-time error when they are imported from a React Server Component in a framework like Next.js ✅[^D8-rac-index][^D8-rac-button-entry]. Without knowing which case applies, developers either wrap every primitive in their own client file, which turns the wrapper's whole import subtree into client code ✅[^D8-react-use-client], or they pass a render function or a `forwardRef` child from server code and hit errors.

## [D9] React stores compared: Redux Toolkit, Zustand, Jotai, MobX, XState
Doc D9: `knowledge/react/state-management/stores-compared.md` · type: reference · status: verified · applies-to: ["React 19 (react.dev pages showing react@19.3, read 2026-12-16)", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "Zustand 5", "Jotai 3", "MobX 7 with mobx-react-lite", "XState 5 stable with @xstate/react (the XState v6 beta pages are marked as such)"] · round-1 group: `react/g-state-management`

## [D9] Catalog
…
| Store | Rule | Strength |
|---|---|---|
…
| Redux | Call `useSelector` many times, each retrieving a smaller amount of data, instead of one larger call that returns several results in an object, while keeping a balance of granularity: if a component needs all fields in a slice of the state, write one `useSelector` that returns that whole slice ✅[^D9-redux-style] | "prefer" |
…
| Store | Fits when | Named cost, limit or design note |
|---|---|---|

## [D9] Takeaways
…
- In Redux and Zustand, make each selector return a primitive or a stored reference: in Zustand, one selector per value or `useShallow`; in Redux, several small `useSelector` calls, or one that returns a whole slice when the component needs all of its fields. [rule-candidate]

## [D10] Where a piece of React state belongs
Doc D10: `knowledge/react/state-management/where-state-belongs.md` · type: concept · status: verified · applies-to: ["React 19 (react.dev pages showing react@19.3, read 2026-12-16)", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "TanStack Query docs (the page on client state, read 2026-12-16)"] · round-1 group: `react/g-state-management`

## [D10] Summary
**TL;DR:** Every piece of state gets one owning component, which React calls a "single source of truth" ✅[^D10-rd-sharing], and state should not hold redundant or duplicated information: a value that can be calculated from other state can be calculated while rendering instead of being stored ✅[^D10-rd-managing]. Start with React's own tools (local state, lifting, a reducer, context): React recommends `useState` and `useReducer` over `useSyncExternalStore` when possible ✅[^D10-rd-uses]. Data that a backend owns is server state: TanStack Query's docs say client-state libraries can store it, "albeit inefficiently" compared with a server-state library ✅[^D10-tanstack].

## [D11] UI library styling and React Server Components
Doc D11: `knowledge/react/ui-libraries/styling-and-server-components.md` · type: concept · status: verified · applies-to: ["@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"] · round-1 group: `react/g-ui-libraries`

## [D11] Summary
**TL;DR:** A UI library either generates its CSS while the application runs (runtime CSS-in-JS, for example Emotion, which Material UI uses by default ✅[^D11-mui-sc]) or has it ready before the application runs: CSS files that the library ships and the app imports ✅[^D11-mantine-next], Tailwind's utilities, generated when the CSS is compiled ✅[^D11-tw-utility], or build-time CSS-in-JS such as Pigment CSS ✅[^D11-mui-pigment]. Runtime engines lean on React context, which Server Components do not have ✅[^D11-mui-pigment], so in the Next.js App Router their components run as Client Components and a style registry collects the CSS of each server render and puts it into the HTML ✅[^D11-next-cssinjs]. Static CSS needs no registry, but a library can still need Client Components for another reason: Mantine ships CSS files and still cannot be used as Server Components, because its components need context ✅[^D11-mantine-next].

## [D11] Worked example
A procedure, not a run: Material UI 9.6.0 in a Next.js App Router project, following Material UI's Next.js integration page ✅[^D11-mui-nextjs] (the build and its output were not run for this doc):
…
3. Only for a custom font other than Roboto: create `src/theme.ts` with the `'use client'` directive, set `typography.fontFamily` to the font's CSS variable (`'var(--font-inter)'`), and render `<ThemeProvider theme={theme}>` inside the cache provider ✅[^D11-mui-nextjs].
4. Only when a styling solution other than Emotion customizes the components (CSS Modules, Tailwind CSS, plain CSS): pass `options={{ enableCssLayer: true }}`. Material UI's styles are then wrapped in a CSS `@layer mui` rule, which is overridden by anonymous-layer styles: CSS Modules, Tailwind CSS, or plain CSS that does not use `@layer` ✅[^D11-mui-nextjs].
5. For a page whose controls read the URL (`useSearchParams()` for filters, tabs, pagination): keep `page.tsx` a Server Component when possible and wrap only the client subtree that calls `useSearchParams` in `<Suspense>` ✅[^D11-mui-nextjs].

## [D12] React UI libraries compared
Doc D12: `knowledge/react/ui-libraries/ui-libraries-compared.md` · type: reference · status: verified · applies-to: ["@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "radix-ui (version not confirmed)", "React Aria Components (version not confirmed)", "shadcn/ui CLI (version not confirmed)", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"] · round-1 group: `react/g-ui-libraries`

## [D12] Catalog
…
| Project | Rule | Condition or detail |
|---|---|---|
…
| Tailwind CSS | In component-based libraries, avoiding conflicting classes often means exposing specific props for styling customizations instead of letting consumers add extra classes ✅[^D12-tw-utility] | Extra classes added by consumers from outside a component will often conflict ✅[^D12-tw-utility] |

## [D13] React best practices
Doc D13: `knowledge/react/best-practices.md` · type: reference · status: verified · applies-to: ["react and react-dom 19.0 to 19.3 (react.dev reference labelled react@19.3, read 2026-12-16)", "babel-plugin-react-compiler with eslint-plugin-react-hooks, preset recommended-latest", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "Zustand 5", "MobX 7 with mobx-react-lite", "XState 5 with @xstate/react", "@tanstack/react-query v5", "RTK Query in @reduxjs/toolkit (the pages state no version)", "@apollo/client 4 with @apollo/client-integration-nextjs 0.14.5", "Next.js 16 App Router (docs 16.5.2)", "@base-ui/react 1.9.0", "radix-ui 1.8.4, react-aria-components 1.23.0, @headlessui/react 2.2.10", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "lab observations: react and react-dom 19.3.1, next 16.5.2"] · round-1 group: `react/g-best-practices-and-learning-path`

## [D13] Lookup notes
…
- **Manual memoization with the compiler on.** Whether manual `useMemo`, `useCallback` and `React.memo` are still needed is an open conflict, with both sides and their sources in `core/react-compiler.md` §Edge cases, so no row here says to remove existing memoization. In the lab of 2026-12-16 (`research/nextjs/lab-conflicts-2026-12-16/README.md`, run 2, babel-plugin-react-compiler 1.0.0) the compiler skipped a component that wrote a ref during render, and only a hand-written `memo` kept its child from re-rendering; that is one case, not a count.
- **Several Transitions at once.** Whether they render together is an open conflict, with both sides and their sources in `core/suspense-transitions-and-actions.md` §Edge cases. In the lab of 2026-12-16 (run 1, react 19.3.1 development build) an unrelated Transition committed while another was suspended on data, but two async Actions in flight at once still committed together; test other cases on your version before relying on either behaviour.

## References

### D1: `react/core/effects.md`
- [useEffect](https://react.dev/reference/react/useEffect) — React team (react.dev), living. Rank 1. Backs: How it works 1 to 8, Worked example, Edge cases, Trade-offs. [^D1-useeffect]

### D2: `react/core/react-compiler.md`
- [Render and Commit](https://react.dev/learn/render-and-commit) — React team (react.dev), living. Rank 1. Backs: Problem (nested components render by default). [^D2-render-commit]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: Problem (the 1 ms guidance), Edge cases (one side of the open conflict). [^D2-no-effect]

### D3: `react/core/react-19-apis-and-rules.md`
- [React Reference Overview](https://react.dev/reference/react) — React team (react.dev), react@19.3, living. Rank 1. Backs: Scope, Catalog (the `react` package, `react-dom` and the other sections), Lookup notes. [^D3-ref-index]

### D4: `react/core/upgrade-react-18-to-19.md`
- [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) — React team (react.dev blog), 2024. Rank 1. Backs: Catalog (order of work, removals, deprecations, behaviour changes, TypeScript changes), Lookup notes. [^D4-upgrade]

### D5: `react/data-fetching/client-cache-with-nextjs-app-router.md`
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: Server Components as loaders, client per request, hydration, streaming, data ownership, Server Actions, the experimental package (Summary, How it works, Worked example, Edge cases, Trade-offs). [^D5-tq-ssr]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs (v16.5.2, last updated 2026-10-14), living. Rank 1. Backs: `refresh`, `revalidatePath`, `revalidateTag`, single roundtrip, one Server Function at a time (Summary, How it works 8, Worked example, Edge cases). [^D5-next-mutating]

### D6: `react/data-fetching/libraries-compared.md`
- [Apollo Client support for the Next.js App Router (README)](https://github.com/apollographql/apollo-client-integrations/blob/%40apollo/client-integration-nextjs%400.14.5/packages/nextjs/README.md) — Apollo GraphQL, `@apollo/client-integration-nextjs` 0.14.5. Rank 1. Backs: `registerApolloClient`, `ApolloNextAppProvider`, `PreloadQuery`, absolute URI, no overlap, `fetchOptions`, test singletons (Catalog, Lookup notes). [^D6-apollo-nextjs-readme]

### D7: `react/data-fetching/prefetch-and-hydrate-tanstack-query.md`
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: every step, the Verify checks and the Troubleshooting rows except the last. [^D7-tq-ssr]

### D8: `react/ui-libraries/primitives-in-server-components.md`
- ['use client' directive](https://react.dev/reference/rsc/use-client) — React team, living. Rank 1. Backs: Summary, Problem, How it works 1–3 and 5, Worked example, Edge cases, Trade-offs. [^D8-react-use-client]
- [radix-ui@1.8.4 dist/index.mjs](https://unpkg.com/radix-ui@1.8.4/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D8-radix-index]
- [@radix-ui/react-dialog@1.3.4 dist/index.mjs](https://unpkg.com/@radix-ui/react-dialog@1.3.4/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2, 3 and 6, Edge cases. [^D8-radix-dialog]
- [@base-ui/react@1.9.0 index.mjs](https://unpkg.com/@base-ui/react@1.9.0/index.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D8-baseui-index]
- [@base-ui/react@1.9.0 dialog/root/DialogRoot.mjs](https://unpkg.com/@base-ui/react@1.9.0/dialog/root/DialogRoot.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3, Worked example 1. [^D8-baseui-dialogroot]
- [@base-ui/react@1.9.0 button/Button.mjs](https://unpkg.com/@base-ui/react@1.9.0/button/Button.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2–3. [^D8-baseui-button]
- [react-aria-components@1.23.0 dist/exports/index.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/exports/index.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: Summary, Problem, How it works 3 and 7, Worked example 3, Trade-offs. [^D8-rac-index]
- [react-aria-components@1.23.0 dist/exports/Button.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/exports/Button.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D8-rac-button-entry]
- [@headlessui/react@2.2.10 dist/headlessui.esm.js](https://unpkg.com/@headlessui/react@2.2.10/dist/headlessui.esm.js) — Tailwind Labs, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D8-hui-index]
- [@headlessui/react@2.2.10 dist/components/dialog/dialog.js](https://unpkg.com/@headlessui/react@2.2.10/dist/components/dialog/dialog.js) — Tailwind Labs, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2, 3 and 6, Edge cases. [^D8-hui-dialog]

### D9: `react/state-management/stores-compared.md`
- [Style Guide | Redux](https://redux.js.org/style-guide/) — Redux maintainers, living. Rank 1. Backs: Catalog, Redux rows of the first three tables. [^D9-redux-style]

### D10: `react/state-management/where-state-belongs.md`
- [Managing State – React](https://react.dev/learn/managing-state) — React team, living (react.dev, read 2026-12-16). Rank 1. Backs: Summary, Problem, Mental model artifact, How it works 3, 4. [^D10-rd-managing]
- [Sharing State Between Components – React](https://react.dev/learn/sharing-state-between-components) — React team, living. Rank 1. Backs: Summary, How it works 2. [^D10-rd-sharing]
- [useSyncExternalStore – React](https://react.dev/reference/react/useSyncExternalStore) — React team, living (page shows react@19.3). Rank 1. Backs: Summary, How it works 5, Edge cases. [^D10-rd-uses]
- [Does TanStack Query replace Redux, MobX or other global state managers?](https://tanstack.com/query/latest/docs/framework/react/guides/does-this-replace-client-state) — TanStack, living. Rank 1. Backs: Summary, Problem, How it works 6, Edge cases. [^D10-tanstack]

### D11: `react/ui-libraries/styling-and-server-components.md`
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: `AppRouterCacheProvider`, the worked example, `enableCssLayer`, the `Link` wrapper, the Suspense recommendation and fallback advice. [^D11-mui-nextjs]
- [Using styled-components](https://mui.com/material-ui/integrations/styled-components/) — MUI, living. Rank 1. Backs: Emotion as Material UI's default, `styled()` injecting CSS. [^D11-mui-sc]
- [A preview of Pigment CSS: the next generation of CSS-in-JS](https://mui.com/blog/introducing-pigment-css/) — MUI, 2024. Rank 1. Backs: context and Server Components, zero-runtime processing, the measured figures, alpha status, the rejected atomic-class tools. [^D11-mui-pigment]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: styles imports, context requirement, `'use client'` entry points, compound components, `Link` passed directly. [^D11-mantine-next]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: CSS generated from the classes found by scanning files, the compiled `hover:` rule. [^D11-tw-utility]
- [How to use CSS-in-JS libraries](https://nextjs.org/docs/app/guides/css-in-js) — Vercel / Next.js, living. Rank 1. Backs: the style registry, `useServerInsertedHTML`, streaming behaviour, the supported-libraries lists. [^D11-next-cssinjs]

### D12: `react/ui-libraries/ui-libraries-compared.md`
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: v4.3, compiled stylesheet, conflicting classes, styling props, inline styles. [^D12-tw-utility]
