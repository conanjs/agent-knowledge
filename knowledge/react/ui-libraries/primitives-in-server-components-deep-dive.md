---
schema: deep-dive/v1
topic: react/ui-libraries
status: verified
applies-to: ["radix-ui 1.8.4 (@radix-ui/react-dialog 1.3.4, @radix-ui/react-slot 1.5.3)", "@base-ui/react 1.9.0", "react-aria-components 1.23.0", "@headlessui/react 2.2.10", "React Server Components (react.dev reference, living)", "Next.js App Router"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: react/ui-libraries/primitives-in-server-components.md, on: 2026-12-16 }
tags: [react, ui-libraries, server-components, use-client, client-only, radix-ui, base-ui, react-aria, headless-ui, asChild, render-prop, slot, hydration]
ranked-sources: true
---

# Headless UI primitives in React Server Components: where `'use client'` sits and what crosses the boundary

## Summary

**TL;DR:** React's reference says a library that ships its own `'use client'` markers can be used directly from Server Components ✅[^react-use-client]. The `radix-ui` 1.8.4 package.json lists `"@radix-ui/react-dialog": "1.3.4"` and `"@radix-ui/react-slot": "1.5.3"` among its dependencies ✅[^radix-pkg]. In the published files of Radix (`radix-ui` 1.8.4 with those two packages), Base UI 1.9.0 and Headless UI 2.2.10, the marker sits at the top of the component files read here (the Dialog files, and for Base UI also Button), while the root entry file has none; Radix's `@radix-ui/react-slot` 1.5.3 file has no directive either ✅[^radix-pkg][^radix-dialog][^baseui-dialogroot][^baseui-button][^hui-dialog][^radix-index][^baseui-index][^hui-index][^radix-slot]. React Aria Components 1.23.0 instead imports `client-only` in its root and `Button` entry files, and its own comment says this causes a build-time error when the package is imported from a React Server Component ✅[^rac-index][^rac-button-entry]. The slot props (`asChild`, `render`, `as`) need a custom component that forwards a ref (Radix recommends it always, though not every part needs it), and Radix and Base UI also need it to spread the props it receives ✅[^radix-composition][^baseui-composition][^hui-menu]; a function that is neither a Server Function nor exported from a client-marked module cannot be passed as a prop from a Server Component to a Client Component ✅[^react-use-client].
**Use this when:** you import a headless (unstyled) primitive library into a Next.js App Router page or layout that has no `'use client'`, decide whether you need your own `'use client'` wrapper file, or pass `asChild`, `render`, `as` or a render function from a Server Component.
**Depth:** the React rules that decide the answer; the first statement of each library's entry and component files at the stated versions; why the components are Client Components; how Radix `Slot` and the Base UI `render` prop treat their child; generated ids and server-side rendering (SSR); three misconceptions with their harm; what the saved pages do not show.

## 1. Mental model

**The problem.** In the App Router, a file without `'use client'` is a Server Component module. Importing a primitive such as `Dialog` there either works or fails the build, depending on the library.

**The thesis.** What decides the outcome is where the library puts its `'use client'` directive (or a `client-only` import). React's reference says that libraries updated for React Server Components "will already include 'use client' markers of their own, allowing you to use them directly from your Server Components" ✅[^react-use-client]. It also says that a library that has not been updated, or a component that needs props such as event handlers that can only be specified on the client, may need your own Client Component file in between ✅[^react-use-client].

**Analogy.** Think of a border with customs stamps. `'use client'` is a stamp on one crate (one module): the crate and everything packed in it go to the browser, and the server side may still hand over the sealed crate. Radix, Base UI and Headless UI stamp each component crate. React Aria Components instead locks the warehouse door with `client-only`: a Server Component module may not even open it.

**Concrete artifact.** The first line of `@radix-ui/react-dialog@1.3.4/dist/index.mjs` is `"use client";`, while the first statement of `radix-ui@1.8.4/dist/index.mjs` is an import of `@radix-ui/react-accessible-icon` with no directive above it ✅[^radix-dialog][^radix-index].

**Scope.** Four unstyled primitive libraries at the versions in `applies-to`, judged from their docs and from the published files listed in §5.1. The general Server and Client Component model is in `nextjs/rendering-and-routing/server-and-client-components.md`; library families and style registries are in `react/ui-libraries/styling-and-server-components.md`.

## 2. Concept architecture

Each library has four parts that matter here.

| Part | What it is |
|---|---|
| Root entry | The file a bare import such as `from "radix-ui"` resolves to, named by `package.json` `exports` |
| Component files | The files that define a component and its context; this is where a `'use client'` directive may sit |
| Composition prop | The prop that lets your element or component take the place of the part's default element |
| Id generation | How the component makes ids that match between the server HTML and the browser (hydration) |

**Root entries.**
- `radix-ui` 1.8.4 maps `"."` (`import`) to `./dist/index.mjs` and depends on `@radix-ui/react-dialog` 1.3.4 and `@radix-ui/react-slot` 1.5.3; that root file imports each primitive as a namespace from its own package, for example `import * as Dialog from "@radix-ui/react-dialog";` ✅[^radix-pkg][^radix-index].
- `@base-ui/react` 1.9.0 maps `"."` to `./index.mjs` and `"./dialog"` to `./dialog/index.mjs` ✅[^baseui-pkg]; the root file re-exports each component folder with `export * from` ✅[^baseui-index].
- `react-aria-components` 1.23.0 maps `"."` (`import`) to `./dist/exports/index.mjs` and lists `client-only` `^0.0.1` as a dependency ✅[^rac-pkg].
- `@headlessui/react` 2.2.10 maps `import` to `./dist/headlessui.esm.js`, a file that re-exports component files such as `./components/button/button.js` ✅[^hui-pkg][^hui-index].

**Composition props** (the "slot" each library offers):
- **Radix `asChild`.** Every Radix part that renders a DOM element accepts `asChild`; when it is `true`, Radix renders no default element and instead clones the part's child, passing it the props and behavior it needs ✅[^radix-composition].
- **Base UI `render`.** The `render` prop composes a Base UI part with your own React components, and it takes either a React element or a function ✅[^baseui-composition].
- **React Aria render props and `slot`.** `className` and `style` also accept functions that receive the component's states, render props may be used as children, and the `slot` prop tells apart several instances of the same component ✅[^ra-styling].
- **Headless UI `as`.** The `as` prop renders a component as a different element or as your own component, and each component exposes its state through render props ✅[^hui-menu].

## 3. How it works

### 3.1 How `'use client'` splits the module tree
1. `'use client'` introduces a server-client boundary in the module dependency tree, not the render tree: a component usage is a Client Component if its module has the directive or is a transitive dependency of a module that has it, and otherwise a Server Component ✅[^react-use-client].
2. When a server-evaluated module imports values from a `'use client'` module, the values must be a React component or a supported serializable prop value; any other use throws an exception ✅[^react-use-client].
3. A Client Component can render a Server Component passed to it as JSX; in React's example, the `Copyright` Server Component passed to `InspirationGenerator` as `children` is fully executed before `InspirationGenerator` starts rendering ✅[^react-use-client].

### 3.2 Why every primitive here is a Client Component
React lists the APIs that force a third-party component onto the client: `createContext`, React and React DOM Hooks except `use` and `useId`, `forwardRef`, `memo`, `startTransition`, and client APIs such as DOM insertion ✅[^react-use-client]. The component files use these APIs:
- the Radix Dialog file imports `createContextScope` from `@radix-ui/react-context` and calls `React.useState` ✅[^radix-dialog];
- the React Aria Components `Button` file creates its `ButtonContext` with `createContext` and imports `useRef` and `useEffect` ✅[^rac-button-private];
- the Headless UI Dialog file imports `createContext`, `useContext`, `useEffect` and `useReducer` from React, and `close-provider.js` builds a context with `createContext` ✅[^hui-dialog][^hui-close].

### 3.3 Where each library puts the boundary
Radix, Base UI and Headless UI put `'use client'` at the top of the component files read here (the Dialog files, Headless UI's `close-provider.js` and Base UI's Button; Radix's Slot, below, is the exception) and leave the root entry file without it ✅[^radix-dialog][^radix-index][^baseui-dialogroot][^baseui-button][^baseui-index][^hui-dialog][^hui-close][^hui-index]. Radix's Slot package (`@radix-ui/react-slot` 1.5.3) has none ✅[^radix-slot]. React Aria Components imports `client-only` in its root and `Button` entry files. The file-by-file evidence is the table in §5.1.

### 3.4 How the slot props treat their child
**Radix `Slot`** (`@radix-ui/react-slot` 1.5.3):
1. It passes `children` through `useUnwrappedLazy`, then, without a `Slottable`, uses the child only when `React.Children.count(children) === 1` and `React.isValidElement(children)` ✅[^radix-slot].
2. If no element was found and `children` is present (or is `0`), it throws, and the message depends on whether a `Slottable` was found: without one it is "failed to slot onto its children. Expected a single React element child or `Slottable`."; with one it is "failed to slot onto its `Slottable`. Expected `Slottable` to receive a single React element child." (each prefixed with the owner name) ✅[^radix-slot]

**Base UI `render`** (`@base-ui/react` 1.9.0, `internals/useRenderElement.mjs`):
1. A render element created in a Server Component reaches the client as a lazy wrapper with no `.props` or `.ref`, so Base UI unwraps it before reading them; the file labels this a workaround for a React issue ✅[^baseui-render].
2. If `render` is a function, Base UI calls it with `(props, state)`; if it is an element, Base UI merges props and clones the element. In development builds (`process.env.NODE_ENV !== 'production'`), an element that fails `React.isValidElement` throws "Base UI: The `render` prop was provided an invalid React element"; the file's comment notes that `React.cloneElement()` throws on such a value anyway ✅[^baseui-render].

### 3.5 Generated ids and SSR
- React Aria: with React 16 or 17, SSR apps must be wrapped in an `SSRProvider` so that generated ids match between client and server; with React 18 or newer it is not necessary, because React Aria uses `React.useId` internally ✅[^ra-ssrprovider].
- Radix: the Dialog file creates its default title and content ids with `useId()` imported from `@radix-ui/react-id` ✅[^radix-dialog].
- Headless UI: the Dialog file imports `useId` from its own `../../hooks/use-id.js` ✅[^hui-dialog].
- No saved Radix, Base UI or Headless UI page describes an `SSRProvider` equivalent or an id hydration rule.

## 4. Worked examples

These are the libraries' own documentation examples with the output each page states; no example was run for this doc.

### 4.1 Radix: a tooltip on a link, and two triggers on one button
Input: `<Tooltip.Trigger asChild><a href="https://www.radix-ui.com/">Radix UI</a></Tooltip.Trigger>`. Output: the trigger, a `button` by default, is the `<a>`. With your own component: `MyButton` written with `React.forwardRef` and `{...props}`, nested as `<Tooltip.Trigger asChild><Dialog.Trigger asChild><MyButton>Open dialog</MyButton></Dialog.Trigger></Tooltip.Trigger>` ✅[^radix-composition].

### 4.2 Base UI: what a merged `render` element gets
Input: `<Toolbar.Button className="toolbar-button" style={{ color: 'red', padding: 4 }} onClick={handleToolbarClick} ref={toolbarButtonRef} render={<Menu.Trigger className="menu-trigger" style={{ color: 'blue' }} onClick={handleMenuClick} ref={menuTriggerRef} />} />`. Output: one `<button>` with `className="menu-trigger toolbar-button"`, `style={{ color: 'blue', padding: 4 }}`, both click handlers starting with `handleMenuClick`, and both refs pointing to it ✅[^baseui-composition].

### 4.3 Headless UI: `as` with a custom component and with `Fragment`
- `<MenuButton as={MyCustomButton}>`, where `MyCustomButton` is written with `forwardRef` and passes `ref` and `{...props}` to a `<button>`; and `<MenuButton as={Fragment}><button>My account</button></MenuButton>`, which renders the child directly with no wrapper element. If a `MenuItem` had `as="div"` around an `<a>`, the props Headless UI provides would go to the `div`, and the link could no longer be followed with the keyboard ✅[^hui-menu].

### 4.4 React Aria: a function prop and a slot
`<ListBoxItem className={({isSelected}) => isSelected ? 'selected' : 'unselected'}>` picks the class from the item's state: the item gets `selected` when it is selected and `unselected` otherwise, and `<Button slot="increment">+</Button>` with `<Button slot="decrement">-</Button>` inside a `NumberField` are told apart by `slot` ✅[^ra-styling]. Both belong in a Client Component file, because the package is marked client-only and fails the build when imported from a Server Component ✅[^rac-index].

## 5. Reference & invariants

### 5.1 First statement of the entry and component files

Read on 2026-12-16 from the published files. "Directive" means `'use client'` (or `"use client"`) as the file's first statement.

| Package @ version | File | First statement | Directive? |
|---|---|---|---|
| `radix-ui@1.8.4` | `dist/index.mjs` (root) | `// src/index.ts`, then `import * as AccessibleIcon from "@radix-ui/react-accessible-icon";` ✅[^radix-index] | No |
| `@radix-ui/react-dialog@1.3.4` | `dist/index.mjs` | `"use client";` ✅[^radix-dialog] | Yes |
| `@radix-ui/react-slot@1.5.3` | `dist/index.mjs` | `var __defProp = Object.defineProperty;` ✅[^radix-slot] | No |
| `@base-ui/react@1.9.0` | `index.mjs` (root) | a `@base-ui/react v1.9.0` licence comment, then `export * from "./accordion/index.mjs";` ✅[^baseui-index] | No |
| `@base-ui/react@1.9.0` | `dialog/index.mjs` | `export * as Dialog from "./index.parts.mjs";` ✅[^baseui-dialog-index] | No |
| `@base-ui/react@1.9.0` | `dialog/root/DialogRoot.mjs` | `'use client';` ✅[^baseui-dialogroot] | Yes |
| `@base-ui/react@1.9.0` | `button/Button.mjs` | `'use client';` ✅[^baseui-button] | Yes |
| `react-aria-components@1.23.0` | `dist/exports/index.mjs` (root) | an import from `../private/Autocomplete.mjs`; the file also has `import "client-only";` ✅[^rac-index] | No; `client-only` |
| `react-aria-components@1.23.0` | `dist/exports/Button.mjs` | an import from `../private/Button.mjs`, then `import "client-only";` ✅[^rac-button-entry] | No; `client-only` |
| `@headlessui/react@2.2.10` | `dist/headlessui.esm.js` (root) | `export*from'./components/button/button.js';` ✅[^hui-index] | No |
| `@headlessui/react@2.2.10` | `dist/components/dialog/dialog.js` | `"use client";` ✅[^hui-dialog] | Yes |
| `@headlessui/react@2.2.10` | `dist/internal/close-provider.js` | `"use client";` ✅[^hui-close] | Yes |

Only these files were read: a component file not in the table (for example Radix Tooltip or Headless UI Menu) is not shown here to carry the directive.

### 5.2 React rules
- `'use client'` must be at the very beginning of a file, above any imports or other code (comments are OK), in single or double quotes, not backticks ✅[^react-use-client].
- Prop values passed from a Server Component to a Client Component must be serializable ✅[^react-use-client]. Supported include primitives, plain objects, arrays, Server Functions, Client or Server Component elements (JSX) and Promises; not supported are functions that are not exported from client-marked modules or marked with `'use server'`, classes, and instances of any class other than the listed built-ins ✅[^react-use-client].

### 5.3 Library rules
- **React Aria Components 1.23.0:** the root and `Button` entry files carry the comment "Mark as a client only package. This will cause a build time error if you try to import it from a React Server Component in a framework like Next.js." ✅[^rac-index][^rac-button-entry] Import it only from Client Component modules.
- **Radix `asChild`:** your component must spread props onto the underlying DOM node, because if it does not support the props Radix passes, it will break; it must also forward a ref, because Radix sometimes attaches one (for example to measure size); Radix recommends always doing it, though not every part needs it ✅[^radix-composition]. When you change the element type, keeping it accessible is your responsibility: `Tooltip.Trigger` must be a focusable element that responds to pointer and keyboard events ✅[^radix-composition].
- **Base UI `render`:** the custom component must forward the ref and spread all received props on its underlying DOM node ✅[^baseui-composition]. A `render` element must pass `React.isValidElement`, because it is cloned with props to replace the default element ✅[^baseui-render].
- **Base UI merge rules:** class names are combined starting with the render element's; style objects are merged and the render element's values win; for other attributes set on both, such as `id` or `title`, the render element's value wins; component props like `disabled` are read by each part separately; the `render` prop keeps all refs, while `mergeProps` keeps only the rightmost ✅[^baseui-composition].
- **Headless UI `as`:** custom components must forward refs so Headless UI can wire things up, and `Menu` and `MenuItem` render no element by default, rendering their children directly ✅[^hui-menu].
- **React Aria `SSRProvider`:** required around the app only for SSR with React 16 or 17, imported from `@react-aria/ssr`; with React 18 or newer it is not necessary and can be removed ✅[^ra-ssrprovider].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "headless primitives cannot be used from a Server Component file at all"
**Wrong for three of the four libraries.** React says a library that includes its own `'use client'` markers can be used directly from Server Components ✅[^react-use-client], and Radix (`@radix-ui/react-dialog` 1.3.4), Base UI 1.9.0 and Headless UI 2.2.10 ship such markers in their component files (§5.1). **Right for React Aria Components 1.23.0**, whose root and `Button` entry files import `client-only` and say this causes a build-time error from a React Server Component ✅[^rac-index][^rac-button-entry].
**Harm of acting on it.** A Headless UI user who wrapped everything that used `Tab` in one big Client Component reported that, because it is hard to pass several Server Components through its props, all child components inside it became Client Components too ✅[^hui-2021]. **Instead:** import the Radix, Base UI and Headless UI parts whose files carry the directive (the Dialog parts in §5.1) straight into the Server Component; Radix's `Slot` package was not shown to carry it. Import React Aria Components only from a `'use client'` file.
**Limit of this evidence.** No saved page shows a Next.js build that imports these three root entries from a Server Component; the conclusion combines React's rule with the files read in §5.1.
**Lab observation since** (next 16.5.2: the Radix, Base UI and Headless UI pages built and answered HTTP 200, the React Aria Components page failed `next build`): see [primitives-in-server-components.md](primitives-in-server-components.md), Edge cases, and `research/nextjs/lab-gaps-2026-12-16/README.md`, run D.

### 6.2 Misconception: "wrapping every primitive in my own `'use client'` file is required"
**Wrong in general.** A library with its own markers needs no wrapping boundary; your own Client Component file may be needed when a component needs props, such as event handlers, that can only be specified on the client ✅[^react-use-client], and for React Aria Components (§6.1).
**Harm of acting on it.** Wrapping can push more of the page to the client: the Headless UI reporter wrote that wrapping everything that used `Tab` in one client component "can result to a big client component", because it is hard to pass several Server Components through the client component's props, which made all child components inside it Client Components too ✅[^hui-2021]. This is one report, not a general rule: a Server Component passed to a Client Component as JSX, such as `children`, stays a Server Component; in React's example, the `Copyright` Server Component is fully executed before `InspirationGenerator` starts rendering ✅[^react-use-client] (§3.1 step 3). **Instead:** keep your own `'use client'` files for the parts that pass event handlers or functions.
**Older advice that lost (Rank 6 against Rank 1).**
- Radix, 2023: a community answer said to "create a wrapper around your components and put 'use client' on top", after benoitgrelard wrote on 24 April 2023 that they "may eventually do this". It held then; at `@radix-ui/react-dialog` 1.3.4 the file starts with `"use client";` ✅[^radix-2104][^radix-dialog].
- Headless UI, November 2022: a contributor wrote that "as of 1.7.4, @headlessui/react was marked as a client-side-only package", and advised using it only in components that have `"use client"` ✅[^hui-2021]. At 2.2.10 the Dialog and close-provider files start with `"use client";` ✅[^hui-dialog][^hui-close].

### 6.3 Misconception: "`asChild` / `render` props work across the server-client boundary with any child"
**Wrong.**
- Radix `Slot` throws when it has children but no single React element child (or a `Slottable` that resolves to one) ✅[^radix-slot], and the child component must spread props, or "it will break"; it must forward a ref where Radix attaches one, which Radix says is not necessary for all parts but recommends always ✅[^radix-composition].
- Base UI throws on a `render` value that is neither a function nor a valid React element, and the custom component must forward the ref and spread the props ✅[^baseui-render][^baseui-composition].
- A render function cannot come from a Server Component file: functions that are not Server Functions or exported from client-marked modules are not supported as props from a Server Component to a Client Component ✅[^react-use-client]. A Member of the adobe/react-spectrum repository gave this reason for a build failure: `composeRenderProps` returns a function, "so it cannot be passed to a client component (props must be serializable)" ✅[^rs-5876].

**Harm of acting on it.** In February 2026 a Base UI user who used `render` in Next.js without `'use client'` got "Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: undefined." A contributor asked whether an install of `https://pkg.pr.new/mui/base-ui/@base-ui/react@3856` fixes it, naming PR #3856; the user said it did, but used a custom `Link` component instead of `Button` with render props for now ✅[^baseui-4045]. The 1.9.0 code unwraps the lazy wrapper a Server Component render element arrives in ✅[^baseui-render]; whether that is the PR #3856 change, and which release first shipped it, is not shown.
**Instead:** from a Server Component file, pass only the element form (`asChild` with exactly one element child, `render={<h2 />}`), never a function. A custom child written with `forwardRef`, as the Radix and Headless UI examples are, uses `forwardRef`, which React lists among the APIs that make a third-party component run on the client ✅[^react-use-client], so define such components, render functions and event handlers in a `'use client'` file.

### 6.4 React Aria: why the whole package is client-only (trade-off)
- devongovett, shown as a Member of the adobe/react-spectrum repository, wrote in February 2024 that all React Spectrum components are Client Components because they consume contexts, and that Client Components are still rendered on the server via SSR to HTML and then hydrate on the client. He added that the way the components are bundled means `client-only` cannot be added to some components but not others ✅[^rs-5876].
- The cost: a user reported being "forced to wrap any and all spectrum components" in their own `'use client'` component, and another noted that one may want to leave `DialogTrigger` and `Button` directly in Server Components. The build error in the report (version v1.1.0) was "'client-only' cannot be imported from a Server Component module. It should only be used from a Client Component." ✅[^rs-5876]

### 6.5 Build tools that drop `'use client'`
In the 2023 Radix discussion a user suggested that maybe some bundlers or tools strip out the `"use client"` convention, and a comment on the Headless UI issue quotes the Next.js docs of the time saying some bundlers might strip out `"use client"` directives ✅[^radix-2104][^hui-2021]. If a primitive that ships the directive still fails in a Server Component, check whether your build keeps it.

## References

- ['use client' directive](https://react.dev/reference/rsc/use-client) — React team, living. Rank 1. Backs: Summary, §1, §3.1, §3.2, §5.2, §6.1–§6.3. [^react-use-client]
- [Composition (Radix Primitives)](https://www.radix-ui.com/primitives/docs/guides/composition) — Radix, living. Rank 1. Backs: Summary, §2, §4.1, §5.3, §6.3. [^radix-composition]
- [Composition (Base UI)](https://base-ui.com/react/handbook/composition) — Base UI, living. Rank 1. Backs: Summary, §2, §4.2, §5.3, §6.3. [^baseui-composition]
- [SSRProvider (React Aria)](https://react-spectrum.adobe.com/react-aria/SSRProvider.html) — Adobe, living. Rank 1. Backs: §3.5, §5.3. [^ra-ssrprovider]
- [Styling (React Aria)](https://react-spectrum.adobe.com/react-aria/styling.html) — Adobe, living. Rank 1. Backs: §2, §4.4. [^ra-styling]
- [Menu (Headless UI)](https://headlessui.com/react/menu) — Tailwind Labs, living. Rank 1. Backs: Summary, §2, §4.3, §5.3. [^hui-menu]
- [radix-ui@1.8.4 package.json](https://unpkg.com/radix-ui@1.8.4/package.json) — Radix, npm package file, fetched 2026. Rank 1. Backs: Summary, §2 exports and dependencies. [^radix-pkg]
- [radix-ui@1.8.4 dist/index.mjs](https://unpkg.com/radix-ui@1.8.4/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: Summary, §1, §2, §5.1. [^radix-index]
- [@radix-ui/react-dialog@1.3.4 dist/index.mjs](https://unpkg.com/@radix-ui/react-dialog@1.3.4/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: Summary, §1, §3.2, §3.5, §5.1, §6.2. [^radix-dialog]
- [@radix-ui/react-slot@1.5.3 dist/index.mjs](https://unpkg.com/@radix-ui/react-slot@1.5.3/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: §3.4, §5.1, §6.3. [^radix-slot]
- [@base-ui/react@1.9.0 package.json](https://unpkg.com/@base-ui/react@1.9.0/package.json) — Base UI, npm package file, fetched 2026. Rank 1. Backs: §2 exports. [^baseui-pkg]
- [@base-ui/react@1.9.0 index.mjs](https://unpkg.com/@base-ui/react@1.9.0/index.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, §2, §5.1. [^baseui-index]
- [@base-ui/react@1.9.0 dialog/index.mjs](https://unpkg.com/@base-ui/react@1.9.0/dialog/index.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: §5.1. [^baseui-dialog-index]
- [@base-ui/react@1.9.0 dialog/root/DialogRoot.mjs](https://unpkg.com/@base-ui/react@1.9.0/dialog/root/DialogRoot.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, §5.1. [^baseui-dialogroot]
- [@base-ui/react@1.9.0 button/Button.mjs](https://unpkg.com/@base-ui/react@1.9.0/button/Button.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: §5.1. [^baseui-button]
- [@base-ui/react@1.9.0 internals/useRenderElement.mjs](https://unpkg.com/@base-ui/react@1.9.0/internals/useRenderElement.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: §3.4, §5.3, §6.3. [^baseui-render]
- [react-aria-components@1.23.0 package.json](https://unpkg.com/react-aria-components@1.23.0/package.json) — Adobe, npm package file, fetched 2026. Rank 1. Backs: §2 exports, `client-only` dependency. [^rac-pkg]
- [react-aria-components@1.23.0 dist/exports/index.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/exports/index.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: Summary, §4.4, §5.1, §5.3, §6.1. [^rac-index]
- [react-aria-components@1.23.0 dist/exports/Button.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/exports/Button.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: §5.1, §5.3. [^rac-button-entry]
- [react-aria-components@1.23.0 dist/private/Button.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/private/Button.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: §3.2. [^rac-button-private]
- [@headlessui/react@2.2.10 package.json](https://unpkg.com/@headlessui/react@2.2.10/package.json) — Tailwind Labs, npm package file, fetched 2026. Rank 1. Backs: §2 exports. [^hui-pkg]
- [@headlessui/react@2.2.10 dist/headlessui.esm.js](https://unpkg.com/@headlessui/react@2.2.10/dist/headlessui.esm.js) — Tailwind Labs, npm package file, fetched 2026. Rank 1. Backs: Summary, §2, §5.1. [^hui-index]
- [@headlessui/react@2.2.10 dist/components/dialog/dialog.js](https://unpkg.com/@headlessui/react@2.2.10/dist/components/dialog/dialog.js) — Tailwind Labs, npm package file, fetched 2026. Rank 1. Backs: Summary, §3.2, §3.5, §5.1, §6.2. [^hui-dialog]
- [@headlessui/react@2.2.10 dist/internal/close-provider.js](https://unpkg.com/@headlessui/react@2.2.10/dist/internal/close-provider.js) — Tailwind Labs, npm package file, fetched 2026. Rank 1. Backs: §3.2, §5.1, §6.2. [^hui-close]
- [Client-only breaks Next.js build · Issue #5876](https://github.com/adobe/react-spectrum/issues/5876) — adobe/react-spectrum issue and comments, 2024. Rank 6. Backs: §6.3, §6.4. [^rs-5876]
- [How do you use render props in Next.js? · Issue #4045](https://github.com/mui/base-ui/issues/4045) — mui/base-ui issue and comments, 2026. Rank 6. Backs: §6.3. [^baseui-4045]
- [Support react server components · Discussion #2104](https://github.com/radix-ui/primitives/discussions/2104) — radix-ui/primitives discussion, 2023. Rank 6. Backs: §6.2, §6.5. [^radix-2104]
- [Can not import and use Tab component within React Server Component on Next.js 13 · Issue #2021](https://github.com/tailwindlabs/headlessui/issues/2021) — tailwindlabs/headlessui issue and comments, 2022–2023. Rank 6. Backs: §6.1, §6.2, §6.5. [^hui-2021]

## Related

- `nextjs/rendering-and-routing/server-and-client-components.md` — the general Server and Client Component model, composition through `children`, context providers, third-party components without `'use client'`.
- `react/ui-libraries/styling-and-server-components.md` — style registries, `'use client'` placement for styled libraries, compound components.
- `react/ui-libraries/ui-libraries-compared.md` — package names and versions; its Server Components row for these four libraries is the gap this doc fills.
- `react/ui-libraries/ui-library-families.md`, `react/ui-libraries/ui-libraries-deep-dive.md` — the four library families and the earlier deep dive.
- `react/ui-libraries/primitives-in-server-components.md` — the concept doc synthesized from the verified claims of this deep dive.
