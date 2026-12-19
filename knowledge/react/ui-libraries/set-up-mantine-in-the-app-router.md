---
schema: knowledge-doc/v1
type: how-to
topic: react/ui-libraries
status: verified
applies-to: ["Mantine 9.9.1", "Next.js 16 App Router (docs 16.5.2)", "React Server Components", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, @mantine/core and @mantine/hooks 9.9.1, Node.js 24.22.1 on Windows 11"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, ui-libraries, mantine, nextjs, app-router, postcss, server-components, setup]
derived-from: [react/ui-libraries/ui-libraries-deep-dive.md]
ranked-sources: true
---

# Setting up Mantine in the Next.js App Router

## Summary
**TL;DR:** Mantine's own Next.js guide (v9.9.1) sets the library up in the App Router in six steps: create the application, install `@mantine/core` and `@mantine/hooks`, install the PostCSS preset, write its config file, put the styles import, `ColorSchemeScript` and `MantineProvider` into `app/layout.tsx`, and start the development server ✅[^mantine-next]. You do not need to add `'use client'` to your pages, layouts or components for Mantine's sake, because the entry points of all `@mantine/*` packages already have it ✅[^mantine-next]; what the guide says cannot be used in a Server Component file is the dotted form of a compound component such as `Popover.Target` ✅[^mantine-next]. A lab run on these versions also got an error for the flat form when its child was bare text (see Verify) ✅[^lab].
**Use this when:** you add Mantine to a Next.js project that uses the App Router (the `app/` directory), or a Mantine component throws inside a Server Component file.
**Not this doc:** why Mantine's components run on the client although its styles are static CSS → `react/ui-libraries/styling-and-server-components.md`; Mantine's styling rules and version → `react/ui-libraries/ui-libraries-compared.md`.

## Goal & prerequisites
**End state:** a Next.js App Router application whose root layout imports Mantine's styles and wraps every page in `MantineProvider`, so that Mantine components can be imported in any page, layout or component.

**Terms:** the App Router is the Next.js routing system built on the `app/` directory, where files are Server Components (rendered on the server) unless marked with `'use client'`. PostCSS is a tool that transforms CSS files during the build, like a spell-checker pass that rewrites a text before printing; here it runs Mantine's preset over your CSS, and its concrete form is the file `postcss.config.cjs` from step 4.

**Prerequisites:**
- A package manager (the guide shows `yarn` and `npm`).
- A decision on packages. `@mantine/hooks` (hooks for state and UI management) and `@mantine/core` (the core components library) are the base; others such as `@mantine/form`, `@mantine/dates` and `@mantine/notifications` are optional ✅[^mantine-next].
- As a shortcut, Mantine offers templates that are already configured, with the PostCSS setup and `ColorSchemeScript` included, for example `next-app-template` (App Router, full setup) and `next-app-min-template` (App Router, minimal setup) ✅[^mantine-next]. The steps below are the manual route.

## Steps
All steps and file contents are from Mantine's guide ✅[^mantine-next]; the layout in step 5 is shortened (the guide's version also exports a `metadata` object).

1. Create the application by following the create-next-app guide:
   ```bash
   yarn create next-app --typescript
   ```
2. Install the Mantine packages you chose:
   ```bash
   yarn add @mantine/core @mantine/hooks
   ```
3. Install the PostCSS plugins and Mantine's preset as development dependencies:
   ```bash
   yarn add --dev postcss postcss-preset-mantine postcss-simple-vars
   ```
4. Create `postcss.config.cjs` at the root of the application:
   ```js
   module.exports = {
     plugins: {
       'postcss-preset-mantine': {},
       'postcss-simple-vars': {
         variables: {
           'mantine-breakpoint-xs': '36em',
           'mantine-breakpoint-sm': '48em',
           'mantine-breakpoint-md': '62em',
           'mantine-breakpoint-lg': '75em',
           'mantine-breakpoint-xl': '88em',
         },
       },
     },
   };
   ```
5. Add the styles import, `ColorSchemeScript` and `MantineProvider` to `app/layout.tsx`. Import the styles of every package you installed; all packages except `@mantine/hooks` require one:
   ```tsx
   import '@mantine/core/styles.css';

   import { ColorSchemeScript, MantineProvider, mantineHtmlProps } from '@mantine/core';

   export default function RootLayout({ children }: { children: React.ReactNode }) {
     return (
       <html lang="en" {...mantineHtmlProps}>
         <head>
           <ColorSchemeScript />
         </head>
         <body>
           <MantineProvider>{children}</MantineProvider>
         </body>
       </html>
     );
   }
   ```
6. Start the development server:
   ```bash
   npm run dev
   ```

## Verify
Mantine's guide ends the setup with "All set!" and gives no command output to compare against, so the check is the pair of examples it labels itself ✅[^mantine-next]. Each is followed by what this knowledge base's lab run of 2026-12-16 observed on `@mantine/core` 9.9.1, next 16.5.2 (Turbopack) and react 19.3.1 ✅[^lab]; the lab results are observations on these versions, not general rules.

1. In a page file without `'use client'` (a Server Component), render a popover with the flat component names and an element as the target's child. Expected result: the page renders.
   ```tsx
   import { Popover, PopoverDropdown, PopoverTarget } from '@mantine/core';

   export default function Page() {
     return (
       <Popover>
         <PopoverTarget>
           <button>Trigger</button>
         </PopoverTarget>
         <PopoverDropdown>Dropdown</PopoverDropdown>
       </Popover>
     );
   }
   ```
   The guide's own example passes bare text, `<PopoverTarget>Trigger</PopoverTarget>`, and marks it "No error" ✅[^mantine-next]. In the lab run that code returned HTTP 500 under `next dev` with `Error: Popover.Target component children should be an element or a component that accepts ref. Fragments, strings, numbers and other primitive values are not supported` ✅[^lab]. With a `<button>` element as the child, the page returned 200 under `next start` and its HTML contained the button ✅[^lab].
2. The same page written with `<Popover.Target>` and `<Popover.Dropdown>` is the guide's counter-example, marked "This will throw an error". That error is the documented behaviour of the dotted form, not a sign of a broken setup. In the lab run `next build` failed with exit code 1 while prerendering the page: `Error occurred prerendering page "/mantine-dot"`, then `Error: Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: undefined.` ✅[^lab]. Under `next dev` the request returned 500 with the same error, followed by "You likely forgot to export your component from the file it's defined in, or you might have mixed up default and named imports." ✅[^lab]. The message mentions neither Server Components nor compound components.

Also observed with the setup of steps 2 to 5: a Mantine `Button` on the home page rendered with the class `mantine-Button-root`, the root element was `<html lang="en" data-mantine-color-scheme="light">`, the page's stylesheet contained Mantine's rules, and no page file had `'use client'` ✅[^lab].

Not run in the lab: `yarn create next-app --typescript` and the `yarn add` commands (the lab app was written by hand and installed with npm). The bare-text page was checked under `next dev` only; the dotted page at build time and under `next dev`.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A page throws when it uses `Popover.Target` or another `Component.XXX` part. In the lab run the text was `Error: Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: undefined.`; `next build` failed with exit code 1 and `next dev` returned 500; the message does not mention Server Components ✅[^lab] | Compound components cannot be used in Server Components ✅[^mantine-next] | Use the `ComponentXXX` form (`PopoverTarget`), or add `'use client'` to the top of the file ✅[^mantine-next] |
| HTTP 500 with `Error: Popover.Target component children should be an element or a component that accepts ref. Fragments, strings, numbers and other primitive values are not supported` (lab run, `next dev`) ✅[^lab] | `PopoverTarget` was given bare text as its child ✅[^lab] | Give it an element child such as `<button>Trigger</button>`, which rendered in the lab run ✅[^lab] |
| The application has both `app/` and `pages/` and only one of them is set up | With both routers in one application, both `pages/_app.tsx` and `app/layout.tsx` need the setup ✅[^mantine-next] | Add the styles imports and `MantineProvider` to `pages/_app.tsx` as well, and a `pages/_document.tsx` with `ColorSchemeScript` ✅[^mantine-next] |
| You expected Mantine components to render on the server only | All Mantine components require context to support default props and the Styles API, so they render on both the server and the client ✅[^mantine-next] | None needed: this is how the library works; you do not need to add `'use client'` to your own pages, layouts or components for Mantine's sake (dotted compound components such as `Popover.Target` are the exception; see the first row above) ✅[^mantine-next] |
| Tree shaking (dropping unused exports from the bundle) does not happen with the App Router | It has to be enabled ✅[^mantine-next] | Set the experimental `optimizePackageImports: ['@mantine/core', '@mantine/hooks']` in `next.config.mjs` ✅[^mantine-next] |
| Another problem with the App Router or Server Components | — | Mantine points to its Help Center article covering the most common issues ✅[^mantine-next] |

## Takeaways
- Import a package's `styles.css` for every Mantine package except `@mantine/hooks`. [rule-candidate]
- Keep `MantineProvider` and `ColorSchemeScript` in the root layout; pages below need no `'use client'` for Mantine's sake.
- In Server Component files write compound parts in the flat form (`PopoverTarget`, not `Popover.Target`). [rule-candidate]

## Verification status
- Verified: 28 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/ui-libraries/ui-libraries-deep-dive.md` — the deep dive this doc was distilled from (research run of 2026-12-16; the saved copy of the guide is `research/react/ui-libraries-2026-12-16/cache/02663915f69b.txt`).
- `research/nextjs/lab-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run C; raw output in `out/C-mantine-render.txt`, `out/C-flat-form-text-child-error.txt` and `out/C-dot-form-error.txt`): `@mantine/core` and `@mantine/hooks` 9.9.1, next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11. It showed the setup of steps 2 to 5 rendering Mantine components, the flat form rendering with an element child and returning 500 with a bare-text child, and the dotted form failing `next build` and returning 500 under `next dev`, with the exact error texts. [^lab]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: every step, the templates, the Server Components statements, compound components, both routers, tree shaking. [^mantine-next]

## Related
- `react/ui-libraries/styling-and-server-components.md` — why context keeps a library's components on the client, and where `'use client'` goes.
- `react/ui-libraries/ui-libraries-compared.md` — Mantine next to the other libraries, with its styling rules.
- `nextjs/rendering-and-routing/` — layouts, pages and Server Components in the App Router.
- `react-hook-form/` — form state for forms built with these components.
