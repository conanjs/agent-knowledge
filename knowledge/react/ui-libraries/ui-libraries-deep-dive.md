---
schema: deep-dive/v1
topic: react/ui-libraries
status: verified
applies-to: ["@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "radix-ui (version not confirmed)", "React Aria Components (version not confirmed)", "shadcn/ui CLI (version not confirmed)", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: react/ui-libraries/ui-library-families.md, on: 2026-12-16 }
  - { path: react/ui-libraries/styling-and-server-components.md, on: 2026-12-16 }
  - { path: react/ui-libraries/ui-libraries-compared.md, on: 2026-12-16 }
  - { path: react/ui-libraries/set-up-mantine-in-the-app-router.md, on: 2026-12-16 }
tags: [react, ui-libraries, radix-ui, base-ui, react-aria, headless-ui, shadcn-ui, material-ui, mantine, chakra-ui, tailwind-css, css-in-js, server-components]
ranked-sources: true
---

# React UI library families: unstyled primitives, open code, component libraries and utility CSS

## Summary

**TL;DR:** React UI libraries split by which layer they hand you. Unstyled primitives (Radix, Base UI, React Aria, Headless UI) own behavior and accessibility and leave all styling to you; shadcn/ui copies styled source code into your repository on top of those primitives; component libraries (Material UI, Mantine, Chakra UI) ship finished, themed components; Tailwind CSS is a utility-class styling layer. A second axis is where the CSS is made, at run time in the browser (runtime CSS-in-JS) or ahead of time as static CSS, and it decides how much wiring a library needs under React Server Components (RSC) in the Next.js App Router.

**Use this when:** choosing a UI library family for a React or Next.js App Router project; wiring one into Server Components; planning an upgrade (Material UI v9, Tailwind v3 to v4, shadcn/ui from Radix to Base UI); or checking a belief such as "headless means accessible for free" against what the projects themselves state.

**Depth:** the four families in the projects' own words; how each styles components and splits accessibility work with you; runtime CSS-in-JS versus build-time CSS and the App Router style registry; worked setups (Base UI styling, Material UI in `app/layout.tsx`, Mantine compound components, the Tailwind v4 upgrade, shadcn/ui in CI); versions, browser targets and rules; five misconceptions refuted with their harm, streaming CSS-in-JS problems, and the open conflicts between sources. It does not rank the libraries and gives only the bundle numbers a project publishes.

## 1. Mental model

### The problem

shadcn/ui sums up how most traditional component libraries work, install a package from npm, import the components, use them, and where it breaks: when a component must fit your design system or is missing, teams often end up wrapping library components, writing workarounds to override styles, or mixing components from different libraries with incompatible APIs ✅[^shadcn-intro].

### The thesis

A UI component has three layers: **behavior and accessibility** (keyboard, focus, ARIA roles), **look** (the CSS), and **ownership of the source code** (a versioned package in `node_modules`, or files in your repository). Each family takes a different set of layers off your hands; the layers it leaves are the work you keep.

**Analogy:** fitting out a kitchen. Unstyled primitives are the plumbing and wiring, installed to code but with no cabinets or paint. shadcn/ui is a carpenter who builds cabinets in your kitchen and leaves: they are yours to repaint, and also yours to repair. A component library is a furnished rental: everything matches on day one, and every change of style is negotiated with the landlord. Tailwind CSS is a paint set with a fixed palette, usable on any of them.

**Concrete example:** a dropdown menu. With Radix or Base UI you import a menu that already handles keys and focus, and you write every CSS rule; with shadcn/ui a CLI writes a styled menu's source into your repository, built on one of those primitives; with a component library you import a finished menu styled by its theme.

### Scope

In scope: React libraries for the web, their styling model, accessibility split, upgrades, the costs the projects state, and how they run with React Server Components in the Next.js 16 App Router. Out of scope: React Native kits, Vue, Svelte and Angular ports, charting, data-grid and editor products, design tokens and Figma kits, form handling, and general `'use client'` placement and browser behavior, which the docs under Related cover.

## 2. Concept architecture

### Family 1: unstyled primitives ("headless")

- **Radix Primitives** calls itself a low-level UI component library focused on accessibility, customization and developer experience, usable as the base layer of a design system or adopted incrementally; its components ship without styles and can be styled with any styling solution ✅[^radix-intro].
- **Base UI** is "an unstyled React component library for building accessible user interfaces", from the creators of Radix, Material UI and Floating UI; under the heading "Headless" it says its components are unstyled, do not bundle CSS and do not prescribe a styling solution ✅[^baseui-about].
- **React Aria Components** (Adobe) offers over 50 components with built-in behavior, adaptive interactions, accessibility and internationalization, and is style-free out of the box ✅[^react-aria].
- **Headless UI** (Tailwind Labs) was announced as a library of completely unstyled, fully accessible UI components designed to pair with Tailwind CSS ✅[^tw-blog].

"Headless" and "unstyled" name one idea: the component brings behavior and markup structure, you bring all the CSS.

### Family 2: open code (shadcn/ui)

shadcn/ui describes itself as a set of accessible components and a code distribution platform ("Open Source. Open Code."), says "This is not a component library. It is how you build your component library.", and hands you the actual component code to customize and extend; its distribution half is a schema (a flat-file structure defining components, their dependencies and properties) plus a CLI that installs components across projects ✅[^shadcn-intro].

It sits on top of family 1: new projects now use Base UI by default, and Radix is still fully supported ✅[^shadcn-baseui].

### Family 3: component libraries (full suites)

- **Material UI** is an open-source React component library that implements Google's Material Design, comprehensive and usable in production out of the box ✅[^mui-overview].
- **Mantine** ships its styles as CSS files: every package except `@mantine/hooks` needs its styles imported, for example `@mantine/core/styles.css` ✅[^mantine-next].
- **Chakra UI v3** combines the headless library Ark UI with the styling APIs of Panda CSS and uses Park UI as its design system ✅[^chakra-v3]: a suite can itself be built on primitives.

### Family 4: utility CSS (Tailwind CSS)

Tailwind styles an element by combining single-purpose presentational classes (utility classes) directly in markup; prefixes such as `hover:` are called variants and apply a utility only when their condition matches; to reuse styles across files in React, its best strategy is to create a component ✅[^tw-utility]. That last point is why it pairs with families 1 and 2.

### Two axes that cut across families

- **Where the CSS is made.** Material UI uses Emotion by default to generate its CSS, and all its components inject CSS into the page through `styled()` ✅[^mui-sc]. Pigment CSS, MUI's zero-runtime CSS-in-JS library, writes colocated styles to their own CSS files at build time ✅[^mui-pigment].
- **Where the component runs.** `'use client'` marks a module and its transitive dependencies as client code; Client Components are rendered on the client, Server Components on the server, and event handlers like `onClick` can only be defined in Client Components ✅[^react-use-client].

## 3. How it works

### 3.1 Primitives own behavior; you own the look

1. **Behavior.** Radix components adhere to the WAI-ARIA (Web Accessibility Initiative, Accessible Rich Internet Applications) design patterns where possible and handle aria and role attributes, focus management and keyboard navigation ✅[^radix-intro]. React Aria implements semantics and keyboard behavior per the W3C ARIA Authoring Practices Guide, contains focus within overlays, restores it on close, and shows focus rings only for keyboard use ✅[^react-aria].
2. **Styling hooks.** With no CSS of its own, a primitive exposes its state for your CSS to select on. Base UI components that render an HTML element accept `className` (a string, or a function of the component's state), expose data attributes for states such as Switch's `[data-checked]`, and expose CSS variables with dynamic values such as Popover Popup's `--available-height` ✅[^baseui-styling].

### 3.2 Open code: the CLI writes files, then they are yours

1. The CLI installs component source into the project; from then on you change a button's behavior by editing its code directly, instead of overriding styles or wrapping it ✅[^shadcn-intro].
2. The primitive library under an item is a registry setting: a registry that wants to pin one ships a `registry:base` config, and items without one now init as Base UI ✅[^shadcn-baseui].

### 3.3 Runtime CSS-in-JS in a suite, and why Server Components break it

1. In Material UI all components rely on the `styled()` API to inject CSS into the page ✅[^mui-sc].
2. Emotion relies heavily on `React.useContext` for theming, and MUI calls the absence of that API in Server Components a major blocker for that generation of style engines ✅[^mui-pigment].
3. Mantine has the same constraint for its own reason: its components require context for default props and the Styles API, so they cannot be used as Server Components and render on both server and client; every `@mantine/*` entry point already carries `'use client'` ✅[^mantine-next].

### 3.4 The App Router style registry

Next.js states that CSS-in-JS with Server Components and streaming requires library authors to support the latest React, including concurrent rendering, and sets it up in three opt-in steps: a style registry collects the CSS rules of a render, the `useServerInsertedHTML` hook injects them before any content that might use them, and a Client Component wraps the app with the registry during the initial server-side rendering (SSR) ✅[^next-cssinjs]. The rules then ship in the server-rendered HTML, which prevents a flash of unstyled content (FOUC); in its styled-components example, during streaming each chunk's styles are appended to the existing ones, and a top-level Client Component registry keeps styles out of the Server Component payload ✅[^next-cssinjs].

Material UI's equivalent is `AppRouterCacheProvider`: it collects the CSS MUI System generates on the server while Next.js streams the HTML, and is not required but recommended so styles land in `<head>` rather than `<body>` ✅[^mui-nextjs].

### 3.5 Zero-runtime and static CSS

Pigment CSS has no access to the browser's JavaScript runtime, so it does all its processing at build time and pre-generates CSS that becomes part of the output bundle ✅[^mui-pigment]. Tailwind compiles utilities to plain CSS; for example `hover:bg-sky-700` becomes a hover rule setting `background-color: var(--color-sky-700)` ✅[^tw-utility]. Tailwind v4.0 emits all design tokens as CSS variables by default, and finds the classes to emit by detecting content automatically, ignoring anything in `.gitignore` ✅[^tw-v4].

## 4. Worked examples

### 4.1 Styling a Base UI Switch with plain CSS

From Base UI's styling handbook ✅[^baseui-styling]:

```tsx
<Switch.Thumb className="SwitchThumb" />
// or a function of state:
<Switch.Thumb className={(state) => (state.checked ? 'checked' : 'unchecked')} />
```

```css
.SwitchThumb[data-checked] {
  background-color: green;
}
```

### 4.2 Material UI in a Next.js App Router layout (recipe)

Install `@mui/material-nextjs` and `@emotion/cache`; in `app/layout.tsx` import `AppRouterCacheProvider` from `@mui/material-nextjs/v15-appRouter` (or `v1X-appRouter` for Next.js v1X); for a custom font other than Roboto, the page's "Custom font" setup creates the theme file with the `'use client'` directive; and when a styling solution other than Emotion customizes the components, pass `options={{ enableCssLayer: true }}` so Material UI's styles sit in `@layer mui`, which CSS Modules, Tailwind or plain unlayered CSS override ✅[^mui-nextjs].

### 4.3 Mantine compound components in a Server Component (recipe)

Compound components such as `Popover.Target` cannot be used in Server Components; use the `PopoverTarget` form or add `'use client'` to the file ✅[^mantine-next].

### 4.4 shadcn/ui in CI after the switch to Base UI (recipe)

Scripts or CI (continuous integration) jobs that run `shadcn init` non-interactively and expect Radix add `-b radix` to stay on the same path ✅[^shadcn-baseui].

### 4.5 Tailwind CSS v3 to v4

`npx @tailwindcss/upgrade` automates, for most projects, the dependency update, the move of the configuration file to CSS and the template changes; in v4 Tailwind is imported with a regular CSS `@import` instead of the v3 `@tailwind` directives, so the stylesheet's entry changes as below ✅[^tw-upgrade].

```css
/* v3 input */
@tailwind base;
@tailwind components;
@tailwind utilities;

/* v4 output */
@import "tailwindcss";
```
 Customizations can then live in an `@theme` block of that CSS file instead of `tailwind.config.js` ✅[^tw-v4].

### 4.6 What MUI measured for build-time CSS

For the same Material UI app built with Next.js, MUI observed First Load JS of 131 kB with Emotion against 104 kB with Pigment CSS (-20%), and total blocking time of 280 ms against 210 ms (-25%) ✅[^mui-pigment].

## 5. Reference & invariants

### 5.1 Versions shown on the projects' pages (2026-12-16)

| Library | Family | Version shown | Source |
|---|---|---|---|
| Base UI (`@base-ui/react`) | unstyled primitives | npm 1.9.0; supports React 17 and newer | ✅[^baseui-about][^baseui-styling] |
| Material UI (`@mui/material`) | component library | v9.6.0 | ✅[^mui-nextjs] |
| Mantine | component library | v9.9.1 | ✅[^mantine-next] |
| Tailwind CSS | utility CSS | v4.3 docs | ✅[^tw-utility] |

`radix-ui`, React Aria Components, Headless UI, Chakra UI, Ant Design and the `shadcn` CLI have no version confirmed by a saved page.

### 5.2 Rules

- **`'use client'`:** it MUST be at the very beginning of a file, above any imports (comments are OK), in single or double quotes, not backticks; props passed from a Server Component to a Client Component must be serializable, and functions not exported from client-marked modules or marked `'use server'` are not supported ✅[^react-use-client].
- **Radix packages:** Radix recommends the single `radix-ui` package; when primitives are installed separately, it recommends updating all Radix packages together to prevent duplicated shared dependencies and keep bundle size down ✅[^radix-intro].
- **Material UI v9 upgrade:** the guide goes from v7 to v9; APIs deprecated earlier are removed, most with a codemod such as `npx @mui/codemod@latest deprecations/accordion-props <path>` (some, such as the Tabs and Typography CSS classes, need a manual CSS change); companion packages should move to compatible v9 versions (for example `@mui/icons-material` to 9.0.0); default bundle targets are Chrome 117, Edge 121, Firefox 121 and Safari 17.0 ✅[^mui-v9].
- **Tailwind v4 upgrade:** v4.0 targets Safari 16.4, Chrome 111 and Firefox 128, depends on `@property` and `color-mix()` and will not work in older browsers (stay on v3.4 for those); the upgrade tool requires Node.js 20 or higher, and Tailwind recommends running it in a new branch and reviewing the diff ✅[^tw-upgrade].
- **Tailwind sources outside the scan:** a source excluded by default, such as a UI library in `node_modules`, is added with `@source` in the CSS file ✅[^tw-v4].
- **Conflicting utility classes:** Tailwind says that in general you should never add two conflicting classes to the same element; in React component libraries this often means exposing styling props instead of letting consumers add extra classes, which often conflict ✅[^tw-utility].
- **Mantine styling:** CSS modules are the recommended way to style most components and, per Mantine, the most performant; style props are written to the `style` attribute and cannot be overridden by CSS without `!important`, and Mantine says that in most cases it is better to limit them to 3-4 per component ✅[^mantine-styles].
- **Base UI accessibility:** it is the developer's responsibility to visually indicate focus, typically with `:focus` or `:focus-visible` styles ✅[^baseui-a11y].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "copied-in components need no maintenance"

**False:** owning the code means owning its updates. For teams that choose to migrate from Radix to Base UI, shadcn/ui ships an agent skill, not a codemod, because "you own the code": a codemod handles the components you never touched and breaks on the ones you did ✅[^shadcn-baseui]. Users report that upgrading means listing their components by hand and re-adding each one, and that the installed component versions are recorded nowhere, so a diff compares against the latest files ✅[^shadcn-790]. **Harm:** one user reports that after changing a component, the only option re-adding it gave was to override it, and another that the CLI diff shows a team's own brand tweaks as changes alongside upstream ones ✅[^shadcn-790]. **Do instead:** one user marks every local tweak with a comment that keeps the original code, so an update becomes an upstream merge ✅[^shadcn-790].

### 6.2 Misconception: "a full component library works unchanged in Server Components"

**False.** Mantine states its components cannot be used as Server Components ✅[^mantine-next]. **Harm:** under Next.js v16, passing `next/link` to a Material UI `component` prop can fail with "Functions cannot be passed directly to Client Components", fixed by a `'use client'` module that re-exports `Link` ✅[^mui-nextjs]. **Do instead:** put context providers in a separate Client Component that takes `children` and renders them, so Server and Client Components can interleave ✅[^vercel-mistakes].

### 6.3 Misconception: "headless means no accessibility work is left"

**False.** Base UI handles ARIA and role attributes, pointer interactions, keyboard navigation and focus management, and its accessibility page also lists ways you need to augment the library ✅[^baseui-a11y]: visible focus is the developer's job, color contrast falls to whoever styles the elements, and custom controls usually need accessible names from `alt`, `aria-label` or `aria-labelledby` ✅[^baseui-a11y]. Radix, too, follows the WAI-ARIA patterns only "where possible" ✅[^radix-intro]. **Harm:** Base UI warns that poor accessibility can make an application difficult to navigate for all users, not just users with disabilities ✅[^baseui-about]. **Do instead:** style `:focus-visible`, check contrast, and name every custom control (5.2).

### 6.4 Misconception: "Tailwind is just inline styles"

**Mostly false.** Tailwind grants that "in some ways it is", since styles are applied directly to elements, but inline styles make every value a magic number and cannot target hover or focus states or use media queries, which utility classes and variants can ✅[^tw-utility]. **Harm:** styling with inline styles instead loses hover, focus and responsive rules ✅[^tw-utility]. **Do instead:** keep inline styles for what Tailwind recommends them for, values from a dynamic source such as a database or API ✅[^tw-utility].

### 6.5 Misconception: "shadcn/ui is a component library you install as a dependency"

**False.** shadcn/ui says it is not a component library and hands you the component code ✅[^shadcn-intro]; its AI Elements patterns likewise have no package to install, each is copied into the project, and patterns installed from AI SDK Elements, which shadcn/ui says it is going to deprecate, keep working for that reason ✅[^shadcn-changelog]. **Harm:** there is no package version to bump: users report that upgrading means re-adding each component by hand (6.1) ✅[^shadcn-790].

### 6.6 Runtime CSS-in-JS under streaming and concurrent rendering

The React 18 working group's upgrade guide for CSS-in-JS libraries, posted by a maintainer in a GitHub discussion (Rank 6), warns that collecting all rules into one `<style>` tag does not work for streaming, and that inserting rules during render under concurrent rendering recalculates all CSS rules against all DOM nodes every frame ("VERY slow") and can show conflicting rules before the content they belong to ✅[^react18-cssinjs]. It states no plans for an upstream fix in React and prefers `<link rel="stylesheet">` for statically extracted styles plus inline styles for dynamic values ✅[^react18-cssinjs].

### 6.7 `'use client'` too high in the tree

Inside a client boundary, siblings become Client Components without their own directive, and making a component high in the tree a Client Component is described as an incremental-adoption approach ✅[^vercel-mistakes]. The cost, per React's reference: all code in the client module sub-tree is sent to and run by the client ✅[^react-use-client]. Material UI's recommendation: keep `page.tsx` a Server Component when possible and wrap only the client subtree that calls `useSearchParams` in `<Suspense>` ✅[^mui-nextjs].

### 6.8 Switching or mixing primitive libraries

The shadcn/ui maintainer's view: "the worst thing you can do for your production app is switch component libraries"; Radix is not deprecated and existing Radix apps need not migrate ✅[^shadcn-baseui]. A migration that does happen is progressive by default, one component and its usage at a time while both libraries coexist, or the whole project in one go when asked; mechanical renames are fixed (`asChild` becomes `render`) and behavior changes are flagged, not patched ✅[^shadcn-baseui].

### 6.9 Tailwind classes built at run time

A developer built class names by interpolation (`` `bg-${skill.bgColor}` ``); the production build kept only the classes it saw in use, so those styles were removed and the deployed site showed a transparent background where the colors should be ✅[^devto-tw]. The report (2024) describes a purge step; no saved source says how v4's automatic detection treats the same pattern.

### 6.10 Pigment CSS is not Material UI's default

MUI's Pigment CSS post (May 2024) called it early alpha, planned as an incremental opt-in after upgrading to v6, and recalled that the move from JSS to Emotion between v4 and v5 came with a painful migration ✅[^mui-pigment]. Material UI's current docs still state that it uses Emotion by default ✅[^mui-sc].

### 6.11 Next.js lists Emotion as "working on support", yet lists Material UI as supported

The Next.js CSS-in-JS guide lists `@mui/material`, whose default engine is Emotion, among libraries supported in Client Components, and lists `emotion` among those "currently working on support" ✅[^next-cssinjs][^mui-sc]. Material UI's own docs (Rank 1 on Material UI) settle it for Material UI: `AppRouterCacheProvider` collects its CSS during streaming ✅[^mui-nextjs]. The guide does not say what "working on support" covers.

### 6.12 Build-time styling versus keeping Emotion

MUI rejected atomic-class tools (Tailwind CSS, StyleX, Panda CSS) for its engine because it wants colocated styles and nested selectors at scale, and built build-time Pigment CSS ✅[^mui-pigment]. Chakra v3 took Panda's styling APIs but kept Emotion and runtime CSS-in-JS, to reduce the breaking-change surface and preserve dynamic styling ✅[^chakra-v3]. Both are Rank 1 statements about their own projects: two choices, not a factual disagreement.

### 6.13 ⚖️ open conflict: passing `next/link` as a component prop

- Material UI (Rank 1): under Next.js v16, passing `next/link` to a Material UI `component` prop can raise "Functions cannot be passed directly to Client Components", fixed by a `'use client'` wrapper module ✅[^mui-nextjs].
- Mantine (Rank 1): its Next.js guide passes `Link` directly, as `<Button component={Link} href="/hello">`, with no wrapper and no stated condition ✅[^mantine-next].

Neither page says in which kind of file (Server or Client Component) its example holds, and no saved Rank 1 page settles it.

Lab observation since (next 16.5.2, `@mui/material` 9.6.0, `@mantine/core` 9.9.1, a page file without `'use client'`): with `Link` from `next/link`, `next build` failed for both libraries with "Functions cannot be passed directly to Client Components"; with Material UI's `'use client'` re-export, both built, rendered an `<a href>` and navigated client-side: see [styling-and-server-components.md](styling-and-server-components.md), Edge cases, and `research/nextjs/lab-conflicts-2026-12-16/README.md`, run 3.

## References

- [Introduction](https://ui.shadcn.com/docs) — shadcn/ui, living. Rank 1. Backs: §1, §2 family 2, §3.2, §6.5. [^shadcn-intro]
- [Changelog](https://ui.shadcn.com/docs/changelog) — shadcn/ui, 2026. Rank 1. Backs: §6.5. [^shadcn-changelog]
- [July 2026 - Base UI as the Default](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default) — shadcn/ui, 2026. Rank 1. Backs: §2, §3.2, §4.4, §6.1, §6.8. [^shadcn-baseui]
- [Introduction (Radix Primitives)](https://www.radix-ui.com/primitives/docs/overview/introduction) — Radix, living. Rank 1. Backs: §2 family 1, §3.1, §5.2, §6.3. [^radix-intro]
- [About Base UI](https://base-ui.com/react/overview/about) — Base UI, living. Rank 1. Backs: §2 family 1, §5.1, §6.3. [^baseui-about]
- [Styling](https://base-ui.com/react/handbook/styling) — Base UI, living. Rank 1. Backs: §3.1, §4.1, §5.1. [^baseui-styling]
- [Accessibility](https://base-ui.com/react/overview/accessibility) — Base UI, living. Rank 1. Backs: §5.2, §6.3. [^baseui-a11y]
- [React Aria](https://react-spectrum.adobe.com/react-aria/index.html) — Adobe, living. Rank 1. Backs: §2 family 1, §3.1. [^react-aria]
- [Material UI - Overview](https://mui.com/material-ui/getting-started/) — MUI, living. Rank 1. Backs: §2 family 3. [^mui-overview]
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: §3.4, §4.2, §5.1, §6.2, §6.7, §6.11, §6.13. [^mui-nextjs]
- [Using styled-components](https://mui.com/material-ui/integrations/styled-components/) — MUI, living. Rank 1. Backs: §2 axes, §3.3, §6.10, §6.11. [^mui-sc]
- [Upgrade to v9](https://mui.com/material-ui/migration/upgrade-to-v9/) — MUI, living. Rank 1. Backs: §5.2. [^mui-v9]
- [A preview of Pigment CSS: the next generation of CSS-in-JS](https://mui.com/blog/introducing-pigment-css/) — MUI, 2024. Rank 1. Backs: §2 axes, §3.3, §3.5, §4.6, §6.10, §6.12. [^mui-pigment]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: §2 family 3, §3.3, §4.3, §5.1, §6.2, §6.13. [^mantine-next]
- [Styles overview](https://mantine.dev/styles/styles-overview/) — Mantine, living. Rank 1. Backs: §5.2. [^mantine-styles]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: §2 family 4, §3.5, §5.1, §5.2, §6.4. [^tw-utility]
- [Upgrade guide](https://tailwindcss.com/docs/upgrade-guide) — Tailwind Labs, living. Rank 1. Backs: §4.5, §5.2. [^tw-upgrade]
- [Tailwind CSS v4.0](https://tailwindcss.com/blog/tailwindcss-v4) — Tailwind Labs, 2025. Rank 1. Backs: §3.5, §4.5, §5.2. [^tw-v4]
- [Blog](https://tailwindcss.com/blog) — Tailwind Labs, 2026. Rank 1. Backs: §2 family 1 (Headless UI). [^tw-blog]
- ['use client' directive](https://react.dev/reference/rsc/use-client) — React team, living. Rank 1. Backs: §2 axes, §5.2, §6.7. [^react-use-client]
- [How to use CSS-in-JS libraries](https://nextjs.org/docs/app/guides/css-in-js) — Vercel / Next.js, living. Rank 1. Backs: §3.4, §6.11. [^next-cssinjs]
- [Announcing v3](https://chakra-ui.com/blog/announcing-v3) — Chakra UI, 2024. Rank 1. Backs: §2 family 3, §6.12. [^chakra-v3]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel (Lee Robinson, VP of Developer Experience), 2024. Rank 4. Backs: §6.2, §6.7. [^vercel-mistakes]
- [Library Upgrade Guide: &lt;style&gt; (most CSS-in-JS libs) · Discussion #110](https://github.com/reactwg/react-18/discussions/110) — React 18 working group, 2021. Rank 6. Backs: §6.6. [^react18-cssinjs]
- [Need easy way to update components · Discussion #790](https://github.com/shadcn-ui/ui/discussions/790) — shadcn/ui community, 2023–2026. Rank 6. Backs: §6.1, §6.5. [^shadcn-790]
- [Solved: Tailwind properties missing in production](https://dev.to/utk09/solved-tailwind-properties-missing-in-production-1ghc) — Utkarsh Tiwari on DEV, 2024. Rank 6. Backs: §6.9. [^devto-tw]

## Related

- `react/ui-libraries/ui-library-families.md`, `react/ui-libraries/styling-and-server-components.md`, `react/ui-libraries/ui-libraries-compared.md`, `react/ui-libraries/set-up-mantine-in-the-app-router.md` — the typed docs synthesized from this deep dive.
- `javascript/best-practices/browser-component-frameworks.md` — `'use client'` at interactive leaves, render-only libraries in Server Components (rule `JB-F9`).
- `javascript/browser/web-components.md` — shadow DOM, slots and style encapsulation, a contrast with React UI libraries.
- `javascript/browser/forms-focus-and-selection.md` — the focus behavior that primitives manage.
- `javascript/browser/index.md` — the browser platform.
- `react-hook-form/index.md` — forms built with these components.
- `react/core/`, `nextjs/rendering-and-routing/` — sibling subtopics (React core, Next.js rendering and routing).
