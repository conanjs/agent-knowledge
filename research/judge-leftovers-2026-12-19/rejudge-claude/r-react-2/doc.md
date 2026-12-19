# Judge input: Re-judge of commit fdeb9fbd (phase-3 patches), React and Node.js part 2: every claim the commit added or changed in five docs, current text (HEAD fdeb9fbd)

This file holds excerpts of 5 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] React 19 APIs, minor releases and the Rules of React
Doc D1: `knowledge/react/core/react-19-apis-and-rules.md` · type: reference · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "react.dev reference labelled react@19.3 (read 2026-12-16)"]

## [D1] Lookup notes
…
- **`use` can be called conditionally in render, unlike Hooks.** It can only be called in render, similar to Hooks, and unlike Hooks it may be called conditionally ✅[^D1-blog-19], and it is listed under APIs, not Hooks ✅[^D1-ref-index]. 19.3.0 nevertheless warns in development about a component that appears to have been unblocked by a conditional `use()` call; the release notes do not describe the pattern further.

## [D2] TanStack Query, SWR, RTK Query and Apollo Client compared
Doc D2: `knowledge/react/data-fetching/libraries-compared.md` · type: reference · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"]

## [D2] Lookup notes
…
- **RTK Query: a list and its items.** A mutation that invalidates `{ type: 'Post', id: 1 }` does not invalidate a query that provides only `'Post'`; a mutation invalidating `'Post'` without an ID still invalidates that query, refetching it if there is an active subscription or removing its data from the cache otherwise ✅[^D2-rtk-refetching]. If mutations invalidate single items by ID, a list query that should refetch when any item changes has to provide a tag for each item, or a tag with an ID such as `'LIST'` that mutations also invalidate ✅[^D2-rtk-refetching]. `'LIST'` is an arbitrary string, and a custom ID must not be able to collide with an ID a query result returns ✅[^D2-rtk-refetching].

## [D3] React best practices
Doc D3: `knowledge/react/best-practices.md` · type: reference · status: verified · applies-to: ["react and react-dom 19.0 to 19.3 (react.dev reference labelled react@19.3, read 2026-12-16)", "babel-plugin-react-compiler with eslint-plugin-react-hooks, preset recommended-latest", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "Zustand 5", "MobX 7 with mobx-react-lite", "XState 5 with @xstate/react", "@tanstack/react-query v5", "RTK Query in @reduxjs/toolkit (the pages state no version)", "@apollo/client 4 with @apollo/client-integration-nextjs 0.14.5", "Next.js 16 App Router (docs 16.5.2)", "@base-ui/react 1.9.0", "radix-ui 1.8.4, react-aria-components 1.23.0, @headlessui/react 2.2.10", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "lab observations: react and react-dom 19.3.1, next 16.5.2"]

## [D3] Lookup notes
…
  - TkDodo's blog compares the query key to an Effect's dependency array: when a parameter passed to the query function changes, the author says a refetch is almost always wanted and recalls no query-function variable they left out of the key ✅[^D3-tkdodo-practical]. `data-fetching/client-cache-model.md` §Edge cases.

## [D4] React UI library families
Doc D4: `knowledge/react/ui-libraries/ui-library-families.md` · type: concept · status: verified · applies-to: ["@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "radix-ui (version not confirmed)", "React Aria Components (version not confirmed)", "shadcn/ui CLI (version not confirmed)", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"]

## [D4] Trade-offs
| Option | Gains | Costs |
|---|---|---|
…
| Utility CSS | No class names to invent; Tailwind says adding or removing a utility class only affects that element ✅[^D4-tw-utility] | By Tailwind's own account the approach contradicts a lot of traditional best practices; complex states and selectors move into the markup as class names (`group-hover` for a hovered parent, arbitrary variants such as `[&>[data-active]+span]:text-blue-600`); repeated class lists need a reuse strategy (loops, multi-cursor editing, components, template partials or custom CSS) ✅[^D4-tw-utility] |

## [D5] Approving dependency build scripts in pnpm with `allowBuilds`
Doc D5: `knowledge/nodejs/pnpm-dependency-build-approval.md` · type: how-to · status: verified · applies-to: ["pnpm 12 (the living build settings page, read 2026-12-19 at docs repo commit e19bdde); `allowBuilds` replaced the older build settings in v11", "pnpm 12.21.0 in an app, 2026-12-16, and in one harness probe on Node.js 24.22.1, 2026-12-19 (the `ERR_PNPM_IGNORED_BUILDS` case)"]

## [D5] Steps
…
2. Open `pnpm-workspace.yaml` if it exists; otherwise create it at the project root and add an `allowBuilds` map with the package keys from the error. The saved Build Settings page says that during install pnpm adds dependencies with ignored builds that are not yet listed in `allowBuilds` to `pnpm-workspace.yaml` with placeholder values for you to set to `true` or `false` (see the `crate:` exception in Summary) ✅[^D5-pnpm-build]. It does not specify whether install creates a missing file, so do not rely on a file or placeholder being present. Exception: if the file already has a `permissions` setting, pnpm writes build decisions there (`<package>: { build: true }`), and a package's `permissions` entry outranks its `allowBuilds` entry ✅[^D5-pnpm-build].

## [D5] Verify
- Run `pnpm install`, then `echo $LASTEXITCODE` in PowerShell (`echo $?` in a POSIX shell). Expected: `0`, and no `ERR_PNPM_IGNORED_BUILDS` line. Under `strictDepBuilds: true` (default), `pnpm install` exits non-zero if any dependencies have unreviewed build scripts ✅[^D5-pnpm-build], so setting every such package to `true` or `false` in `allowBuilds` (replacing any placeholder present, and using the exact key the error shows for a git-hosted or named-registry package) clears that failure and yields `0` unless another error occurs (for example, the `crate:` exception in Summary).

## References

### D1: `react/core/react-19-apis-and-rules.md`
- [React Reference Overview](https://react.dev/reference/react) — React team (react.dev), react@19.3, living. Rank 1. Backs: Scope, Catalog (the `react` package, `react-dom` and the other sections), Lookup notes. [^D1-ref-index]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: Catalog (`use`), Lookup notes (Server Actions). [^D1-blog-19]

### D2: `react/data-fetching/libraries-compared.md`
- [Automated Re-fetching](https://redux-toolkit.js.org/rtk-query/usage/automated-refetching) — Redux Toolkit docs, living. Rank 1. Backs: subscriptions, tag invalidation and matching rules, `'LIST'` IDs, the 100-posts example (Summary, Catalog, Lookup notes). [^D2-rtk-refetching]

### D3: `react/best-practices.md`
- [Practical React Query](https://tkdodo.eu/blog/practical-react-query) — TkDodo's blog, 2020, updated 2023-10-21. Rank 6. Backs: Lookup notes (query keys, copies of query data). [^D3-tkdodo-practical]

### D4: `react/ui-libraries/ui-library-families.md`
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: utility classes, variants, reuse through components, the stated benefits and the "contradicts traditional best practices" remark. [^D4-tw-utility]

### D5: `nodejs/pnpm-dependency-build-approval.md`
- [Build Settings](https://pnpm.io/settings/build) — pnpm, living (read 2026-12-19; source `docs/settings/build.md` at commit e19bdde of the pnpm.io repository). Rank 1. Backs: `strictDepBuilds`, `allowBuilds` and its key forms, placeholders written during install, `pnpm approve-builds` and `--allow-build`, the settings removed in v11, `dangerouslyAllowAllBuilds`. [^D5-pnpm-build]
