---
schema: knowledge-doc/v1
type: concept
topic: react/ui-libraries
status: verified
applies-to: ["@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "radix-ui (version not confirmed)", "React Aria Components (version not confirmed)", "shadcn/ui CLI (version not confirmed)", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, ui-libraries, headless, unstyled-primitives, radix-ui, base-ui, react-aria, headless-ui, shadcn-ui, material-ui, mantine, chakra-ui, tailwind-css, accessibility]
derived-from: [react/ui-libraries/ui-libraries-deep-dive.md]
ranked-sources: true
---

# React UI library families

## Summary
**TL;DR:** React UI libraries fall into four families, told apart by the layer each one takes off your hands. Unstyled ("headless") primitives such as Radix Primitives and Base UI handle behaviour and accessibility wiring and ship no styles ✅[^radix-intro][^baseui-about]; shadcn/ui hands you the component code itself ✅[^shadcn-intro]; a component library such as Material UI ships components usable in production out of the box ✅[^mui-overview]; Tailwind CSS styles elements with utility classes written in the markup ✅[^tw-utility]. Whatever a family does not take over (the styles, the visible focus indicator, the updates of copied code) stays your work.
**Use this when:** you choose a UI library family for a React project, explain to a team what "headless" or "open code" commits them to, or check who is responsible for accessibility, styling or upgrades in a library already in use.
**Not this doc:** how the styles are produced and what that means under React Server Components → `react/ui-libraries/styling-and-server-components.md`; packages, versions and each project's stated rules side by side → `react/ui-libraries/ui-libraries-compared.md`.

## Problem
shadcn/ui describes how most traditional component libraries work (install a package from npm, import the components, use them) and where that stops working: when a component must be customized to fit your design system, or the library lacks the one you need, you often end up wrapping library components, writing workarounds to override styles, or mixing components from different libraries with incompatible APIs ✅[^shadcn-intro].

The other families answer that problem by handing work back to you, and their names hide how much. A team that reads "headless" as "accessible with nothing left to do", or "copied into the repository" as "no upgrades to plan", finds the remaining work late. The useful question for any library is therefore the same one: which layers does it own, and which are left to the project?

## Mental model
A UI component has three layers: **behaviour and accessibility** (keyboard handling, focus, roles for assistive technology), **look** (the CSS), and **ownership of the source code** (a versioned package, or files in your repository).

**Analogy:** getting a wardrobe into a bedroom.
- An unstyled primitive is a flat-pack frame whose hinges and drawer runners already work, delivered with no doors, handles or paint. The mechanics are solved; every visible surface is yours.
- Open code is a carpenter who builds the wardrobe in your room and leaves you the plans. It looks finished on day one, and from then on you repaint and repair it yourself.
- A component library is a furnished set from one maker: everything matches, and a change of look goes through what the maker lets you adjust.
- Utility CSS is a paint set with a fixed palette that works on any of the three.

**Artifact:** the first line a project writes in each family, each taken from the project's own page:
```tsx
import { Dialog, DropdownMenu, Tooltip } from "radix-ui";   // primitive: behaviour from a package, no styles
// pnpm dlx shadcn init                                      // open code: a CLI writes component files into the project
import { Button } from '@mantine/core';                      // component library: a finished, themed component
// <button class="bg-sky-500 hover:bg-sky-700">              // utility CSS: classes in the markup, no component at all
```

## How it works
Who owns which layer:

| Layer | Unstyled primitives | Open code (shadcn/ui) | Component library | Utility CSS (Tailwind CSS) |
|---|---|---|---|---|
| Behaviour and accessibility wiring | The library: Radix handles many of the difficult accessibility details, including aria and role attributes, focus management and keyboard navigation ✅[^radix-intro] | New projects use Base UI by default; Radix is still fully supported ✅[^shadcn-baseui] | The library: Material UI v9's upgrade guide describes updates to keyboard navigation, focus management and DOM structure in its core components ✅[^mui-v9] | Not its layer: Tailwind styles things by combining utility classes in the markup ✅[^tw-utility] |
| Look | You: components ship without styles and can be styled with any styling solution ✅[^radix-intro] | Default styles chosen by shadcn/ui, in code you can modify ✅[^shadcn-intro] | The library: Material UI implements Google's Material Design and adds customization options on top ✅[^mui-overview] | Many utilities are driven by theme variables from a predefined design system (one-off values outside the theme use square-bracket arbitrary-value syntax) ✅[^tw-utility] |
| Source code | A package in `node_modules`, for example `npm install radix-ui` ✅[^radix-intro] | Files in your project: the CLI installs the component code, which is then yours to edit ✅[^shadcn-intro] | A package, for example `@mui/material` ✅[^mui-nextjs] | Classes in your own markup ✅[^tw-utility] |

1. **Unstyled primitives ("headless").** Both words name one idea: the component brings behaviour and markup structure, the project brings all the CSS.
   - Radix Primitives calls itself a low-level UI component library focused on accessibility, customization and developer experience ✅[^radix-intro].
   - Base UI, from the creators of Radix, Material UI and Floating UI, describes itself as an unstyled React component library for building accessible user interfaces; under the heading "Headless" it says its components are unstyled, do not bundle CSS and do not prescribe a styling solution ✅[^baseui-about].
   - React Aria Components offers over 50 components with built-in behaviour, adaptive interactions, accessibility and internationalization, and is style-free out of the box ✅[^react-aria]. Its components implement semantics and keyboard behaviour according to the W3C ARIA (Accessible Rich Internet Applications) Authoring Practices Guide ✅[^react-aria].
   - Headless UI was announced by Tailwind Labs as a library of completely unstyled, fully accessible UI components designed to pair with Tailwind CSS ✅[^tw-blog].
2. **How a primitive lets you style it.** Having no CSS of its own, a primitive exposes its state for your CSS to select on. Base UI components that render an HTML element accept a `className` prop (a string, or a function of the component's state), provide data attributes for their states, and expose CSS variables that often hold dynamic numeric values for sizing ✅[^baseui-styling].
3. **Open code.** shadcn/ui says of itself "This is not a component library. It is how you build your component library." and describes two halves: the component code it hands you, and a distribution system made of a schema (a flat-file structure defining the components, their dependencies and properties) and a CLI (command-line tool) that installs components across projects ✅[^shadcn-intro]. Where a typical library makes you override styles or wrap a component to change a button's behaviour, here you edit the button code directly ✅[^shadcn-intro]. The primitive library under an item is a registry setting: a registry that wants to pin one ships a `registry:base` config, and items without one now init as Base UI ✅[^shadcn-baseui].
4. **Component libraries.** Material UI is an open-source React component library that implements Google's Material Design; it includes prebuilt components ready for production use and customization options for building your own design system on top ✅[^mui-overview]. Mantine's `@mantine/core` package is its core components library (inputs, buttons, overlays and more) ✅[^mantine-next]. A component library can itself be built from the other families: Chakra UI v3 combines the headless library Ark UI with the styling APIs of Panda CSS and uses Park UI as its design system ✅[^chakra-v3].
5. **Utility CSS.** With Tailwind CSS you style an element by combining many single-purpose presentational classes (utility classes) directly in the markup; a prefix such as `hover:` is called a variant and applies its utility only when the variant's condition matches ✅[^tw-utility]. For reuse it points back to the framework: to reuse styles across files in a framework like React, its best strategy is to create a component ✅[^tw-utility], which is why it is used together with families 1 and 2.

### When each fits, in the projects' own words

| Family | What its project says it is for |
|---|---|
| Unstyled primitives | Radix: use the components as the base layer of your design system, or adopt them incrementally ✅[^radix-intro]. Base UI: you retain complete control over your application's CSS layer, with Tailwind, CSS Modules, plain CSS, CSS-in-JS or another styling engine ✅[^baseui-about]. React Aria: build custom designs to fit your application or design system using any styling and animation solution ✅[^react-aria] |
| Open code | shadcn/ui: full control to customize and extend the components to your needs, with the top layer of the component code open for modification ✅[^shadcn-intro] |
| Component library | Material UI: comprehensive and usable in production out of the box ✅[^mui-overview] |
| Utility CSS | Tailwind: its five listed benefits (getting things done faster, changes feeling safer, CSS that stops growing, easier maintenance of old projects, more portable code) are, in its words, even more valuable for teams working on long-running projects at scale ✅[^tw-utility] |

These are the projects' statements about themselves; this knowledge base ran no comparison of its own and ranks none of them.

## Worked example
Styling the thumb of a Base UI `Switch` with plain CSS, following Base UI's styling handbook ✅[^baseui-styling]:

1. Give the part a class. The component renders an HTML element, so it takes `className`:
   ```tsx
   <Switch.Thumb className="SwitchThumb" />
   ```
2. Select on the state the primitive publishes. `Switch` sets `[data-checked]` and `[data-unchecked]`, among others, so the "on" colour is one rule:
   ```css
   .SwitchThumb[data-checked] {
     background-color: green;
   }
   ```
3. Or compute the class from state, when a class per state suits the styling tool better: `className={(state) => (state.checked ? 'checked' : 'unchecked')}`.
4. Size a floating part from a variable the primitive computes. `Popover` exposes `--available-height` and `--anchor-width` on its Popup; the handbook's own rule is `.Popup { max-height: var(--available-height); }`.

What the four steps did not produce is a focus indicator. Base UI manages focus, and states that visually indicating it is the developer's responsibility, typically with `:focus` or `:focus-visible` styles ✅[^baseui-a11y]. A fifth rule such as `.SwitchThumb:focus-visible { outline: 2px solid; }` is therefore part of the job, not an extra.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "Headless means no accessibility work is left" | Base UI's accessibility page lists what the library handles (ARIA attributes, role attributes, pointer interactions, keyboard navigation, focus management) and also ways you need to augment it ✅[^baseui-a11y]: visible focus is the developer's responsibility, colour contrast has to be met when styling the elements, and most applications have custom controls that require accessible names from `alt`, `aria-label` or `aria-labelledby` ✅[^baseui-a11y] | A primitive owns behaviour, not the look, and those three depend on the look and the content. Base UI warns that poor accessibility can make an application difficult to navigate for all users, not just users with disabilities ✅[^baseui-about] |
| A primitive's accessibility claim is conditional | Radix says its components adhere to the WAI-ARIA (Web Accessibility Initiative, Accessible Rich Internet Applications) design patterns "where possible" ✅[^radix-intro] | The claim is scoped by the library itself; test the components you use |
| "shadcn/ui is a dependency you upgrade with a version bump" | There is no component package: shadcn/ui says it is not a component library ✅[^shadcn-intro]. When it announced that it is going to deprecate AI SDK Elements, it added that the components installed from it keep working, because they were copied into the project ✅[^shadcn-changelog] | Copied code does not change when upstream changes, in either direction |
| "Copied-in components need no maintenance" | Users report in a shadcn/ui discussion that upgrading means listing their components by hand and re-adding each one, and that the installed component versions are stored nowhere, so a diff compares against the latest files ✅[^shadcn-790]. One user reports that after changing a component the only option re-adding gave was to override it, and another that the CLI diff highlights a team's own brand tweaks along with upstream changes ✅[^shadcn-790] | Owning the code means owning its updates. Comments in the discussion mention overwrite flags (one giving `npx shadcn-ui@latest add -a -y -o` to add and overwrite all components, a later one reporting `-o` was ignored with a message to use `--overwrite`), an experimental `diff` CLI command (reported as not working for that commenter), and one user's workaround: tag every local tweak with a comment that keeps the original code, so an update works like an upstream merge ✅[^shadcn-790] |
| Moving shadcn/ui components from Radix to Base UI | shadcn/ui ships an agent skill for it instead of a codemod (a script that rewrites code mechanically): a codemod handles the components you never touched and breaks on the ones you did ✅[^shadcn-baseui]. The migration is progressive by default, one component and its usage at a time while both libraries coexist, or the whole project in one go when asked; mechanical renames are fixed everywhere (`asChild` becomes `render`) and behaviour changes are flagged, not patched ✅[^shadcn-baseui] | "Because you own the code", in shadcn/ui's words ✅[^shadcn-baseui] |
| Switching primitive libraries in a working application | The shadcn/ui maintainer's stated view is "the worst thing you can do for your production app is switch component libraries"; Radix is not being deprecated and existing applications do not need to migrate ✅[^shadcn-baseui] | A new default for new projects is not a reason to move a running one |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Unstyled primitives | Complete control over the look and feel, with many of the difficult accessibility implementation details handled ✅[^radix-intro] | No styles ship with the components ✅[^baseui-about][^radix-intro], and Base UI states the visible focus indicator is the developer's responsibility ✅[^baseui-a11y] |
| Open code (shadcn/ui) | You see how each component is built and can modify any part of it ✅[^shadcn-intro] | Users report in a discussion that updates are manual work on files you may have changed (see Edge cases) ✅[^shadcn-790] |
| Component library | Prebuilt components ready for production use ✅[^mui-overview] | A major upgrade removes deprecated APIs: Material UI's guide for v9 lists breaking changes and the removed APIs ✅[^mui-v9] |
| Utility CSS | No class names to invent; Tailwind says adding or removing a utility class only affects that element ✅[^tw-utility] | By Tailwind's own account the approach contradicts a lot of traditional best practices; the same page also shows `group-hover` (styling an element when a specific parent is hovered) and arbitrary variants (writing any selector directly in a class name, such as `[&>[data-active]+span]:text-blue-600`); for repeated class lists it lists strategies including loops, multi-cursor editing, components, template partials and custom CSS ✅[^tw-utility] |

## Takeaways
- Before adopting a library, write down who owns behaviour, look and source code; the layers the library leaves out are scheduled work.
- With unstyled primitives, style `:focus-visible`, check colour contrast and name every custom control: the library does not do these. [rule-candidate]
- Treat components copied in by a CLI as your own code: record local changes so that an update can be merged instead of overwritten.
- Do not switch the primitive library of a working application because the default for new projects changed.
- Pair Tailwind CSS with components (your own, primitives or open code); it styles elements and brings no behaviour.

## Verification status
- Verified: 61 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/ui-libraries/ui-libraries-deep-dive.md` — the deep dive this doc was distilled from (research run of 2026-12-16; its saved source pages are under `research/react/ui-libraries-2026-12-16/cache/`).
- [Introduction](https://ui.shadcn.com/docs) — shadcn/ui, living. Rank 1. Backs: the problem with traditional libraries, open code, schema and CLI, "not a component library". [^shadcn-intro]
- [Changelog](https://ui.shadcn.com/docs/changelog) — shadcn/ui, 2026. Rank 1. Backs: components installed from AI SDK Elements were copied into the project and keep working. [^shadcn-changelog]
- [July 2026 - Base UI as the Default](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default) — shadcn/ui, 2026. Rank 1. Backs: Base UI as default with Radix supported, `registry:base`, the migration skill, the maintainer's view on switching. [^shadcn-baseui]
- [Introduction (Radix Primitives)](https://www.radix-ui.com/primitives/docs/overview/introduction) — Radix, living. Rank 1. Backs: low-level library, unstyled, accessibility handled "where possible", base layer or incremental adoption, the `radix-ui` package. [^radix-intro]
- [About Base UI](https://base-ui.com/react/overview/about) — Base UI, living. Rank 1. Backs: unstyled and headless, control of the CSS layer, the accessibility warning. [^baseui-about]
- [Styling](https://base-ui.com/react/handbook/styling) — Base UI, living. Rank 1. Backs: `className`, data attributes and CSS variables; the worked example. [^baseui-styling]
- [Accessibility](https://base-ui.com/react/overview/accessibility) — Base UI, living. Rank 1. Backs: what Base UI handles and what the developer must add (focus indication, contrast, accessible names). [^baseui-a11y]
- [React Aria](https://react-spectrum.adobe.com/react-aria/index.html) — Adobe, living. Rank 1. Backs: over 50 style-free components, ARIA Authoring Practices, custom designs with any styling solution. [^react-aria]
- [Material UI - Overview](https://mui.com/material-ui/getting-started/) — MUI, living. Rank 1. Backs: Material Design implementation, production use out of the box, customization options. [^mui-overview]
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: the `@mui/material` package name. [^mui-nextjs]
- [Upgrade to v9](https://mui.com/material-ui/migration/upgrade-to-v9/) — MUI, living. Rank 1. Backs: accessibility updates in v9, removal of deprecated APIs, breaking changes. [^mui-v9]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: `@mantine/core` as the core components library. [^mantine-next]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: utility classes, variants, reuse through components, the stated benefits and the "contradicts traditional best practices" remark. [^tw-utility]
- [Blog](https://tailwindcss.com/blog) — Tailwind Labs, 2026. Rank 1. Backs: the Headless UI announcement. [^tw-blog]
- [Announcing v3](https://chakra-ui.com/blog/announcing-v3) — Chakra UI, 2024. Rank 1. Backs: Chakra v3 built from Ark UI, Panda CSS styling APIs and Park UI. [^chakra-v3]
- [Need easy way to update components · Discussion #790](https://github.com/shadcn-ui/ui/discussions/790) — shadcn/ui community, 2023–2026. Rank 6. Backs: users' reports about updating copied-in components. [^shadcn-790]

## Related
- `react/ui-libraries/styling-and-server-components.md` — where each family's CSS is made and what Server Components require.
- `react/ui-libraries/ui-libraries-compared.md` — the libraries side by side, with versions and stated rules.
- `react/ui-libraries/ui-libraries-deep-dive.md` — the full investigation, including five misconceptions with their harm.
- `javascript/browser/web-components.md` — shadow DOM and slots, the browser's own way to encapsulate a component's styles.
- `javascript/browser/forms-focus-and-selection.md` — the focus behaviour that primitives manage.
- `react-hook-form/` — form state for forms built from these components.
