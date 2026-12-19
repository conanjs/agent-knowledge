# Judge input: Review-round fixes, React and Node.js (brief items 2-7), current text (HEAD 4a898a34)

This file holds excerpts of 6 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] React UI library families
Doc D1: `knowledge/react/ui-libraries/ui-library-families.md` · type: concept · status: verified · applies-to: ["@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "radix-ui (version not confirmed)", "React Aria Components (version not confirmed)", "shadcn/ui CLI (version not confirmed)", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"]

## [D1] How it works
…
| Layer | Unstyled primitives | Open code (shadcn/ui) | Component library | Utility CSS (Tailwind CSS) |
|---|---|---|---|---|
| Behaviour and accessibility wiring | The library: Radix handles many of the difficult accessibility details, including aria and role attributes, focus management and keyboard navigation ✅[^D1-radix-intro] | New projects use Base UI by default; Radix is still fully supported ✅[^D1-shadcn-baseui] | The library: Material UI v9's upgrade guide describes updates to keyboard navigation, focus management and DOM structure in its core components ✅[^D1-mui-v9] | Not its layer: Tailwind styles things by combining utility classes in the markup ✅[^D1-tw-utility] |

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| "Copied-in components need no maintenance" | Users report in a shadcn/ui discussion that upgrading means listing their components by hand and re-adding each one, and that the installed component versions are stored nowhere, so a diff compares against the latest files ✅[^D1-shadcn-790]. One user reports that after changing a component the only option re-adding gave was to override it, and another that the CLI diff highlights a team's own brand tweaks along with upstream changes ✅[^D1-shadcn-790] | Owning the code means owning its updates. Comments in the discussion mention overwrite flags (one giving `npx shadcn-ui@latest add -a -y -o` to add and overwrite all components, a later one reporting `-o` was ignored with a message to use `--overwrite`), an experimental `diff` CLI command (reported as not working for that commenter), and one user's workaround: tag every local tweak with a comment that keeps the original code, so an update works like an upstream merge ✅[^D1-shadcn-790] |

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
…
| Open code (shadcn/ui) | You see how each component is built and can modify any part of it ✅[^D1-shadcn-intro] | Users report in a discussion that updates are manual work on files you may have changed (see Edge cases) ✅[^D1-shadcn-790] |
…
| Utility CSS | No class names to invent; Tailwind says adding or removing a utility class only affects that element ✅[^D1-tw-utility] | By Tailwind's own account the approach contradicts a lot of traditional best practices; the same page also shows `group-hover` (styling an element when a specific parent is hovered) and arbitrary variants (writing any selector directly in a class name, such as `[&>[data-active]+span]:text-blue-600`); for repeated class lists it lists strategies including loops, multi-cursor editing, components, template partials and custom CSS ✅[^D1-tw-utility] |

## [D2] React Effects: setup, cleanup, dependencies and when not to use one
Doc D2: `knowledge/react/core/effects.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "Node.js 24.22.1 (probe)"]

## [D2] How it works
…
5. **Why objects and functions count as changed.** An Effect that depends on an object or a function created during rendering might run too often: react.dev's example re-connects after every commit because its `options` object is different for every render. The fix it gives is to create the object, or declare the function, inside the Effect, so that the Effect depends only on values it reads inside (in its example, the `roomId` string); creating a function from scratch on every re-render is not a problem by itself ✅[^D2-useeffect]. One run of plain JavaScript shows the cause: on Node.js 24.22.1, a function that builds an arrow function and an object literal was called twice, and `Object.is` reported `false` for the two functions and `false` for the two objects ✅[^probe-01]. That run is an observation about JavaScript on one runtime, not a React rule; the probe is in `react/core/react-core-deep-dive.md` §4.6.

## [D2] Takeaways
…
- Create objects and functions inside the Effect rather than listing them as dependencies, so that the Effect depends only on the values it reads inside (in react.dev's example, the `roomId` string).

## [D3] React best practices
Doc D3: `knowledge/react/best-practices.md` · type: reference · status: verified · applies-to: ["react and react-dom 19.0 to 19.3 (react.dev reference labelled react@19.3, read 2026-12-16)", "babel-plugin-react-compiler with eslint-plugin-react-hooks, preset recommended-latest", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "Zustand 5", "MobX 7 with mobx-react-lite", "XState 5 with @xstate/react", "@tanstack/react-query v5", "RTK Query in @reduxjs/toolkit (the pages state no version)", "@apollo/client 4 with @apollo/client-integration-nextjs 0.14.5", "Next.js 16 App Router (docs 16.5.2)", "@base-ui/react 1.9.0", "radix-ui 1.8.4, react-aria-components 1.23.0, @headlessui/react 2.2.10", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "lab observations: react and react-dom 19.3.1, next 16.5.2"]

## [D3] Catalog
…
| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
…
| RB-12 | An Effect depends on an object or a function created during rendering | Create the object, or declare the function, inside the Effect, so that the Effect depends only on the values it reads inside (in react.dev's example, the `roomId` string) | always | Such an object is different on every render, so the Effect re-runs after every commit; `useMemo` and `useCallback` are the last resort ✅[^D3-useeffect]; `core/effects.md` §How it works 5, §Edge cases |

## [D4] Setting up Mantine in the Next.js App Router
Doc D4: `knowledge/react/ui-libraries/set-up-mantine-in-the-app-router.md` · type: how-to · status: verified · applies-to: ["Mantine 9.9.1", "Next.js 16 App Router (docs 16.5.2)", "React Server Components", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, @mantine/core and @mantine/hooks 9.9.1, Node.js 24.22.1 on Windows 11"]

## [D4] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A page throws when it uses `Popover.Target` or another `Component.XXX` part. In the lab run the text was `Error: Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: undefined.`; `next build` failed with exit code 1 and `next dev` returned 500; the message does not mention Server Components ✅[^D4-lab] | Compound components cannot be used in Server Components ✅[^D4-mantine-next] | Use the `ComponentXXX` form (`PopoverTarget`), or add `'use client'` to the top of the file ✅[^D4-mantine-next] |
…
| You expected Mantine components to render on the server only | All Mantine components require context to support default props and the Styles API, so they render on both the server and the client ✅[^D4-mantine-next] | None needed: this is how the library works; you do not need to add `'use client'` to your own pages, layouts or components for Mantine's sake (dotted compound components such as `Popover.Target` are the exception; see the first row above) ✅[^D4-mantine-next] |

## [D5] React UI libraries compared
Doc D5: `knowledge/react/ui-libraries/ui-libraries-compared.md` · type: reference · status: verified · applies-to: ["@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "radix-ui (version not confirmed)", "React Aria Components (version not confirmed)", "shadcn/ui CLI (version not confirmed)", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"]

## [D5] Catalog
…
| Library | Accessibility: what the project says it handles | Upgrade model the project states |
|---|---|---|
…
| shadcn/ui | Not shown | You own the code. A move from Radix to Base UI is optional, and shadcn/ui built an agent skill for it (`pnpm dlx skills add shadcn/ui`) ✅[^D5-shadcn-baseui] |
| Material UI | v9 updates keyboard navigation, focus management and DOM structure of core components ✅[^D5-mui-v9] | An upgrade guide (v7 to v9) with codemods for some removed APIs (others require manual replacements) ✅[^D5-mui-v9] |
…
| Project | Rule | Condition or detail |
|---|---|---|
…
| Material UI | APIs deprecated earlier are removed in v9 ✅[^D5-mui-v9] | Codemods exist for some removals, for example `npx @mui/codemod@latest deprecations/accordion-props <path>`; other removals have manual replacements with no codemod, such as the removed `paragraph` Typography CSS class (replaced with `.MuiTypography-root:where(p)`) ✅[^D5-mui-v9] |

## [D6] Approving dependency build scripts in pnpm with `allowBuilds`
Doc D6: `knowledge/nodejs/pnpm-dependency-build-approval.md` · type: how-to · status: verified · applies-to: ["pnpm 12 (the living build settings page, read 2026-12-19 at docs repo commit e19bdde); `allowBuilds` replaced the older build settings in v11", "pnpm 12.21.0 in an app, 2026-12-16 (the `ERR_PNPM_IGNORED_BUILDS` case)"]

## [D6] Summary
**TL;DR:** pnpm 12 runs a dependency's build script (`preinstall`, `install`, `postinstall`) only when the package is approved: normally by `true` in `allowBuilds` in `pnpm-workspace.yaml`; also by `build: true` in a `permissions` entry (since v12.11.0) or by `dangerouslyAllowAllBuilds` ✅[^D6-pnpm-build]. For npm dependencies not covered by a `build` entry in `permissions` or by `dangerouslyAllowAllBuilds`, a package not listed in `allowBuilds` is treated as unreviewed, and because `strictDepBuilds` defaults to `true`, `pnpm install` prints an error and exits non-zero (since v12.29.0, unapproved `crate:` dev dependencies fail with `ERR_PNPM_CRATE_BUILD_NOT_APPROVED` whatever `strictDepBuilds` says, and their keys are not added to `allowBuilds` for you) ✅[^D6-pnpm-build]; in the app run, `ERR_PNPM_IGNORED_BUILDS` occurred even though every package was linked ✅[^D6-app]. The fix is a decision per package: `true` to run its build, `false` to skip it.

## [D6] Steps
…
2. Open `pnpm-workspace.yaml`. During install, pnpm automatically adds dependencies with ignored builds that are not yet listed in `allowBuilds`, with a placeholder value for you to set to `true` or `false` (see the `crate:` exception in Summary) ✅[^D6-pnpm-build]. Exception: if the file already has a `permissions` setting, pnpm writes build decisions there (`<package>: { build: true }`), and a package's `permissions` entry outranks its `allowBuilds` entry ✅[^D6-pnpm-build].

## [D6] Verify
- Run `pnpm install`, then `echo $LASTEXITCODE` in PowerShell (`echo $?` in a POSIX shell). Expected: `0`, and no `ERR_PNPM_IGNORED_BUILDS` line. Under `strictDepBuilds: true` (default), `pnpm install` exits non-zero if any dependencies have unreviewed build scripts ✅[^D6-pnpm-build], so listing every such package in `allowBuilds` clears that failure and yields `0` unless another error occurs (for example, the `crate:` exception in Summary).

## References

### D1: `react/ui-libraries/ui-library-families.md`
- [Introduction](https://ui.shadcn.com/docs) — shadcn/ui, living. Rank 1. Backs: the problem with traditional libraries, open code, schema and CLI, "not a component library". [^D1-shadcn-intro]
- [July 2026 - Base UI as the Default](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default) — shadcn/ui, 2026. Rank 1. Backs: Base UI as default with Radix supported, `registry:base`, the migration skill, the maintainer's view on switching. [^D1-shadcn-baseui]
- [Introduction (Radix Primitives)](https://www.radix-ui.com/primitives/docs/overview/introduction) — Radix, living. Rank 1. Backs: low-level library, unstyled, accessibility handled "where possible", base layer or incremental adoption, the `radix-ui` package. [^D1-radix-intro]
- [Upgrade to v9](https://mui.com/material-ui/migration/upgrade-to-v9/) — MUI, living. Rank 1. Backs: accessibility updates in v9, removal of deprecated APIs, breaking changes. [^D1-mui-v9]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: utility classes, variants, reuse through components, the stated benefits and the "contradicts traditional best practices" remark. [^D1-tw-utility]
- [Need easy way to update components · Discussion #790](https://github.com/shadcn-ui/ui/discussions/790) — shadcn/ui community, 2023–2026. Rank 6. Backs: users' reports about updating copied-in components. [^D1-shadcn-790]

### D2: `react/core/effects.md`
- [`research/react/core-2026-12-16/probes/probe-01.js`](../../../research/react/core-2026-12-16/probes/probe-01.js) — the probe of the research run of 2026-12-16: one run on Node.js 24.22.1 (image `node:24.22.1-alpine`), printed `sameFn=false sameObj=false nanEqual=true`. [^probe-01]
- [useEffect](https://react.dev/reference/react/useEffect) — React team (react.dev), living. Rank 1. Backs: How it works 1 to 8, Worked example, Edge cases, Trade-offs. [^D2-useeffect]

### D3: `react/best-practices.md`
- [useEffect](https://react.dev/reference/react/useEffect) — React team (react.dev), living. Rank 1. Backs: RB-9 to RB-12. [^D3-useeffect]

### D4: `react/ui-libraries/set-up-mantine-in-the-app-router.md`
- `research/nextjs/lab-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run C; raw output in `out/C-mantine-render.txt`, `out/C-flat-form-text-child-error.txt` and `out/C-dot-form-error.txt`): `@mantine/core` and `@mantine/hooks` 9.9.1, next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11. It showed the setup of steps 2 to 5 rendering Mantine components, the flat form rendering with an element child and returning 500 with a bare-text child, and the dotted form failing `next build` and returning 500 under `next dev`, with the exact error texts. [^D4-lab]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: every step, the templates, the Server Components statements, compound components, both routers, tree shaking. [^D4-mantine-next]

### D5: `react/ui-libraries/ui-libraries-compared.md`
- [July 2026 - Base UI as the Default](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default) — shadcn/ui, 2026. Rank 1. Backs: the `shadcn` CLI commands, `-b radix`, Base UI as default, the migration skill, Base UI 1.6.0 in July 2026. [^D5-shadcn-baseui]
- [Upgrade to v9](https://mui.com/material-ui/migration/upgrade-to-v9/) — MUI, living. Rank 1. Backs: v7 to v9, companion packages, bundle targets, removed APIs and codemods, accessibility updates. [^D5-mui-v9]

### D6: `nodejs/pnpm-dependency-build-approval.md`
- [Build Settings](https://pnpm.io/settings/build) — pnpm, living (read 2026-12-19; source `docs/settings/build.md` at commit e19bdde of the pnpm.io repository). Rank 1. Backs: `strictDepBuilds`, `allowBuilds` and its key forms, placeholders written during install, `pnpm approve-builds` and `--allow-build`, the settings removed in v11, `dangerouslyAllowAllBuilds`. [^D6-pnpm-build]
- [`research/social-network-app-2026-12-16/`](../../research/social-network-app-2026-12-16/README.md) — findings from building an app with pnpm 12.21.0 (entry E3). [^D6-app]
