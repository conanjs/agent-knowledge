---
schema: knowledge-doc/v1
type: reference
topic: react/ui-libraries
status: verified
applies-to: ["@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "radix-ui (version not confirmed)", "React Aria Components (version not confirmed)", "shadcn/ui CLI (version not confirmed)", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, ui-libraries, comparison, radix-ui, base-ui, react-aria, headless-ui, shadcn-ui, material-ui, mantine, chakra-ui, tailwind-css, versions, upgrade]
derived-from: [react/ui-libraries/ui-libraries-deep-dive.md]
ranked-sources: true
---

# React UI libraries compared

## Summary
**TL;DR:** Nine projects side by side, by what their own pages showed on 2026-12-16: the family each belongs to, the package or command it is installed with, the version its page displays (Base UI 1.9.0 ✅[^baseui-about], Material UI v9.6.0 ✅[^mui-nextjs], Mantine v9.9.1 ✅[^mantine-next], Tailwind CSS v4.3 ✅[^tw-utility]), how it is styled, what it says about upgrades and about the Next.js App Router, and the rules each project states for its users. It is a lookup table, not a ranking: no library is scored against another.
**Use this when:** you need a package name, a displayed version, a browser or Node.js requirement of an upgrade, or the exact rule a project gives (for example "update all Radix packages together"), without reading the whole investigation.
**Not this doc:** what the four families are and who owns accessibility → `react/ui-libraries/ui-library-families.md`; why runtime CSS-in-JS needs a style registry and where `'use client'` goes → `react/ui-libraries/styling-and-server-components.md`.

## Scope
Radix Primitives, Base UI, React Aria Components, Headless UI, shadcn/ui, Material UI, Mantine, Chakra UI and Tailwind CSS, for React on the web, as their own documentation, changelogs and announcement posts read on 2026-12-16 describe them. "Version shown" is the version a saved page displays, not a registry lookup; "not shown" means no saved page gives it. A family is one of: unstyled primitives (behaviour and accessibility without styles, also called "headless"), open code (component source copied into your project), component library (finished, themed components) and utility CSS (single-purpose classes). Not covered: Ant Design, React Native kits, charting, data-grid and editor products, bundle-size comparisons, and any ranking.

## Catalog
### Libraries, packages and versions

| Library | Family | Package or command on the project's page | Version shown |
|---|---|---|---|
| Radix Primitives | Unstyled primitives | `radix-ui`, or one package per primitive such as `@radix-ui/react-dialog` ✅[^radix-intro] | Not shown |
| Base UI | Unstyled primitives | `@base-ui/react` (for example, `import { Menu } from '@base-ui/react/menu'`) ✅[^baseui-styling] | npm 1.9.0 ✅[^baseui-about] |
| React Aria Components | Unstyled primitives | `react-aria-components` ✅[^react-aria] | Not shown |
| Headless UI | Unstyled primitives | Not shown | The Tailwind blog lists "Headless UI v2.1" for React, dated June 21, 2024 ✅[^tw-blog] |
| shadcn/ui | Open code | The `shadcn` CLI, for example `pnpm dlx shadcn init` ✅[^shadcn-baseui] | Not shown |
| Material UI | Component library | `@mui/material` ✅[^mui-nextjs] | v9.6.0 ✅[^mui-nextjs] |
| Mantine | Component library | `@mantine/core` and `@mantine/hooks`, plus optional packages such as `@mantine/form` and `@mantine/dates` ✅[^mantine-next] | v9.9.1 ✅[^mantine-next] |
| Chakra UI | Component library | `@chakra-ui/react` with `@emotion/react` ✅[^chakra-v3] | v3 (the announcement post) ✅[^chakra-v3] |
| Tailwind CSS | Utility CSS | Imported in a CSS file with `@import "tailwindcss"` ✅[^tw-upgrade] | v4.3 (docs) ✅[^tw-utility] |

### Styling approach

| Library | How a component gets its look |
|---|---|
| Radix Primitives | Ships without styles; any styling solution ✅[^radix-intro] |
| Base UI | No bundled CSS; `className` and `style` props that also accept a function of the component's state, data attributes for states, CSS variables ✅[^baseui-styling] |
| React Aria Components | Style-free; each component is broken into parts with built-in states, render props and slots ✅[^react-aria] |
| Headless UI | Completely unstyled; designed to pair with Tailwind CSS ✅[^tw-blog] |
| shadcn/ui | Default styles inside the component code you receive, changed by editing that code ✅[^shadcn-intro] |
| Material UI | Emotion by default; `@mui/styled-engine-sc` swaps in styled-components ✅[^mui-sc] |
| Mantine | CSS files imported per package (`@mantine/core/styles.css`) ✅[^mantine-next]; CSS modules recommended for your own styles ✅[^mantine-styles] |
| Chakra UI | Styling APIs from Panda CSS, with Emotion (runtime CSS-in-JS) kept in v3 ✅[^chakra-v3] |
| Tailwind CSS | Utility classes in the markup, compiled into one stylesheet of the classes in use ✅[^tw-utility] |

### Accessibility and upgrades

| Library | Accessibility: what the project says it handles | Upgrade model the project states |
|---|---|---|
| Radix Primitives | WAI-ARIA (Web Accessibility Initiative, Accessible Rich Internet Applications) design patterns "where possible" ✅[^radix-intro] | The single `radix-ui` package is recommended as the way to prevent version conflicts or duplication and to manage updates easily ✅[^radix-intro] |
| Base UI | ARIA and role attributes, pointer interactions, keyboard navigation, focus management; the visible focus indicator is the developer's responsibility ✅[^baseui-a11y] | Not shown |
| React Aria Components | Focus contained within overlays and restored on close; focus rings only when the keyboard is used ✅[^react-aria] | Not shown |
| shadcn/ui | Not stated directly for shadcn/ui on the saved pages; new projects default to Base UI and Radix stays fully supported ✅[^shadcn-baseui] (their own rows are above) | You own the code. A move from Radix to Base UI is optional, and shadcn/ui built an agent skill for it (`pnpm dlx skills add shadcn/ui`) ✅[^shadcn-baseui] |
| Material UI | v9 updates keyboard navigation, focus management and DOM structure of core components ✅[^mui-v9] | An upgrade guide (v7 to v9) with codemods for removed APIs ✅[^mui-v9] |
| Mantine | Not shown | Not shown |
| Chakra UI | Not shown | Not shown |
| Tailwind CSS | Not its layer | An upgrade tool, `npx @tailwindcss/upgrade` ✅[^tw-upgrade] |

### Server Components and Next.js App Router notes

| Library | Note |
|---|---|
| Material UI | `@mui/material` is on Next.js's list of CSS-in-JS libraries supported in Client Components in the `app` directory ✅[^next-cssinjs]. The integration package is `@mui/material-nextjs`, imported from `@mui/material-nextjs/v15-appRouter`, or `v1X-appRouter` for Next.js v1X ✅[^mui-nextjs] |
| Material UI with styled-components | As of late 2021 styled-components is not compatible with server-rendered Material UI projects; MUI strongly recommends Emotion for SSR (server-side rendering) projects ✅[^mui-sc] |
| Mantine | Components cannot be used as Server Components; package entry points carry `'use client'` ✅[^mantine-next]. Tree shaking with the App Router needs the experimental `optimizePackageImports: ['@mantine/core', '@mantine/hooks']` setting in `next.config.mjs` ✅[^mantine-next] |
| Chakra UI | `chakra-ui` is on the same Next.js list of libraries supported in Client Components ✅[^next-cssinjs] |
| Radix Primitives, Base UI, React Aria Components, Headless UI | Not in this catalog: their Server Component behaviour, read from their published files, is in `react/ui-libraries/primitives-in-server-components.md` |
| shadcn/ui, Tailwind CSS | No saved page states their Server Component behaviour |

### Rules each project states

| Project | Rule | Condition or detail |
|---|---|---|
| Radix | Radix recommends installing the `radix-ui` package and importing the primitives you need (alternatively, install each primitive individually) ✅[^radix-intro] | The package is tree-shakeable, so you should only ship the components you use ✅[^radix-intro] |
| Radix | Update all Radix packages together ✅[^radix-intro] | When primitives are installed separately; prevents duplication of shared dependencies and keeps bundle size down ✅[^radix-intro] |
| Base UI | React 17 and newer are supported ✅[^baseui-about] | Browsers: those implementing features that are Baseline Widely Available at the last major release ✅[^baseui-about] |
| shadcn/ui | Add `-b radix` to `shadcn init` ✅[^shadcn-baseui] | For scripts or CI (continuous integration) jobs that run it non-interactively and expect Radix, since new projects default to Base UI ✅[^shadcn-baseui] |
| shadcn/ui | Base UI is recommended for something new; an app that works on Radix does not need to migrate ✅[^shadcn-baseui] | Every update and new component ships for both libraries, unless a component only exists in Base UI ✅[^shadcn-baseui] |
| Material UI | Upgrade companion packages to compatible v9 versions ✅[^mui-v9] | `@mui/icons-material`, `@mui/system`, `@mui/material-nextjs`, `@mui/styled-engine`, `@mui/styled-engine-sc` and `@mui/utils` to 9.0.0; `@mui/lab` to the latest v9 beta ✅[^mui-v9] |
| Material UI | Default bundle targets in v9: Chrome 117, Edge 121, Firefox 121, Safari 17.0 on macOS and iOS ✅[^mui-v9] | Up from Chrome 109, Firefox 115 and Safari 15.4 ✅[^mui-v9] |
| Material UI | APIs deprecated earlier are removed in v9 ✅[^mui-v9] | Codemods exist for some removals, for example `npx @mui/codemod@latest deprecations/accordion-props <path>`; other removals have manual replacements with no codemod, such as the removed `paragraph` Typography CSS class (replaced with `.MuiTypography-root:where(p)`) ✅[^mui-v9] |
| Material UI | Use the same major version of `@mui/styled-engine-sc` as the Material UI packages ✅[^mui-sc] | For example `@mui/styled-engine-sc@9.x` with `@mui/material@9.x` ✅[^mui-sc] |
| Material UI | Avoid setting `typography.fontFamily` to `var(--font-roboto)` in the theme ✅[^mui-nextjs] | Roboto-specific letter-spacing is applied only when `fontFamily` exactly matches the default font stack; for another font, load it as a CSS variable and set `typography.fontFamily` ✅[^mui-nextjs] |
| Mantine | In most cases, changing component props is the most optimal way to customize a component ✅[^mantine-styles] | Props such as `color` and `variant` control several CSS properties at once ✅[^mantine-styles] |
| Mantine | CSS modules are the recommended way to apply most styles to Mantine components ✅[^mantine-styles] | Mantine calls them the most performant and flexible way ✅[^mantine-styles] |
| Mantine | In most cases limit style props to 3-4 per component ✅[^mantine-styles] | Style props are set in the `style` attribute and cannot be overridden with CSS without `!important`; they were never intended as the primary way of styling ✅[^mantine-styles] |
| Tailwind CSS | Stay on v3.4 if you need older browsers ✅[^tw-upgrade] | v4.0 targets Safari 16.4, Chrome 111 and Firefox 128, depends on `@property` and `color-mix()` and will not work in older browsers ✅[^tw-upgrade] |
| Tailwind CSS | Run the upgrade tool in a new branch, then review the diff and test in the browser ✅[^tw-upgrade] | The tool requires Node.js 20 or higher; for most projects it automates updating dependencies, migrating the configuration file to CSS and changing template files ✅[^tw-upgrade] |
| Tailwind CSS | Import Tailwind with a regular CSS `@import`, not the v3 `@tailwind` directives ✅[^tw-upgrade] | Customizations can be written in the CSS file that imports Tailwind instead of `tailwind.config.js` ✅[^tw-v4]; a JavaScript config file is still supported for backward compatibility (loaded explicitly with `@config`, not detected automatically), except that `corePlugins`, `safelist` and `separator` are not supported in v4.0 ✅[^tw-upgrade] |
| Tailwind CSS | In general, never add two conflicting classes to the same element ✅[^tw-utility] | Of two classes that target the same CSS property, the one later in the stylesheet wins, whatever the order in the `class` attribute ✅[^tw-utility] |
| Tailwind CSS | In component-based libraries, avoiding conflicting classes often means exposing specific props for styling customizations instead of letting consumers add extra classes ✅[^tw-utility] | Extra classes added by consumers from outside a component will often conflict ✅[^tw-utility] |
| Tailwind CSS | Use inline styles for values from a dynamic source such as a database or API ✅[^tw-utility] | Inline styles cannot target hover or focus states or use media queries, which variants can ✅[^tw-utility] |

## Lookup notes
- **"Version shown" is a page banner on one day.** The shadcn/ui post that made Base UI the default (July 2026) names Base UI 1.6.0 ✅[^shadcn-baseui], while Base UI's own page showed 1.9.0 on 2026-12-16 ✅[^baseui-about]. Check the registry before pinning a version.
- **No version was confirmed** for `radix-ui`, React Aria Components, Headless UI's current release, Chakra UI after v3 or the `shadcn` CLI: no saved page shows one.
- **Material UI's guide starts at v7.** The page says it explains how to upgrade from Material UI v7 to v9 ✅[^mui-v9]; the saved pages say nothing about a v8.
- **Two Next.js lists.** The same Next.js guide that lists `@mui/material` as supported lists `emotion` as "currently working on support" ✅[^next-cssinjs]; `react/ui-libraries/styling-and-server-components.md` (Edge cases) explains how the two fit together, and holds the open conflict about passing `next/link` to a component prop, with the lab run that settles it for a Server Component file on next 16.5.2.
- **"Not shown" is not "not supported".** An empty cell means the saved pages are silent, for example on how Radix, Base UI or React Aria components behave in Server Components.
- **Updating shadcn/ui components** has no official rule on the saved pages beyond the Base UI migration skill; what users report is in `react/ui-libraries/ui-library-families.md` (Edge cases).

## Takeaways
- Look up the version in the package registry before pinning: a documentation banner shows one day's value.
- Check an upgrade's browser and Node.js requirements before starting it: Tailwind CSS v4 and Material UI v9 both raised their browser targets. [rule-candidate]
- When Radix primitives are installed as separate packages, update them together. [rule-candidate]
- In a component styled with Tailwind, offer props for variations instead of accepting arbitrary extra classes. [rule-candidate]

## Verification status
- Verified: 86 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/ui-libraries/ui-libraries-deep-dive.md` — the deep dive this doc was distilled from (research run of 2026-12-16; its saved source pages are under `research/react/ui-libraries-2026-12-16/cache/`).
- [Introduction](https://ui.shadcn.com/docs) — shadcn/ui, living. Rank 1. Backs: default styles in the component code you receive. [^shadcn-intro]
- [July 2026 - Base UI as the Default](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default) — shadcn/ui, 2026. Rank 1. Backs: the `shadcn` CLI commands, `-b radix`, Base UI as default, the migration skill, Base UI 1.6.0 in July 2026. [^shadcn-baseui]
- [Introduction (Radix Primitives)](https://www.radix-ui.com/primitives/docs/overview/introduction) — Radix, living. Rank 1. Backs: package names, "where possible", the single-package and update-together recommendations. [^radix-intro]
- [About Base UI](https://base-ui.com/react/overview/about) — Base UI, living. Rank 1. Backs: npm 1.9.0, React 17 and newer, browser support. [^baseui-about]
- [Styling](https://base-ui.com/react/handbook/styling) — Base UI, living. Rank 1. Backs: the `@base-ui/react` import path, style hooks. [^baseui-styling]
- [Accessibility](https://base-ui.com/react/overview/accessibility) — Base UI, living. Rank 1. Backs: what Base UI handles, focus indication left to the developer. [^baseui-a11y]
- [React Aria](https://react-spectrum.adobe.com/react-aria/index.html) — Adobe, living. Rank 1. Backs: the `react-aria-components` import, style-free parts, focus behaviour. [^react-aria]
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: `@mui/material` v9.6.0, `@mui/material-nextjs` entry points, the font rule. [^mui-nextjs]
- [Using styled-components](https://mui.com/material-ui/integrations/styled-components/) — MUI, living. Rank 1. Backs: Emotion by default, `@mui/styled-engine-sc`, the SSR recommendation, matching major versions. [^mui-sc]
- [Upgrade to v9](https://mui.com/material-ui/migration/upgrade-to-v9/) — MUI, living. Rank 1. Backs: v7 to v9, companion packages, bundle targets, removed APIs and codemods, accessibility updates. [^mui-v9]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: v9.9.1, package list, styles imports, Server Components statement, `optimizePackageImports`. [^mantine-next]
- [Styles overview](https://mantine.dev/styles/styles-overview/) — Mantine, living. Rank 1. Backs: component props, CSS modules, style props. [^mantine-styles]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: v4.3, compiled stylesheet, conflicting classes, styling props, inline styles. [^tw-utility]
- [Upgrade guide](https://tailwindcss.com/docs/upgrade-guide) — Tailwind Labs, living. Rank 1. Backs: browser targets, the upgrade tool and its requirements, `@import`, JavaScript config files. [^tw-upgrade]
- [Tailwind CSS v4.0](https://tailwindcss.com/blog/tailwindcss-v4) — Tailwind Labs, 2025. Rank 1. Backs: configuration in the CSS file. [^tw-v4]
- [Blog](https://tailwindcss.com/blog) — Tailwind Labs, 2026. Rank 1. Backs: the Headless UI announcement and the v2.1 post. [^tw-blog]
- [How to use CSS-in-JS libraries](https://nextjs.org/docs/app/guides/css-in-js) — Vercel / Next.js, living. Rank 1. Backs: the lists of supported libraries. [^next-cssinjs]
- [Announcing v3](https://chakra-ui.com/blog/announcing-v3) — Chakra UI, 2024. Rank 1. Backs: the install command, Panda CSS styling APIs, Emotion kept. [^chakra-v3]

## Related
- `react/ui-libraries/ui-library-families.md` — the four families and the split of work in each.
- `react/ui-libraries/styling-and-server-components.md` — style registries, `'use client'` placement, compound components.
- `react/ui-libraries/set-up-mantine-in-the-app-router.md` — ordered setup steps for one library.
- `react/ui-libraries/ui-libraries-deep-dive.md` — the full investigation.
- `javascript/best-practices/browser-component-frameworks.md` — rule `JB-F9` on `'use client'`.
- `react-hook-form/` — forms built with these components.
