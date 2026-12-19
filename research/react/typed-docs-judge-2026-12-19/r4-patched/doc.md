# Patch-round judge input: excerpts of 14 typed docs of knowledge/react/

Round 4 of the check of tracker item T-bda7xm. Round 1 judged a sample of the claims each doc adds beyond its deep dive; the docs were then patched. This file holds only the patched passages, so that one judge can re-check them: for each doc, the lines that were changed or that a round-1 finding named, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). The full text of each doc is in `knowledge/`; sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and the round-1 claim it replaces.

## [D1] React best practices
Doc D1: `knowledge/react/best-practices.md` · type: reference · status: verified · applies-to: ["react and react-dom 19.0 to 19.3 (react.dev reference labelled react@19.3, read 2026-12-16)", "babel-plugin-react-compiler with eslint-plugin-react-hooks, preset recommended-latest", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "Zustand 5", "MobX 7 with mobx-react-lite", "XState 5 with @xstate/react", "@tanstack/react-query v5", "RTK Query in @reduxjs/toolkit (the pages state no version)", "@apollo/client 4 with @apollo/client-integration-nextjs 0.14.5", "Next.js 16 App Router (docs 16.5.2)", "@base-ui/react 1.9.0", "radix-ui 1.8.4, react-aria-components 1.23.0, @headlessui/react 2.2.10", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "lab observations: react and react-dom 19.3.1, next 16.5.2"] · round-1 group: `react/g-best-practices-r3`

## [D1] Catalog
…
| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
…
| RB-5 | Keeping a codebase inside the rules | Wrap the app in `<StrictMode>` and run `eslint-plugin-react-hooks`; read a development-only double call as a test of purity, not as a bug to switch off | always | react.dev "strongly recommends" Strict Mode together with React's ESLint plugin ✅[^D1-rules]; Strict Mode calls some of your functions (only the ones that should be pure) twice in development, and is development-only ✅[^D1-strictmode]; `core/react-19-apis-and-rules.md` §Lookup notes, `core/render-commit-and-state.md` §How it works 9 |
…
| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
…
| RB-43 | A parent needs to focus, scroll or measure a DOM node inside your component | Accept `ref` as a prop and pass it to the inner DOM node, with no new `forwardRef` wrapper; when the parent should get less than the whole node, expose only the methods it calls through `useImperativeHandle`; do not use a ref for behaviour a prop can express, such as opening a modal | always | Your own components do not expose their inner DOM nodes until they pass `ref` on ✅[^D1-useref]; since React 19 a function component can access `ref` as a prop, new function components no longer need `forwardRef`, and the React team says future versions will deprecate it ✅[^D1-blog-19]; a handle gives the parent only the methods you choose, and the reference calls `{ open, close }` on a `Modal` an overuse of refs: you should only use refs for imperative behaviours that props cannot express, so it is better to take `isOpen` as a prop ✅[^D1-imph]; `core/refs-and-dom-access.md` §How it works 6 and 7, §Edge cases, §Trade-offs |
…
| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
…
| RB-16 | Reading a Promise with `use` | Pass a Promise that is cached, so that the same instance is reused across renders; do not create it in the render that reads it | always | Passing a Promise created during render to `use` makes React warn about an uncached promise, except via a Suspense-compatible library or framework ✅[^D1-blog-19]; without a framework, the Promise has to be cached ✅[^D1-suspense]; `core/suspense-transitions-and-actions.md` §How it works 11, §Edge cases |
…
| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
…
| RB-40 | A major upgrade of a UI library (Tailwind CSS v4, Material UI v9) | Check its browser and Node.js requirements first; run the upgrade tool or codemods in a new branch, then review the diff and test in the browser | upgrade | Tailwind v4.0 targets Safari 16.4, Chrome 111 and Firefox 128, its upgrade tool needs Node.js 20 or higher, and the guide says to run it in a new branch ✅[^D1-tw-upgrade]; Material UI v9 raised its default bundle targets and provides codemods for some removed APIs (others require manual replacements) ✅[^D1-mui-v9]; `ui-libraries/ui-libraries-compared.md` §Catalog (Rules each project states) |

## [D2] Upgrading React 18 to 19: breaking changes, removals and codemods
Doc D2: `knowledge/react/core/upgrade-react-18-to-19.md` · type: reference · status: verified · applies-to: ["react 18.3 to 19.0", "react-dom 18.3 to 19.0", "@types/react and @types/react-dom 19", "React 19 Upgrade Guide (react.dev, read 2026-12-16)"] · round-1 group: `react/g-core-r3-3`

## [D2] Catalog
…
| # | Action | Command or detail |
|---|---|---|
…
| 6 | Run the type codemods (TypeScript only) | `npx types-react-codemod@latest preset-19 ./path-to-app`; optionally, if you have a lot of legacy code relying on unsound access to `element.props`, you can also run `npx types-react-codemod@latest react-element-default-any-props ./path-to-your-react-ts-files` ✅[^D2-upgrade] |

## [D3] The client server-state cache: keys, staleness, refetching and invalidation
Doc D3: `knowledge/react/data-fetching/client-cache-model.md` · type: concept · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"] · round-1 group: `react/g-data-fetching-r3-1`

## [D3] Summary
**TL;DR:** A client server-state cache stores each server answer under a key, hands the stored copy to every component that asks for that key, and decides when to fetch it again. In TanStack Query 5 a cached answer is stale at once by default, and a stale query is refetched in the background when a new instance mounts, the window is refocused or the network reconnects ✅[^D3-tq-defaults]. `staleTime` sets how long data counts as fresh, `gcTime` sets how long an unused entry stays in memory, and after a mutation you can invalidate a key, or update the UI optimistically by rendering the mutation's returned `variables` or writing the expected result into the cache in `onMutate` (and invalidating in `onSettled`) ✅[^D3-tq-defaults][^D3-tq-optimistic].

## [D4] A client cache next to the Next.js App Router: which layer owns what
Doc D4: `knowledge/react/data-fetching/client-cache-with-nextjs-app-router.md` · type: concept · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"] · round-1 group: `react/r3-t-y3dtyh`

## [D4] Summary
**TL;DR:** In the App Router a Server Component prefetches into a per-component or per-request library client (How it works, step 2) and hands the data to the browser's cache (step 3); React Query has no way to revalidate a Server Component, so data rendered in both a Server Component and a Client Component goes out of sync once the client refetches ✅[^D4-tq-ssr]. A mutation affecting data rendered on both sides therefore touches two layers. For the library's client cache, see How it works, step 8, and the invalidation APIs listed in `react/data-fetching/libraries-compared.md` (Invalidation after a mutation). What Next.js rendered on the server is refreshed the Next.js way, which its docs do with `refresh`, `revalidatePath` or `revalidateTag` in a Server Function ✅[^D4-next-mutating].

## [D5] TanStack Query, SWR, RTK Query and Apollo Client compared
Doc D5: `knowledge/react/data-fetching/libraries-compared.md` · type: reference · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"] · round-1 group: `react/g-data-fetching-r3-2`

## [D5] Catalog
…
| Library | Setup | What names an entry | Cache model |
|---|---|---|---|
…
| Apollo Client | A local, normalized, in-memory cache of GraphQL results (`InMemoryCache`) ✅[^D5-apollo-cache] | A cache ID per object: by default `__typename` and `id` (or `_id`) joined by a colon, such as `Planet:cGxhbmV0czox` ✅[^D5-apollo-cache] | A flat lookup table of objects that can reference each other, which enables Apollo Client to respond to queries for already-cached data without a network request (see `fetchPolicy` below) ✅[^D5-apollo-cache] |
…
| Library | Option | Default |
|---|---|---|
…
| SWR | `focusThrottleInterval` / `shouldRetryOnError` / `errorRetryInterval` | `5000` ms / `true` / `5000` ms (`10` s under a slow network, 2G, `<= 70Kbps`) ✅[^D5-swr-api] |
…
| Library | API | Behaviour |
|---|---|---|
…
| Apollo Client | `update` function with `cache.modify` | One way to update a cached list directly without refetching: a newly cached object is not automatically added to list fields that should now include it, so you can define an `update` function (alternatively, `refetchQueries`, or `cache.writeQuery` / `cache.writeFragment` inside `update`) ✅[^D5-apollo-mutations] |
…
| Library | Rule | Reason the project gives |
|---|---|---|
…
| TanStack Query | Avoid rendering the result of `queryClient.query` on the server or passing it to another component, even a Client Component (a rule of thumb) ✅[^D5-tq-ssr] | From the React Query perspective, treat Server Components as a place to prefetch data, nothing more (Server Components may still own other data) ✅[^D5-tq-ssr] |

## [D6] React Effects: setup, cleanup, dependencies and when not to use one
Doc D6: `knowledge/react/core/effects.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "Node.js 24.22.1 (probe)"] · round-1 group: `react/g-effects-r3`

## [D6] How it works
…
5. **Why objects and functions count as changed.** An Effect that depends on an object or a function created during rendering might run too often: react.dev's example re-connects after every commit because its `options` object is different for every render. The fix it gives is to create the object, or declare the function, inside the Effect, so that the Effect depends only on values it reads inside (in its example, the `roomId` string); creating a function from scratch on every re-render is not a problem by itself ✅[^D6-useeffect]. One run of plain JavaScript shows the cause: on Node.js 24.22.1, a function that builds an arrow function and an object literal was called twice, and `Object.is` reported `false` for the two functions and `false` for the two objects ✅[^probe-01]. That run is an observation about JavaScript on one runtime, not a React rule; the probe is in `react/core/react-core-deep-dive.md` §4.6.

## [D7] React custom Hooks: what they share, how to name them and when to extract one
Doc D7: `knowledge/react/core/custom-hooks.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"] · round-1 group: `react/g-refs-hooks-and-hydration-r3-1`

## [D7] How it works
…
2. **When the prefix belongs.** A function that calls no Hooks should avoid the `use` prefix and be a regular function, which can then be called anywhere, including inside conditions; a function that uses at least one Hook should get the prefix ✅[^D7-hooks]. React does not technically enforce this, and the page notes rare cases where the prefix may still be helpful—for example, a function such as `useAuth` that does not call Hooks yet when you plan to add Hook calls to it later ✅[^D7-hooks].

## [D8] React server rendering and hydration APIs: entry points, options and returns
Doc D8: `knowledge/react/core/server-rendering-apis-reference.md` · type: reference · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"] · round-1 group: `react/g-refs-hooks-and-hydration-r3-2`

## [D8] Catalog
…
| API | Package | Runs where | Returns | Added |
|---|---|---|---|---|
…
| `prerender(reactNode, options?)` | `react-dom/static` | Web Streams, which includes browsers, Deno and some modern edge runtimes; Node.js has it for compatibility, but it is not recommended there due to worse performance ✅[^D8-static] | A Promise of `{ prelude, postponed }`; rejected if rendering fails ✅[^D8-prerender] | 19.0 ✅[^D8-r19]; returns a postponed state since 19.2 ✅[^D8-r192] |

## [D9] React stores compared: Redux Toolkit, Zustand, Jotai, MobX, XState
Doc D9: `knowledge/react/state-management/stores-compared.md` · type: reference · status: verified · applies-to: ["React 19 (react.dev pages showing react@19.3, read 2026-12-16)", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "Zustand 5", "Jotai 3", "MobX 7 with mobx-react-lite", "XState 5 stable with @xstate/react (the XState v6 beta pages are marked as such)"] · round-1 group: `react/g-state-management-r3`

## [D9] Scope
Five stores as their own docs described them on 2026-12-16, used from React 19 function components. Versions the pages name: the React reference shows react@19.3 ✅[^D9-rd-uses]; the Jotai pages are the Jotai v3 documentation ✅[^D9-jotai-docs]; the MobX site links "Migrating to MobX 7", and `observer` for function components comes from the `mobx-react-lite` package (`mobx-react` adds class component support) ✅[^D9-mobx-readme][^D9-mobx-react]; the `@xstate/react` and actors pages are marked "XState v5 stable" ✅[^D9-xstate-react][^D9-xstate-actors]; Zustand's `useShallow` page describes behaviour "since v5" ✅[^D9-z-shallow]. The Redux pages name no version. Not covered: Valtio, Recoil, signals, data-fetching libraries (RTK Query, TanStack Query, SWR), and exact package versions.

## [D9] Catalog
…
| Store | State is held as | A component subscribes with | It re-renders when | Provider |
|---|---|---|---|---|
…
| Jotai | Composable atoms ✅[^D9-z-compare]; an atom config is an immutable object that holds no value, and the atom value exists in a store ✅[^D9-jotai-atom] | `useAtom(anAtom)` or `useAtomValue(anAtom)` (`useSetAtom` does not subscribe) ✅[^D9-jotai-atom]; `useAtom` is one of the four core categories the docs list (`atom`, `useAtom`, Store, `Provider`) ✅[^D9-jotai-docs] | An atom it uses changes ✅[^D9-z-compare] | Not needed ✅[^D9-z-compare]: without a `Provider` an atom uses the default state ("provider-less mode"); a `Provider` provides state for a component subtree ✅[^D9-jotai-provider] |
…
| Store | API fact |
|---|---|
…
| XState | An actor's snapshot can be read synchronously with `actor.getSnapshot()` or subscribed to with `actor.subscribe(observer)`; exception: callback actors do not produce a snapshot with `.getSnapshot()` and do not emit values with `.subscribe()` ✅[^D9-xstate-actors] |

## [D10] Unstyled primitive libraries and the server-client boundary
Doc D10: `knowledge/react/ui-libraries/primitives-in-server-components.md` · type: concept · status: verified · applies-to: ["radix-ui 1.8.4 (@radix-ui/react-dialog 1.3.4, @radix-ui/react-slot 1.5.3)", "@base-ui/react 1.9.0", "react-aria-components 1.23.0", "@headlessui/react 2.2.10", "React Server Components (react.dev reference, living)", "Next.js App Router"] · round-1 group: `react/g-primitives-in-server-components-r3`

## [D10] Problem
In an app built on React Server Components (RSC), the app is server-rendered by default, and `'use client'` is what opens a client part of the module tree ✅[^D10-react-use-client]. A component defined in a file with no directive, and that is not a transitive dependency of a client-marked module (imported by one, directly or through other modules), is therefore a Server Component ✅[^D10-react-use-client], and the same one-line import of a dialog behaves differently per library: for three of the four libraries here the component files read carry the directive ✅[^D10-radix-dialog][^D10-baseui-dialogroot][^D10-hui-dialog] (How it works, step 3), while React Aria Components marks its entry files client-only, which per its own comment causes a build-time error when they are imported from a React Server Component in a framework like Next.js ✅[^D10-rac-index][^D10-rac-button-entry]. Without knowing which case applies, developers either wrap every primitive in their own client file, which turns the wrapper's whole import subtree into client code ✅[^D10-react-use-client], or they pass a render function or a `forwardRef` child from server code and hit errors ✅[^D10-react-use-client].

## [D10] How it works
…
7. **Library: each project's own App Router or SSR advice.** Among the files read here, React Aria Components is the only one whose files state a Next.js RSC outcome: the comment in `dist/exports/index.mjs` (below `import "client-only"`) names Next.js as a framework where importing it from a React Server Component causes a build-time error ✅[^D10-rac-index]. Its `SSRProvider` page gives the React-version rule above ✅[^D10-ra-ssrprovider]. Headless UI's Menu page has a Next.js section, but it concerns `Link` in Next.js v12 or older ✅[^D10-hui-menu]. No saved Radix or Base UI page gives an App Router setup step.

## [D10] Worked example
…
   - Fix: import `Button` in a file that starts with `'use client'` and render that component from the page. A class-name function such as React Aria styling page's `<ListBoxItem className={({isSelected}) => isSelected ? 'selected' : 'unselected'}>` example ✅[^D10-ra-styling] lives in a `'use client'` file too.

## [D11] Setting up Mantine in the Next.js App Router
Doc D11: `knowledge/react/ui-libraries/set-up-mantine-in-the-app-router.md` · type: how-to · status: verified · applies-to: ["Mantine 9.9.1", "Next.js 16 App Router (docs 16.5.2)", "React Server Components", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, @mantine/core and @mantine/hooks 9.9.1, Node.js 24.22.1 on Windows 11"] · round-1 group: `react/g-ui-libraries-r3-1`

## [D11] Summary
**TL;DR:** Mantine's own Next.js guide (v9.9.1) sets the library up in the App Router in six steps: create the application, install `@mantine/core` and `@mantine/hooks`, install the PostCSS preset, write its config file, put the styles import, `ColorSchemeScript` and `MantineProvider` into `app/layout.tsx`, and start the development server ✅[^D11-mantine-next]. You do not need to add `'use client'` to your pages, layouts or components for Mantine's sake, because the entry points of all `@mantine/*` packages already have it ✅[^D11-mantine-next]; what the guide says cannot be used in a Server Component file is the dotted form of a compound component such as `Popover.Target` ✅[^D11-mantine-next]. A lab run on these versions also got an error for the flat form when its child was bare text (see Verify) ✅[^D11-lab].

## [D12] UI library styling and React Server Components
Doc D12: `knowledge/react/ui-libraries/styling-and-server-components.md` · type: concept · status: verified · applies-to: ["@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"] · round-1 group: `react/g-ui-libraries-r3-1`

## [D12] Summary
**TL;DR:** A UI library either generates its CSS while the application runs (runtime CSS-in-JS, for example Emotion, which Material UI uses by default ✅[^D12-mui-sc]) or has it ready before the application runs: CSS files that the library ships and the app imports ✅[^D12-mantine-next], Tailwind's utilities, generated when the CSS is compiled ✅[^D12-tw-utility], or build-time CSS-in-JS such as Pigment CSS ✅[^D12-mui-pigment]. Traditional runtime engines like Emotion rely heavily on React context, which works only with client-side components ✅[^D12-mui-pigment], so in the Next.js App Router their components run as Client Components and a style registry collects the CSS of each server render and puts it into the HTML ✅[^D12-next-cssinjs]. Even when a library ships CSS files instead of generating CSS at run time, it can still need Client Components: Mantine ships CSS files and still cannot be used as Server Components, because its components need context ✅[^D12-mantine-next].

## [D12] How it works
…
3. **Context is the constraint, not CSS generation.** All Mantine components require context to support default props and the Styles API, so they cannot be used as Server Components and render on both the server and the client ✅[^D12-mantine-next]. The entry points (`index.js` files) of all `@mantine/*` packages already have the `'use client'` directive, so you do not need to add it to your own pages, layouts and components (dotted compound components are the exception in step 7) ✅[^D12-mantine-next].

## [D13] React UI libraries compared
Doc D13: `knowledge/react/ui-libraries/ui-libraries-compared.md` · type: reference · status: verified · applies-to: ["@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "radix-ui (version not confirmed)", "React Aria Components (version not confirmed)", "shadcn/ui CLI (version not confirmed)", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"] · round-1 group: `react/g-ui-libraries-r3-2`

## [D13] Catalog
…
| Library | Family | Package or command on the project's page | Version shown |
|---|---|---|---|
…
| Base UI | Unstyled primitives | `@base-ui/react` (for example, `import { Menu } from '@base-ui/react/menu'`) ✅[^D13-baseui-styling] | npm 1.9.0 ✅[^D13-baseui-about] |
…
| Library | Accessibility: what the project says it handles | Upgrade model the project states |
|---|---|---|
…
| shadcn/ui | Not stated directly for shadcn/ui on the saved pages; new projects default to Base UI and Radix stays fully supported ✅[^D13-shadcn-baseui] (their own rows are above) | You own the code. A move from Radix to Base UI is optional, and shadcn/ui built an agent skill for it (`pnpm dlx skills add shadcn/ui`) ✅[^D13-shadcn-baseui] |
…
| Project | Rule | Condition or detail |
|---|---|---|
| Radix | Radix recommends installing the `radix-ui` package and importing the primitives you need (alternatively, install each primitive individually) ✅[^D13-radix-intro] | The package is tree-shakeable, so you should only ship the components you use ✅[^D13-radix-intro] |
…
| Material UI | APIs deprecated earlier are removed in v9 ✅[^D13-mui-v9] | Codemods exist for some removals, for example `npx @mui/codemod@latest deprecations/accordion-props <path>`; other removals have manual replacements with no codemod, such as the removed `paragraph` Typography CSS class (replaced with `.MuiTypography-root:where(p)`) ✅[^D13-mui-v9] |
…
| Mantine | CSS modules are the recommended way to apply most styles to Mantine components ✅[^D13-mantine-styles] | Mantine calls them the most performant and flexible way ✅[^D13-mantine-styles] |
…
| Tailwind CSS | Import Tailwind with a regular CSS `@import`, not the v3 `@tailwind` directives ✅[^D13-tw-upgrade] | Customizations can be written in the CSS file that imports Tailwind instead of `tailwind.config.js` ✅[^D13-tw-v4]; a JavaScript config file is still supported for backward compatibility (loaded explicitly with `@config`, not detected automatically), except that `corePlugins`, `safelist` and `separator` are not supported in v4.0 ✅[^D13-tw-upgrade] |

## [D14] React UI library families
Doc D14: `knowledge/react/ui-libraries/ui-library-families.md` · type: concept · status: verified · applies-to: ["@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "radix-ui (version not confirmed)", "React Aria Components (version not confirmed)", "shadcn/ui CLI (version not confirmed)", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"] · round-1 group: `react/g-ui-libraries-r3-3`

## [D14] How it works
…
| Layer | Unstyled primitives | Open code (shadcn/ui) | Component library | Utility CSS (Tailwind CSS) |
|---|---|---|---|---|
…
| Look | You: components ship without styles and can be styled with any styling solution ✅[^D14-radix-intro] | Default styles chosen by shadcn/ui, in code you can modify ✅[^D14-shadcn-intro] | The library: Material UI implements Google's Material Design and adds customization options on top ✅[^D14-mui-overview] | Many utilities are driven by theme variables from a predefined design system (one-off values outside the theme use square-bracket arbitrary-value syntax) ✅[^D14-tw-utility] |
…
| Family | What its project says it is for |
|---|---|
…
| Utility CSS | Tailwind: its five listed benefits (getting things done faster, changes feeling safer, CSS that stops growing, easier maintenance of old projects, more portable code) are, in its words, even more valuable for teams working on long-running projects at scale ✅[^D14-tw-utility] |

## [D14] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Unstyled primitives | Complete control over the look and feel, with many of the difficult accessibility implementation details handled ✅[^D14-radix-intro] | No styles ship with the components ✅[^D14-baseui-about][^D14-radix-intro], and the visible focus indicator is the developer's responsibility ✅[^D14-baseui-a11y] |
| Open code (shadcn/ui) | You see how each component is built and can modify any part of it ✅[^D14-shadcn-intro] | Users report in a discussion that updates are manual work on files you may have changed; comments also note overwrite-all flags and an experimental diff command (see Edge cases) ✅[^D14-shadcn-790] |
…
| Utility CSS | No class names to invent; Tailwind says adding or removing a utility class only affects that element (while also showing group-hover and arbitrary-variant selectors that target other elements) ✅[^D14-tw-utility] | By Tailwind's own account the approach contradicts a lot of traditional best practices; for repeated class lists it lists strategies including loops, multi-cursor editing, components, template partials and custom CSS ✅[^D14-tw-utility] |

## References

### D1: `react/best-practices.md`
- [Rules of React](https://react.dev/reference/rules) — React team (react.dev), living. Rank 1. Backs: RB-1, RB-4, RB-5. [^D1-rules]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: RB-4 (`use` in a condition), RB-16 (uncached promise), RB-42 (the `null` call to deprecate), RB-43 (`ref` as a prop, `forwardRef`), RB-46 (mismatch causes). [^D1-blog-19]
- [&lt;StrictMode&gt;](https://react.dev/reference/react/StrictMode) — React team (react.dev), living. Rank 1. Backs: RB-5. [^D1-strictmode]
- [&lt;Suspense&gt;](https://react.dev/reference/react/Suspense) — React team (react.dev), living. Rank 1. Backs: RB-13, RB-14, RB-16. [^D1-suspense]
- [Upgrade guide](https://tailwindcss.com/docs/upgrade-guide) — Tailwind Labs, living. Rank 1. Backs: RB-40. [^D1-tw-upgrade]
- [Upgrade to v9](https://mui.com/material-ui/migration/upgrade-to-v9/) — MUI, living. Rank 1. Backs: RB-40. [^D1-mui-v9]
- [useRef](https://react.dev/reference/react/useRef) — React team (react.dev), living. Rank 1. Backs: RB-41, RB-43 (`ref` passed on). [^D1-useref]
- [useImperativeHandle](https://react.dev/reference/react/useImperativeHandle) — React team (react.dev), living. Rank 1. Backs: RB-43. [^D1-imph]

### D2: `react/core/upgrade-react-18-to-19.md`
- [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) — React team (react.dev blog), 2024. Rank 1. Backs: Catalog (order of work, removals, deprecations, behaviour changes, TypeScript changes), Lookup notes. [^D2-upgrade]

### D3: `react/data-fetching/client-cache-model.md`
- [Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) — TanStack Query docs (v5 latest), living. Rank 1. Backs: stale, fresh, inactive, refetch triggers, `refetchInterval`, `staleTime` values, `gcTime`, retries, structural sharing (Summary, How it works 3–8, Edge cases, Trade-offs). [^D3-tq-defaults]
- [Optimistic Updates](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates) — TanStack Query docs (v5 latest), living. Rank 1. Backs: invalidation in `onSettled`, the two optimistic approaches, the cache recipe (Summary, How it works 9–10, Trade-offs). [^D3-tq-optimistic]

### D4: `react/data-fetching/client-cache-with-nextjs-app-router.md`
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: Server Components as loaders, client per request, hydration, streaming, data ownership, Server Actions, the experimental package (Summary, How it works, Worked example, Edge cases, Trade-offs). [^D4-tq-ssr]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs (v16.5.2, last updated 2026-10-14), living. Rank 1. Backs: `refresh`, `revalidatePath`, `revalidateTag`, single roundtrip, one Server Function at a time (Summary, How it works 8, Worked example, Edge cases). [^D4-next-mutating]

### D5: `react/data-fetching/libraries-compared.md`
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: App Router entry points, the four TanStack Query rules (Catalog). [^D5-tq-ssr]
- [API](https://swr.vercel.app/docs/api) — SWR docs, living. Rank 1. Backs: `useSWR` signature, key, fetcher, option defaults (Summary, Catalog). [^D5-swr-api]
- [Caching in Apollo Client](https://www.apollographql.com/docs/react/caching/overview) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: normalized cache, cache IDs, normalization steps, merging (Summary, Catalog, Lookup notes). [^D5-apollo-cache]
- [Mutations in Apollo Client](https://www.apollographql.com/docs/react/data/mutations) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: update functions and `cache.modify`, `refetchQueries`, `awaitRefetchQueries`, mutation fetch policy, `optimisticResponse`, returning modified objects (Catalog, Lookup notes). [^D5-apollo-mutations]

### D6: `react/core/effects.md`
- [`research/react/core-2026-12-16/probes/probe-01.js`](../../../research/react/core-2026-12-16/probes/probe-01.js) — the probe of the research run of 2026-12-16: one run on Node.js 24.22.1 (image `node:24.22.1-alpine`), printed `sameFn=false sameObj=false nanEqual=true`. [^probe-01]
- [useEffect](https://react.dev/reference/react/useEffect) — React team (react.dev), living. Rank 1. Backs: How it works 1 to 8, Worked example, Edge cases, Trade-offs. [^D6-useeffect]

### D7: `react/core/custom-hooks.md`
- [Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks) — React team (react.dev), living. Rank 1. Backs: How it works 1 to 5, Worked example, Edge cases, Trade-offs. [^D7-hooks]

### D8: `react/core/server-rendering-apis-reference.md`
- [Static React DOM APIs](https://react.dev/reference/react-dom/static) — React team (react.dev), living. Rank 1. Backs: Catalog (where each static API runs). [^D8-static]
- [prerender](https://react.dev/reference/react-dom/static/prerender) — React team (react.dev), living. Rank 1. Backs: Catalog (returns, `signal`), Lookup notes. [^D8-prerender]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team, 2024. Rank 1. Backs: Catalog (prerender APIs added in 19.0), Lookup notes. [^D8-r19]
- [React 19.2](https://react.dev/blog/2025/10/01/react-19-2) — React team, 2025. Rank 1. Backs: Catalog (resume APIs, postponed state, Web Streams on Node.js), Lookup notes. [^D8-r192]

### D9: `react/state-management/stores-compared.md`
- [useSyncExternalStore – React](https://react.dev/reference/react/useSyncExternalStore) — React team, living (page shows react@19.3). Rank 1. Backs: Scope, React version. [^D9-rd-uses]
- [useShallow - Zustand Docs](https://zustand.docs.pmnd.rs/reference/hooks/use-shallow) — Zustand maintainers (pmndrs), living. Rank 1. Backs: Scope, Catalog, Lookup notes. [^D9-z-shallow]
- [Comparison - Zustand Docs](https://zustand.docs.pmnd.rs/learn/getting-started/comparison) — Zustand maintainers (pmndrs), living. Rank 1. Backs: Summary, Catalog first table, Lookup notes. [^D9-z-compare]
- [Documentation — Jotai](https://jotai.org/docs) — Jotai maintainers (pmndrs), living. Rank 1. Backs: Scope, Jotai v3; Catalog, core exports. [^D9-jotai-docs]
- [atom — Jotai](https://jotai.org/docs/core/atom) — Jotai maintainers (pmndrs), living. Rank 1. Backs: Catalog, Jotai rows. [^D9-jotai-atom]
- [Provider — Jotai](https://jotai.org/docs/core/provider) — Jotai maintainers (pmndrs), living. Rank 1. Backs: Catalog, provider-less mode. [^D9-jotai-provider]
- [About MobX](https://mobx.js.org/README.html) — MobX maintainers, living. Rank 1. Backs: Scope, Catalog, MobX rows. [^D9-mobx-readme]
- [React integration · MobX](https://mobx.js.org/react-integration.html) — MobX maintainers, living. Rank 1. Backs: Summary, Scope, Catalog, Lookup notes. [^D9-mobx-react]
- [@xstate/react | Stately](https://stately.ai/docs/xstate-react) — Stately, living (XState v5 stable). Rank 1. Backs: Scope, Catalog, XState rows. [^D9-xstate-react]
- [Actors | Stately](https://stately.ai/docs/actors) — Stately, living (XState v5 stable). Rank 1. Backs: Summary, Scope, Catalog, XState rows. [^D9-xstate-actors]

### D10: `react/ui-libraries/primitives-in-server-components.md`
- ['use client' directive](https://react.dev/reference/rsc/use-client) — React team, living. Rank 1. Backs: Summary, Problem, How it works 1–3 and 5, Worked example, Edge cases, Trade-offs. [^D10-react-use-client]
- [SSRProvider (React Aria)](https://react-spectrum.adobe.com/react-aria/SSRProvider.html) — Adobe, living. Rank 1. Backs: How it works 6–7, Edge cases. [^D10-ra-ssrprovider]
- [Styling (React Aria)](https://react-spectrum.adobe.com/react-aria/styling.html) — Adobe, living. Rank 1. Backs: How it works 4, Worked example 3. [^D10-ra-styling]
- [Menu (Headless UI)](https://headlessui.com/react/menu) — Tailwind Labs, living. Rank 1. Backs: How it works 4 and 7. [^D10-hui-menu]
- [@radix-ui/react-dialog@1.3.4 dist/index.mjs](https://unpkg.com/@radix-ui/react-dialog@1.3.4/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2, 3 and 6, Edge cases. [^D10-radix-dialog]
- [@base-ui/react@1.9.0 dialog/root/DialogRoot.mjs](https://unpkg.com/@base-ui/react@1.9.0/dialog/root/DialogRoot.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3, Worked example 1. [^D10-baseui-dialogroot]
- [react-aria-components@1.23.0 dist/exports/index.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/exports/index.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: Summary, Problem, How it works 3 and 7, Worked example 3, Trade-offs. [^D10-rac-index]
- [react-aria-components@1.23.0 dist/exports/Button.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/exports/Button.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D10-rac-button-entry]
- [@headlessui/react@2.2.10 dist/components/dialog/dialog.js](https://unpkg.com/@headlessui/react@2.2.10/dist/components/dialog/dialog.js) — Tailwind Labs, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2, 3 and 6, Edge cases. [^D10-hui-dialog]

### D11: `react/ui-libraries/set-up-mantine-in-the-app-router.md`
- `research/nextjs/lab-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run C; raw output in `out/C-mantine-render.txt`, `out/C-flat-form-text-child-error.txt` and `out/C-dot-form-error.txt`): `@mantine/core` and `@mantine/hooks` 9.9.1, next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11. It showed the setup of steps 2 to 5 rendering Mantine components, the flat form rendering with an element child and returning 500 with a bare-text child, and the dotted form failing `next build` and returning 500 under `next dev`, with the exact error texts. [^D11-lab]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: every step, the templates, the Server Components statements, compound components, both routers, tree shaking. [^D11-mantine-next]

### D12: `react/ui-libraries/styling-and-server-components.md`
- [Using styled-components](https://mui.com/material-ui/integrations/styled-components/) — MUI, living. Rank 1. Backs: Emotion as Material UI's default, `styled()` injecting CSS. [^D12-mui-sc]
- [A preview of Pigment CSS: the next generation of CSS-in-JS](https://mui.com/blog/introducing-pigment-css/) — MUI, 2024. Rank 1. Backs: context and Server Components, zero-runtime processing, the measured figures, alpha status, the rejected atomic-class tools. [^D12-mui-pigment]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: styles imports, context requirement, `'use client'` entry points, compound components, `Link` passed directly. [^D12-mantine-next]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: CSS generated from the classes found by scanning files, the compiled `hover:` rule. [^D12-tw-utility]
- [How to use CSS-in-JS libraries](https://nextjs.org/docs/app/guides/css-in-js) — Vercel / Next.js, living. Rank 1. Backs: the style registry, `useServerInsertedHTML`, streaming behaviour, the supported-libraries lists. [^D12-next-cssinjs]

### D13: `react/ui-libraries/ui-libraries-compared.md`
- [July 2026 - Base UI as the Default](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default) — shadcn/ui, 2026. Rank 1. Backs: the `shadcn` CLI commands, `-b radix`, Base UI as default, the migration skill, Base UI 1.6.0 in July 2026. [^D13-shadcn-baseui]
- [Introduction (Radix Primitives)](https://www.radix-ui.com/primitives/docs/overview/introduction) — Radix, living. Rank 1. Backs: package names, "where possible", the single-package and update-together recommendations. [^D13-radix-intro]
- [About Base UI](https://base-ui.com/react/overview/about) — Base UI, living. Rank 1. Backs: npm 1.9.0, React 17 and newer, browser support. [^D13-baseui-about]
- [Styling](https://base-ui.com/react/handbook/styling) — Base UI, living. Rank 1. Backs: the `@base-ui/react` import path, style hooks. [^D13-baseui-styling]
- [Upgrade to v9](https://mui.com/material-ui/migration/upgrade-to-v9/) — MUI, living. Rank 1. Backs: v7 to v9, companion packages, bundle targets, removed APIs and codemods, accessibility updates. [^D13-mui-v9]
- [Styles overview](https://mantine.dev/styles/styles-overview/) — Mantine, living. Rank 1. Backs: component props, CSS modules, style props. [^D13-mantine-styles]
- [Upgrade guide](https://tailwindcss.com/docs/upgrade-guide) — Tailwind Labs, living. Rank 1. Backs: browser targets, the upgrade tool and its requirements, `@import`, JavaScript config files. [^D13-tw-upgrade]
- [Tailwind CSS v4.0](https://tailwindcss.com/blog/tailwindcss-v4) — Tailwind Labs, 2025. Rank 1. Backs: configuration in the CSS file. [^D13-tw-v4]

### D14: `react/ui-libraries/ui-library-families.md`
- [Introduction](https://ui.shadcn.com/docs) — shadcn/ui, living. Rank 1. Backs: the problem with traditional libraries, open code, schema and CLI, "not a component library". [^D14-shadcn-intro]
- [Introduction (Radix Primitives)](https://www.radix-ui.com/primitives/docs/overview/introduction) — Radix, living. Rank 1. Backs: low-level library, unstyled, accessibility handled "where possible", base layer or incremental adoption, the `radix-ui` package. [^D14-radix-intro]
- [About Base UI](https://base-ui.com/react/overview/about) — Base UI, living. Rank 1. Backs: unstyled and headless, control of the CSS layer, the accessibility warning. [^D14-baseui-about]
- [Accessibility](https://base-ui.com/react/overview/accessibility) — Base UI, living. Rank 1. Backs: what Base UI handles and what the developer must add (focus indication, contrast, accessible names). [^D14-baseui-a11y]
- [Material UI - Overview](https://mui.com/material-ui/getting-started/) — MUI, living. Rank 1. Backs: Material Design implementation, production use out of the box, customization options. [^D14-mui-overview]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: utility classes, variants, reuse through components, the stated benefits and the "contradicts traditional best practices" remark. [^D14-tw-utility]
- [Need easy way to update components · Discussion #790](https://github.com/shadcn-ui/ui/discussions/790) — shadcn/ui community, 2023–2026. Rank 6. Backs: users' reports about updating copied-in components. [^D14-shadcn-790]
