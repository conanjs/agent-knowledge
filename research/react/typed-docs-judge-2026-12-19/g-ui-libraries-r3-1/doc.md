# Joined judge input: 2 typed docs of knowledge/react/ (round 3)

This file joins 2 `knowledge-doc/v1` docs so that one judge can check the added claims left unsampled by rounds 1 and 2 (round 3); each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. `claims.json` lists the claims to ground, each with its doc.


## [D1] Setting up Mantine in the Next.js App Router
Doc D1: `knowledge/react/ui-libraries/set-up-mantine-in-the-app-router.md` · type: how-to · status: verified · applies-to: ["Mantine 9.9.1", "Next.js 16 App Router (docs 16.5.2)", "React Server Components", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, @mantine/core and @mantine/hooks 9.9.1, Node.js 24.22.1 on Windows 11"]

## [D1] Summary
**TL;DR:** Mantine's own Next.js guide (v9.9.1) sets the library up in the App Router in six steps: create the application, install `@mantine/core` and `@mantine/hooks`, install the PostCSS preset, write its config file, put the styles import, `ColorSchemeScript` and `MantineProvider` into `app/layout.tsx`, and start the development server ✅[^D1-mantine-next]. No `'use client'` is needed in your own files, because the entry points of all `@mantine/*` packages already have it ✅[^D1-mantine-next]; what the guide says cannot be used in a Server Component file is the dotted form of a compound component such as `Popover.Target` ✅[^D1-mantine-next]. A lab run on these versions also got an error for the flat form when its child was bare text (see Verify) ✅[^D1-lab].
**Use this when:** you add Mantine to a Next.js project that uses the App Router (the `app/` directory), or a Mantine component throws inside a Server Component file.
**Not this doc:** why Mantine's components run on the client although its styles are static CSS → `react/ui-libraries/styling-and-server-components.md`; Mantine's styling rules and version → `react/ui-libraries/ui-libraries-compared.md`.

## [D1] Goal & prerequisites
**End state:** a Next.js App Router application whose root layout imports Mantine's styles and wraps every page in `MantineProvider`, so that Mantine components can be imported in any page, layout or component.

**Terms:** the App Router is the Next.js routing system built on the `app/` directory, where files are Server Components (rendered on the server) unless marked with `'use client'`. PostCSS is a tool that transforms CSS files during the build, like a spell-checker pass that rewrites a text before printing; here it runs Mantine's preset over your CSS, and its concrete form is the file `postcss.config.cjs` from step 4.

**Prerequisites:**
- A package manager (the guide shows `yarn` and `npm`).
- A decision on packages. `@mantine/hooks` (hooks for state and UI management) and `@mantine/core` (the core components library) are the base; others such as `@mantine/form`, `@mantine/dates` and `@mantine/notifications` are optional ✅[^D1-mantine-next].
- As a shortcut, Mantine offers templates that are already configured, with the PostCSS setup and `ColorSchemeScript` included, for example `next-app-template` (App Router, full setup) and `next-app-min-template` (App Router, minimal setup) ✅[^D1-mantine-next]. The steps below are the manual route.

## [D1] Steps
All steps and file contents are from Mantine's guide ✅[^D1-mantine-next]; the layout in step 5 is shortened (the guide's version also exports a `metadata` object).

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

## [D1] Verify
Mantine's guide ends the setup with "All set!" and gives no command output to compare against, so the check is the pair of examples it labels itself ✅[^D1-mantine-next]. Each is followed by what this knowledge base's lab run of 2026-12-16 observed on `@mantine/core` 9.9.1, next 16.5.2 (Turbopack) and react 19.3.1 ✅[^D1-lab]; the lab results are observations on these versions, not general rules.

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
   The guide's own example passes bare text, `<PopoverTarget>Trigger</PopoverTarget>`, and marks it "No error" ✅[^D1-mantine-next]. In the lab run that code returned HTTP 500 under `next dev` with `Error: Popover.Target component children should be an element or a component that accepts ref. Fragments, strings, numbers and other primitive values are not supported` ✅[^D1-lab]. With a `<button>` element as the child, the page returned 200 under `next start` and its HTML contained the button ✅[^D1-lab].
2. The same page written with `<Popover.Target>` and `<Popover.Dropdown>` is the guide's counter-example, marked "This will throw an error". That error is the documented behaviour of the dotted form, not a sign of a broken setup. In the lab run `next build` failed with exit code 1 while prerendering the page: `Error occurred prerendering page "/mantine-dot"`, then `Error: Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: undefined.` ✅[^D1-lab]. Under `next dev` the request returned 500 with the same error, followed by "You likely forgot to export your component from the file it's defined in, or you might have mixed up default and named imports." ✅[^D1-lab]. The message mentions neither Server Components nor compound components.

Also observed with the setup of steps 2 to 5: a Mantine `Button` on the home page rendered with the class `mantine-Button-root`, the root element was `<html lang="en" data-mantine-color-scheme="light">`, the page's stylesheet contained Mantine's rules, and no page file had `'use client'` ✅[^D1-lab].

Not run in the lab: `yarn create next-app --typescript` and the `yarn add` commands (the lab app was written by hand and installed with npm). The bare-text page was checked under `next dev` only; the dotted page at build time and under `next dev`.

## [D1] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A page throws when it uses `Popover.Target` or another `Component.XXX` part. In the lab run the text was `Error: Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: undefined.`; `next build` failed with exit code 1 and `next dev` returned 500; the message does not mention Server Components ✅[^D1-lab] | Compound components cannot be used in Server Components ✅[^D1-mantine-next] | Use the `ComponentXXX` form (`PopoverTarget`), or add `'use client'` to the top of the file ✅[^D1-mantine-next] |
| HTTP 500 with `Error: Popover.Target component children should be an element or a component that accepts ref. Fragments, strings, numbers and other primitive values are not supported` (lab run, `next dev`) ✅[^D1-lab] | `PopoverTarget` was given bare text as its child ✅[^D1-lab] | Give it an element child such as `<button>Trigger</button>`, which rendered in the lab run ✅[^D1-lab] |
| The application has both `app/` and `pages/` and only one of them is set up | With both routers in one application, both `pages/_app.tsx` and `app/layout.tsx` need the setup ✅[^D1-mantine-next] | Add the styles imports and `MantineProvider` to `pages/_app.tsx` as well, and a `pages/_document.tsx` with `ColorSchemeScript` ✅[^D1-mantine-next] |
| You expected Mantine components to render on the server only | All Mantine components require context to support default props and the Styles API, so they render on both the server and the client ✅[^D1-mantine-next] | None needed: this is how the library works; you also do not add `'use client'` to your own files for it ✅[^D1-mantine-next] |
| Tree shaking (dropping unused exports from the bundle) does not happen with the App Router | It has to be enabled ✅[^D1-mantine-next] | Set the experimental `optimizePackageImports: ['@mantine/core', '@mantine/hooks']` in `next.config.mjs` ✅[^D1-mantine-next] |
| Another problem with the App Router or Server Components | — | Mantine points to its Help Center article covering the most common issues ✅[^D1-mantine-next] |

## [D1] Takeaways
- Import a package's `styles.css` for every Mantine package except `@mantine/hooks`. [rule-candidate]
- Keep `MantineProvider` and `ColorSchemeScript` in the root layout; pages below need no `'use client'` for Mantine's sake.
- In Server Component files write compound parts in the flat form (`PopoverTarget`, not `Popover.Target`). [rule-candidate]

## [D1] Verification status
- Verified: 28 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] UI library styling and React Server Components
Doc D2: `knowledge/react/ui-libraries/styling-and-server-components.md` · type: concept · status: verified · applies-to: ["@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"]

## [D2] Summary
**TL;DR:** A UI library either generates its CSS while the application runs (runtime CSS-in-JS, for example Emotion, which Material UI uses by default ✅[^D2-mui-sc]) or has it ready before the application runs: CSS files that the library ships and the app imports ✅[^D2-mantine-next], Tailwind's utilities, generated when the CSS is compiled ✅[^D2-tw-utility], or build-time CSS-in-JS such as Pigment CSS ✅[^D2-mui-pigment]. Runtime engines lean on React context, which Server Components do not have ✅[^D2-mui-pigment], so in the Next.js App Router their components run as Client Components and a style registry collects the CSS of each server render and puts it into the HTML ✅[^D2-next-cssinjs]. Static CSS needs no registry, but a library can still need Client Components for another reason: Mantine ships CSS files and still cannot be used as Server Components, because its components need context ✅[^D2-mantine-next].
**Use this when:** you wire a UI library into the Next.js App Router, decide where a `'use client'` directive goes, see unstyled HTML flash on first load, or get an error from a library component used inside a Server Component.
**Not this doc:** which family a library belongs to and who owns accessibility → `react/ui-libraries/ui-library-families.md`; versions, packages and upgrade rules → `react/ui-libraries/ui-libraries-compared.md`; the general rule for placing `'use client'` (rule `JB-F9`) → `javascript/best-practices/browser-component-frameworks.md`.

## [D2] Problem
React Server Components (RSC) are components rendered on the server; Client Components are rendered on the client, and event handlers such as `onClick` can only be defined in Client Components ✅[^D2-react-use-client]. Many UI libraries were designed before that split. Their styling engine reads a theme from React context, and MUI's own account is that the "traditional" CSS-in-JS solutions cannot come along to Server Components because the React context API only works with client-side components ✅[^D2-mui-pigment].

The symptoms are concrete: a library component that throws when a Server Component file uses it ✅[^D2-mantine-next], an error about passing functions to Client Components ✅[^D2-mui-nextjs], or styles that land in `<body>` instead of `<head>` ✅[^D2-mui-nextjs]. Each has a known cause once you know where the library makes its CSS and why it needs the client.

## [D2] Mental model
"CSS-in-JS" means writing styles in JavaScript next to the component instead of in a `.css` file. The question that matters is *when* those styles become real CSS.

**Analogy:** painting furniture that is delivered room by room.
- **Runtime CSS-in-JS** is a painter who mixes each colour on site while the furniture is carried in. The painter needs the house's shared colour chart (the theme in React context), which only exists inside the house (the client side of the application).
- **A style registry** is the delivery clerk's list: for every room's worth of furniture sent from the warehouse (a chunk of server-rendered HTML), the clerk notes which colours were mixed and sends those tins ahead, so nothing arrives unpainted.
- **Static or build-time CSS** is paint mixed at the factory. The tins (a CSS file) ship with the order, and nobody mixes anything on site.

**Artifact:** the two ends of the range, both from the projects' pages. A registry for a runtime engine, shortened from the Next.js guide:
```tsx
'use client'
// lib/registry.tsx
export default function StyledComponentsRegistry({ children }: { children: React.ReactNode }) {
  const [sheet] = useState(() => new ServerStyleSheet())
  useServerInsertedHTML(() => {
    const styles = sheet.getStyleElement()   // the rules collected in this render
    sheet.instance.clearTag()
    return <>{styles}</>                      // injected ahead of the content that uses them
  })
  if (typeof window !== 'undefined') return <>{children}</>
  return <StyleSheetManager sheet={sheet.instance}>{children}</StyleSheetManager>
}
```
And what Tailwind compiles the class `hover:bg-sky-700` to, with no code left to run:
```css
.hover\:bg-sky-700 { &:hover { background-color: var(--color-sky-700); } }
```

## [D2] How it works
Three actors take part:
- **The styling engine** — its job: turn the library's style definitions into CSS rules, via a runtime API such as `styled()` or a build step.
- **React and Next.js on the server** — their job: render Server Components and stream HTML, via the App Router and the `useServerInsertedHTML` hook.
- **Your module graph** — its job: decide which code is client code, via the `'use client'` directive.

1. **Where the CSS is made.**
   - *At run time.* Material UI uses Emotion by default to generate CSS styles, and all its components rely on the `styled()` API to inject CSS into the page ✅[^D2-mui-sc]. Chakra UI v3 also kept Emotion, which its announcement calls runtime CSS-in-JS ✅[^D2-chakra-v3].
   - *At build time, from JavaScript.* Pigment CSS, MUI's zero-runtime CSS-in-JS library, generates colocated styles (styles written beside the component) to their own CSS files at build time ✅[^D2-mui-pigment]. "Zero-runtime" is literal: it has no access to the end user's browser JavaScript runtime, so it does all its processing at build time and pre-generates CSS that becomes part of the output bundle ✅[^D2-mui-pigment].
   - *At build time, from class names.* Tailwind generates the CSS needed based on the classes you are actually using when you compile your CSS, by scanning the project's files for any symbol that looks like a class name, and compiles the result into one stylesheet ✅[^D2-tw-utility]. Tailwind CSS v4.0 finds those files by automatic content detection, ignoring anything in `.gitignore`, and makes all design tokens available as CSS variables by default ✅[^D2-tw-v4].
   - *As shipped CSS files.* Every Mantine package except `@mantine/hooks` requires a styles import, for example `@mantine/core/styles.css` ✅[^D2-mantine-next].
2. **Why a runtime engine needs Client Components.** Emotion relies heavily on `React.useContext` for theming, and MUI calls having to let go of that API in Server Components a major blocker for that generation of style engines ✅[^D2-mui-pigment]. Using context with Server Components is unsupported ✅[^D2-vercel-mistakes]. So the components that carry such styles run on the client side of the boundary.
3. **Context is the constraint, not CSS generation.** All Mantine components require context to support default props and the Styles API, so they cannot be used as Server Components and render on both the server and the client ✅[^D2-mantine-next]. The entry points of all `@mantine/*` packages already have the `'use client'` directive, so you do not add it to your own pages, layouts and components ✅[^D2-mantine-next].
4. **The style registry.** Next.js states that using CSS-in-JS with Server Components and streaming requires library authors to support the latest version of React, including concurrent rendering, and describes the setup as a three-step opt-in ✅[^D2-next-cssinjs]:
   1. a style registry collects all CSS rules in a render;
   2. the `useServerInsertedHTML` hook injects the rules before any content that might use them;
   3. a Client Component wraps the app with the registry during the initial server-side rendering (SSR).

   With the registry in place the CSS rules are part of the server-rendered HTML, which prevents a flash of unstyled content (FOUC) on page load ✅[^D2-next-cssinjs]. In the guide's styled-components example, styles from each chunk are collected and appended to the existing styles during streaming, and after client-side hydration the library takes over and injects any further dynamic styles ✅[^D2-next-cssinjs]. The registry is a Client Component at the top of the tree on purpose: Next.js says this avoids re-generating styles on subsequent server renders and prevents them from being sent in the Server Component payload ✅[^D2-next-cssinjs].
5. **A library's own registry.** Material UI ships this as `AppRouterCacheProvider`, which collects the CSS generated by MUI System on the server while Next.js streams chunks of the HTML page to the client; it is not required, but recommended so that the styles are appended to `<head>` instead of rendering in `<body>` ✅[^D2-mui-nextjs].
6. **Where `'use client'` goes.** The directive marks a module and its transitive dependencies as client code, and all code in that client module sub-tree is sent to and run by the client ✅[^D2-react-use-client]. It must be at the very beginning of the file, above any imports or other code (comments are OK), written with single or double quotes, not backticks ✅[^D2-react-use-client]. Three consequences for UI libraries:
   - A library that has been updated for Server Components already includes `'use client'` markers of its own and can be used directly from Server Components; for one that has not, or for a component that needs props such as event handlers, React says you may need to add your own Client Component file in between ✅[^D2-react-use-client].
   - Props passed from a Server Component to a Client Component must be serializable, and functions that are not exported from client-marked modules or marked with `'use server'` are not supported ✅[^D2-react-use-client].
   - A provider (theme, registry) goes into its own Client Component that takes `children` as a prop and renders them, which lets Server and Client Components interleave below it ✅[^D2-vercel-mistakes].
7. **Compound components.** A compound component is a part reached through a property of its parent, such as `Popover.Target`. Mantine states that compound components cannot be used in Server Components; use the `ComponentXXX` form (`PopoverTarget`) instead, or add `'use client'` to the top of the file ✅[^D2-mantine-next].

## [D2] Worked example
A procedure, not a run: Material UI 9.6.0 in a Next.js App Router project, following Material UI's Next.js integration page ✅[^D2-mui-nextjs] (the build and its output were not run for this doc):

1. With `@mui/material` and `next` already installed, add the integration packages:
   ```bash
   npm install @mui/material-nextjs @emotion/cache
   ```
2. In `app/layout.tsx`, wrap everything under `<body>` with the provider. The page's layout file carries no `'use client'` directive:
   ```tsx
   import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
   // or `v1X-appRouter` if you are using Next.js v1X

   export default function RootLayout(props) {
     return (
       <html lang="en">
         <body>
           <AppRouterCacheProvider>{props.children}</AppRouterCacheProvider>
         </body>
       </html>
     );
   }
   ```
3. Only for a custom font other than Roboto: create `src/theme.ts` with the `'use client'` directive, set `typography.fontFamily` to the font's CSS variable (`'var(--font-inter)'`), and render `<ThemeProvider theme={theme}>` inside the cache provider ✅[^D2-mui-nextjs].
4. Only when a styling solution other than Emotion customizes the components (CSS Modules, Tailwind CSS, plain CSS): pass `options={{ enableCssLayer: true }}`. Material UI's styles are then wrapped in a CSS `@layer mui` rule, which is overridden by anonymous-layer styles: CSS Modules, Tailwind CSS, or plain CSS that does not use `@layer` ✅[^D2-mui-nextjs].
5. For a page whose controls read the URL (`useSearchParams()` for filters, tabs, pagination): keep `page.tsx` a Server Component when possible and wrap only the client subtree that calls `useSearchParams` in `<Suspense>` ✅[^D2-mui-nextjs].

Result, as the page states it: during a server render the provider collects the CSS that MUI System generates while the HTML streams, and the styles are appended to `<head>` ✅[^D2-mui-nextjs].

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
| `<Popover.Target>` in a file without `'use client'` | Mantine's example of it is marked "This will throw an error"; the `PopoverTarget` form and the same file with `'use client'` are both marked "No error" ✅[^D2-mantine-next]. The guide's flat-form example passes bare text, `<PopoverTarget>Trigger</PopoverTarget>`; a lab run on `@mantine/core` 9.9.1 with next 16.5.2 got HTTP 500 for that exact code and a rendered page once the child was an element, recorded in `react/ui-libraries/set-up-mantine-in-the-app-router.md` (Verify) | Compound components cannot be used in Server Components ✅[^D2-mantine-next] |
| `'use client'` placed high in the tree | Inside the client boundary, siblings become Client Components without a directive of their own; the Vercel post describes a component high up the tree becoming a Client Component as an approach for incremental adoption ✅[^D2-vercel-mistakes] | All code in the client module sub-tree is sent to and run by the client ✅[^D2-react-use-client] |
| `fallback={null}` on the `<Suspense>` around a URL-driven toolbar | The server HTML omits that subtree, and the content appears only after the client hydrates, which often causes layout shift; Material UI recommends a fallback whose size and structure approximate the final UI ✅[^D2-mui-nextjs] | With no boundary at all around a component that calls `useSearchParams()`, Next.js may fail the build or report a missing Suspense boundary, depending on its version and on static versus dynamic rendering ✅[^D2-mui-nextjs] |
| Collecting every rule into one `<style>` tag for the HTML | The React 18 working group's upgrade guide for CSS-in-JS libraries (a GitHub discussion, Rank 6) says this does not work for streaming, because not all style tags exist up front ✅[^D2-react18-cssinjs] | Rules have to be emitted before the HTML they belong to, chunk by chunk ✅[^D2-react18-cssinjs] |
| A library inserts style rules during render | The same guide warns that this recalculates all CSS rules against all DOM nodes every frame while React is rendering ("VERY slow"), and that conflicting rules start showing up before the content they belong to ✅[^D2-react18-cssinjs] | The guide states no plans for a solution in React itself and prefers `<link rel="stylesheet">` for statically extracted styles plus inline styles for dynamic values ✅[^D2-react18-cssinjs] |
| Next.js lists `emotion` as "currently working on support" but `@mui/material` as supported | Both lists are in the Next.js CSS-in-JS guide; `@mui/material` is among the libraries supported in Client Components in the `app` directory ✅[^D2-next-cssinjs], and its default engine is Emotion ✅[^D2-mui-sc] | For Material UI its own docs settle it: `AppRouterCacheProvider` collects its CSS during streaming ✅[^D2-mui-nextjs]. The guide does not say what "working on support" covers |
| "Material UI now uses Pigment CSS" | Not by default: Material UI's current docs say it uses Emotion by default ✅[^D2-mui-sc]. The Pigment CSS post (2024) called it early alpha and planned it as an incremental opt-in after upgrading to v6 ✅[^D2-mui-pigment] | MUI recalls that the move from JSS to Emotion between v4 and v5 came with a painful migration, which it does not want to impose again ✅[^D2-mui-pigment] |
| A Tailwind class name assembled at run time (`` `bg-${skill.bgColor}` ``) | One developer's report (2024, Rank 6): the production build kept only the classes it found in use, the interpolated ones were removed, and the deployed site showed a transparent background ✅[^D2-devto-tw] | Tailwind generates CSS for the class names it finds by scanning files ✅[^D2-tw-utility]. The report describes a purge step; no saved source says how v4's detection treats the same pattern |
| A UI library in `node_modules` styled with Tailwind classes | Its files are not scanned by default; add the path with `@source` in the CSS file ✅[^D2-tw-v4] | Automatic detection ignores what `.gitignore` lists, such as `node_modules` ✅[^D2-tw-v4] |

**Passing `next/link` to a component prop: settled for a Server Component file on next 16.5.2 by the lab run (below); ⚖️ open conflict for the cases the lab did not run.** Two Rank 1 pages, each about its own library, show different things, and no saved Rank 1 page settles it:
- Material UI: if passing Next.js `Link` to a Material UI `component` prop produces the error "Functions cannot be passed directly to Client Components" (the page's heading names Next.js v16), create a wrapper module with the `'use client'` directive that re-exports `Link`, and import that instead ✅[^D2-mui-nextjs].
- Mantine: its Next.js guide passes `Link` directly, as `<Button component={Link} href="/hello">`, with no wrapper and no stated condition ✅[^D2-mantine-next].

Neither page says in which kind of file (Server or Client Component) its example holds.

In the lab run (next 16.5.2 with Turbopack, react 19.3.1, `@mui/material` 9.6.0 with `AppRouterCacheProvider`, `@mantine/core` 9.9.1 with `MantineProvider`), each library's `<Button component={Link} href=...>` sat in a page file without `'use client'`, with `Link` imported from `next/link`. `next build` failed with exit code 1 for both, while prerendering the page: "Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server"", pointing at `component: function i` ✅[^D2-lab]. With `Link` imported instead from a `'use client'` module that re-exports it (Material UI's fix), both builds passed, both pages returned HTTP 200 with the button rendered as `<a ... href="/...-target">`, and a click in headless Edge navigated to the target without a full page load ✅[^D2-lab]. So, on these versions, Mantine's direct form failed in a Server Component file and Material UI's wrapper was needed for both libraries. Not run: a page file that itself starts with `'use client'`, `next dev`, and dynamically rendered pages.

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Runtime CSS-in-JS (Emotion in Material UI and Chakra UI v3) | Chakra kept it to reduce the breaking-change surface and preserve the dynamic styling benefits ✅[^D2-chakra-v3] | Theming through context keeps components on the client ✅[^D2-mui-pigment]; a registry or cache provider has to be wired into the root layout ✅[^D2-next-cssinjs] |
| Build-time CSS-in-JS (Pigment CSS) | For the same Material UI app built with Next.js, MUI observed First Load JS of 131 kB with Emotion against 104 kB with Pigment CSS (-20%), and total blocking time of 280 ms against 210 ms (-25%) ✅[^D2-mui-pigment] | Early alpha when announced, and an opt-in, not Material UI's default (see Edge cases) ✅[^D2-mui-pigment] |
| Utility classes compiled ahead of time (Tailwind CSS) | Only the styles actually needed end up in the stylesheet ✅[^D2-tw-utility] | MUI ruled out atomic-class tools (Tailwind CSS, StyleX, Panda CSS) for its own engine, because it wants colocated styles and nested selectors at scale ✅[^D2-mui-pigment] |
| Shipped CSS files and CSS Modules (Mantine) | Mantine calls CSS modules the most performant and flexible way of styling its components ✅[^D2-mantine-styles] | The components still cannot be used as Server Components ✅[^D2-mantine-next] |

The first and second rows are two projects' choices about their own engines, not a factual disagreement; the figures are MUI's, measured on its own demo, and were not reproduced here.

## [D2] Takeaways
- Ask of any UI library where its CSS is made; if the answer is "at run time", plan a registry or the library's own cache provider in the root layout. [rule-candidate]
- Put providers in a separate Client Component that renders `children`, so that pages below stay Server Components. [rule-candidate]
- Expect a library's components to be Client Components when they need context, even if the CSS is static.
- In Server Component files use the flat form of a compound component (`PopoverTarget`), or move the markup into a client file.
- In a Server Component file, pass `next/link` to a `component` prop through a `'use client'` module that re-exports it: on next 16.5.2 the direct form failed `next build` for both Material UI and Mantine in one lab run (Edge cases).
- Write Tailwind class names out in full in source files; do not assemble them from parts at run time.

## [D2] Verification status
- Verified: 72 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `react/ui-libraries/set-up-mantine-in-the-app-router.md`
- `react/ui-libraries/ui-libraries-deep-dive.md` — the deep dive this doc was distilled from (research run of 2026-12-16; the saved copy of the guide is `research/react/ui-libraries-2026-12-16/cache/02663915f69b.txt`).
- `research/nextjs/lab-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run C; raw output in `out/C-mantine-render.txt`, `out/C-flat-form-text-child-error.txt` and `out/C-dot-form-error.txt`): `@mantine/core` and `@mantine/hooks` 9.9.1, next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11. It showed the setup of steps 2 to 5 rendering Mantine components, the flat form rendering with an element child and returning 500 with a bare-text child, and the dotted form failing `next build` and returning 500 under `next dev`, with the exact error texts. [^D1-lab]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: every step, the templates, the Server Components statements, compound components, both routers, tree shaking. [^D1-mantine-next]

### D2: `react/ui-libraries/styling-and-server-components.md`
- `react/ui-libraries/ui-libraries-deep-dive.md` — the deep dive this doc was distilled from (research run of 2026-12-16; its saved source pages are under `research/react/ui-libraries-2026-12-16/cache/`).
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 3; raw output in `out/3-build-1-all-pages.txt`, `out/3-build-2-mui-direct.txt`, `out/3-build-3-wrapped-controls.txt`, `out/3-next-start-render.txt` and the two `out/3-click-*.txt` files): next 16.5.2 (Turbopack), react and react-dom 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0 with Emotion 11.14, `@mantine/core` and `@mantine/hooks` 9.9.1, `next build` and `next start`, clicks in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. It built each library's `<Button component={Link}>` page from a Server Component file with `Link` from `next/link` and from a `'use client'` re-export. `next dev` and a `'use client'` page file were not run. Backs: Edge cases (`next/link` in a component prop). [^D2-lab]
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: `AppRouterCacheProvider`, the worked example, `enableCssLayer`, the `Link` wrapper, the Suspense recommendation and fallback advice. [^D2-mui-nextjs]
- [Using styled-components](https://mui.com/material-ui/integrations/styled-components/) — MUI, living. Rank 1. Backs: Emotion as Material UI's default, `styled()` injecting CSS. [^D2-mui-sc]
- [A preview of Pigment CSS: the next generation of CSS-in-JS](https://mui.com/blog/introducing-pigment-css/) — MUI, 2024. Rank 1. Backs: context and Server Components, zero-runtime processing, the measured figures, alpha status, the rejected atomic-class tools. [^D2-mui-pigment]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: styles imports, context requirement, `'use client'` entry points, compound components, `Link` passed directly. [^D2-mantine-next]
- [Styles overview](https://mantine.dev/styles/styles-overview/) — Mantine, living. Rank 1. Backs: CSS modules as the most performant and flexible way. [^D2-mantine-styles]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: CSS generated from the classes found by scanning files, the compiled `hover:` rule. [^D2-tw-utility]
- [Tailwind CSS v4.0](https://tailwindcss.com/blog/tailwindcss-v4) — Tailwind Labs, 2025. Rank 1. Backs: automatic content detection, `.gitignore`, `@source`, tokens as CSS variables. [^D2-tw-v4]
- ['use client' directive](https://react.dev/reference/rsc/use-client) — React team, living. Rank 1. Backs: Server and Client Components, the directive's rules, third-party libraries, serializable props. [^D2-react-use-client]
- [How to use CSS-in-JS libraries](https://nextjs.org/docs/app/guides/css-in-js) — Vercel / Next.js, living. Rank 1. Backs: the style registry, `useServerInsertedHTML`, streaming behaviour, the supported-libraries lists. [^D2-next-cssinjs]
- [Announcing v3](https://chakra-ui.com/blog/announcing-v3) — Chakra UI, 2024. Rank 1. Backs: Chakra v3 keeping Emotion and runtime CSS-in-JS. [^D2-chakra-v3]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel (Lee Robinson, VP of Developer Experience), 2024. Rank 4. Backs: context unsupported in Server Components, providers as a separate Client Component, siblings inside a client boundary. [^D2-vercel-mistakes]
- [Library Upgrade Guide: &lt;style&gt; (most CSS-in-JS libs) · Discussion #110](https://github.com/reactwg/react-18/discussions/110) — React 18 working group, 2021. Rank 6. Backs: streaming and concurrent-rendering problems of runtime style insertion. [^D2-react18-cssinjs]
- [Solved: Tailwind properties missing in production](https://dev.to/utk09/solved-tailwind-properties-missing-in-production-1ghc) — Utkarsh Tiwari on DEV, 2024. Rank 6. Backs: one report of interpolated class names missing in production. [^D2-devto-tw]
