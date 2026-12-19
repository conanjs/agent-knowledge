# Joined judge input: 4 typed docs of knowledge/react/

This file joins 4 `knowledge-doc/v1` docs so that one judge can check them; each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. Each doc passed `validate-knowledge.mjs` on its own on 2026-12-19. `claims.json` lists the claims to ground, each with its doc.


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
**TL;DR:** A UI library either generates its CSS while the application runs (runtime CSS-in-JS, for example Emotion, which Material UI uses by default ✅[^D2-mui-sc]) or has it ready before the application runs (a CSS file, CSS Modules, Tailwind's compiled utilities, or build-time CSS-in-JS such as Pigment CSS ✅[^D2-mui-pigment]). Runtime engines lean on React context, which Server Components do not have ✅[^D2-mui-pigment], so in the Next.js App Router their components run as Client Components and a style registry collects the CSS of each server render and puts it into the HTML ✅[^D2-next-cssinjs]. Static CSS needs no registry, but a library can still need Client Components for another reason: Mantine ships CSS files and still cannot be used as Server Components, because its components need context ✅[^D2-mantine-next].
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
Material UI 9.6.0 in a Next.js App Router project, following Material UI's Next.js integration page ✅[^D2-mui-nextjs]:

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
3. Only for a custom font other than Roboto: create `src/theme.ts` with the `'use client'` directive, set `typography.fontFamily` to the font's CSS variable (`'var(--font-inter)'`), and render `<ThemeProvider theme={theme}>` inside the cache provider.
4. Only when a styling solution other than Emotion customizes the components (CSS Modules, Tailwind CSS, plain CSS): pass `options={{ enableCssLayer: true }}`. Material UI's styles are then wrapped in a CSS `@layer mui` rule, which is overridden by anonymous-layer styles: CSS Modules, Tailwind CSS, or plain CSS that does not use `@layer`.
5. For a page whose controls read the URL (`useSearchParams()` for filters, tabs, pagination): keep `page.tsx` a Server Component when possible and wrap only the client subtree that calls `useSearchParams` in `<Suspense>`.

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
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D3] React UI libraries compared
Doc D3: `knowledge/react/ui-libraries/ui-libraries-compared.md` · type: reference · status: verified · applies-to: ["@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "radix-ui (version not confirmed)", "React Aria Components (version not confirmed)", "shadcn/ui CLI (version not confirmed)", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"]

## [D3] Summary
**TL;DR:** Nine projects side by side, by what their own pages showed on 2026-12-16: the family each belongs to, the package or command it is installed with, the version its page displays (Base UI 1.9.0 ✅[^D3-baseui-about], Material UI v9.6.0 ✅[^D3-mui-nextjs], Mantine v9.9.1 ✅[^D3-mantine-next], Tailwind CSS v4.3 ✅[^D3-tw-utility]), how it is styled, what it says about upgrades and about the Next.js App Router, and the rules each project states for its users. It is a lookup table, not a ranking: no library is scored against another.
**Use this when:** you need a package name, a displayed version, a browser or Node.js requirement of an upgrade, or the exact rule a project gives (for example "update all Radix packages together"), without reading the whole investigation.
**Not this doc:** what the four families are and who owns accessibility → `react/ui-libraries/ui-library-families.md`; why runtime CSS-in-JS needs a style registry and where `'use client'` goes → `react/ui-libraries/styling-and-server-components.md`.

## [D3] Scope
Radix Primitives, Base UI, React Aria Components, Headless UI, shadcn/ui, Material UI, Mantine, Chakra UI and Tailwind CSS, for React on the web, as their own documentation, changelogs and announcement posts read on 2026-12-16 describe them. "Version shown" is the version a saved page displays, not a registry lookup; "not shown" means no saved page gives it. A family is one of: unstyled primitives (behaviour and accessibility without styles, also called "headless"), open code (component source copied into your project), component library (finished, themed components) and utility CSS (single-purpose classes). Not covered: Ant Design, React Native kits, charting, data-grid and editor products, bundle-size comparisons, and any ranking.

## [D3] Catalog
### Libraries, packages and versions

| Library | Family | Package or command on the project's page | Version shown |
|---|---|---|---|
| Radix Primitives | Unstyled primitives | `radix-ui`, or one package per primitive such as `@radix-ui/react-dialog` ✅[^D3-radix-intro] | Not shown |
| Base UI | Unstyled primitives | `@base-ui/react`, imported per component as in `@base-ui/react/menu` ✅[^D3-baseui-styling] | npm 1.9.0 ✅[^D3-baseui-about] |
| React Aria Components | Unstyled primitives | `react-aria-components` ✅[^D3-react-aria] | Not shown |
| Headless UI | Unstyled primitives | Not shown | The Tailwind blog lists "Headless UI v2.1" for React, dated June 21, 2024 ✅[^D3-tw-blog] |
| shadcn/ui | Open code | The `shadcn` CLI, for example `pnpm dlx shadcn init` ✅[^D3-shadcn-baseui] | Not shown |
| Material UI | Component library | `@mui/material` ✅[^D3-mui-nextjs] | v9.6.0 ✅[^D3-mui-nextjs] |
| Mantine | Component library | `@mantine/core` and `@mantine/hooks`, plus optional packages such as `@mantine/form` and `@mantine/dates` ✅[^D3-mantine-next] | v9.9.1 ✅[^D3-mantine-next] |
| Chakra UI | Component library | `@chakra-ui/react` with `@emotion/react` ✅[^D3-chakra-v3] | v3 (the announcement post) ✅[^D3-chakra-v3] |
| Tailwind CSS | Utility CSS | Imported in a CSS file with `@import "tailwindcss"` ✅[^D3-tw-upgrade] | v4.3 (docs) ✅[^D3-tw-utility] |

### Styling approach

| Library | How a component gets its look |
|---|---|
| Radix Primitives | Ships without styles; any styling solution ✅[^D3-radix-intro] |
| Base UI | No bundled CSS; `className` and `style` props that also accept a function of the component's state, data attributes for states, CSS variables ✅[^D3-baseui-styling] |
| React Aria Components | Style-free; each component is broken into parts with built-in states, render props and slots ✅[^D3-react-aria] |
| Headless UI | Completely unstyled; designed to pair with Tailwind CSS ✅[^D3-tw-blog] |
| shadcn/ui | Default styles inside the component code you receive, changed by editing that code ✅[^D3-shadcn-intro] |
| Material UI | Emotion by default; `@mui/styled-engine-sc` swaps in styled-components ✅[^D3-mui-sc] |
| Mantine | CSS files imported per package (`@mantine/core/styles.css`) ✅[^D3-mantine-next]; CSS modules recommended for your own styles ✅[^D3-mantine-styles] |
| Chakra UI | Styling APIs from Panda CSS, with Emotion (runtime CSS-in-JS) kept in v3 ✅[^D3-chakra-v3] |
| Tailwind CSS | Utility classes in the markup, compiled into one stylesheet of the classes in use ✅[^D3-tw-utility] |

### Accessibility and upgrades

| Library | Accessibility: what the project says it handles | Upgrade model the project states |
|---|---|---|
| Radix Primitives | WAI-ARIA (Web Accessibility Initiative, Accessible Rich Internet Applications) design patterns "where possible" ✅[^D3-radix-intro] | The single `radix-ui` package is recommended as the way to prevent version conflicts or duplication and to manage updates easily ✅[^D3-radix-intro] |
| Base UI | ARIA and role attributes, pointer interactions, keyboard navigation, focus management; the visible focus indicator is the developer's responsibility ✅[^D3-baseui-a11y] | Not shown |
| React Aria Components | Focus contained within overlays and restored on close; focus rings only when the keyboard is used ✅[^D3-react-aria] | Not shown |
| shadcn/ui | Comes from the primitive library under each component (Base UI by default, Radix supported) ✅[^D3-shadcn-baseui] | You own the code. A move from Radix to Base UI is optional and done with an agent skill, `pnpm dlx skills add shadcn/ui` ✅[^D3-shadcn-baseui] |
| Material UI | v9 updates keyboard navigation, focus management and DOM structure of core components ✅[^D3-mui-v9] | An upgrade guide (v7 to v9) with codemods for removed APIs ✅[^D3-mui-v9] |
| Mantine | Not shown | Not shown |
| Chakra UI | Not shown | Not shown |
| Tailwind CSS | Not its layer | An upgrade tool, `npx @tailwindcss/upgrade` ✅[^D3-tw-upgrade] |

### Server Components and Next.js App Router notes

| Library | Note |
|---|---|
| Material UI | `@mui/material` is on Next.js's list of CSS-in-JS libraries supported in Client Components in the `app` directory ✅[^D3-next-cssinjs]. The integration package is `@mui/material-nextjs`, imported from `@mui/material-nextjs/v15-appRouter`, or `v1X-appRouter` for Next.js v1X ✅[^D3-mui-nextjs] |
| Material UI with styled-components | As of late 2021 styled-components is not compatible with server-rendered Material UI projects; MUI strongly recommends Emotion for SSR (server-side rendering) projects ✅[^D3-mui-sc] |
| Mantine | Components cannot be used as Server Components; package entry points carry `'use client'` ✅[^D3-mantine-next]. Tree shaking with the App Router needs the experimental `optimizePackageImports: ['@mantine/core', '@mantine/hooks']` setting in `next.config.mjs` ✅[^D3-mantine-next] |
| Chakra UI | `chakra-ui` is on the same Next.js list of libraries supported in Client Components ✅[^D3-next-cssinjs] |
| Radix Primitives, Base UI, React Aria Components, Headless UI | Not in this catalog: their Server Component behaviour, read from their published files, is in `react/ui-libraries/primitives-in-server-components.md` |
| shadcn/ui, Tailwind CSS | No saved page states their Server Component behaviour |

### Rules each project states

| Project | Rule | Condition or detail |
|---|---|---|
| Radix | Install the `radix-ui` package and import the primitives you need ✅[^D3-radix-intro] | The package is tree-shakeable, so you should only ship the components you use ✅[^D3-radix-intro] |
| Radix | Update all Radix packages together ✅[^D3-radix-intro] | When primitives are installed separately; prevents duplication of shared dependencies and keeps bundle size down ✅[^D3-radix-intro] |
| Base UI | React 17 and newer are supported ✅[^D3-baseui-about] | Browsers: those implementing features that are Baseline Widely Available at the last major release ✅[^D3-baseui-about] |
| shadcn/ui | Add `-b radix` to `shadcn init` ✅[^D3-shadcn-baseui] | For scripts or CI (continuous integration) jobs that run it non-interactively and expect Radix, since new projects default to Base UI ✅[^D3-shadcn-baseui] |
| shadcn/ui | Base UI is recommended for something new; an app that works on Radix does not need to migrate ✅[^D3-shadcn-baseui] | Every update and new component ships for both libraries, unless a component only exists in Base UI ✅[^D3-shadcn-baseui] |
| Material UI | Upgrade companion packages to compatible v9 versions ✅[^D3-mui-v9] | `@mui/icons-material`, `@mui/system`, `@mui/material-nextjs`, `@mui/styled-engine`, `@mui/styled-engine-sc` and `@mui/utils` to 9.0.0; `@mui/lab` to the latest v9 beta ✅[^D3-mui-v9] |
| Material UI | Default bundle targets in v9: Chrome 117, Edge 121, Firefox 121, Safari 17.0 on macOS and iOS ✅[^D3-mui-v9] | Up from Chrome 109, Firefox 115 and Safari 15.4 ✅[^D3-mui-v9] |
| Material UI | APIs deprecated earlier are removed in v9 ✅[^D3-mui-v9] | Codemods exist per removal, for example `npx @mui/codemod@latest deprecations/accordion-props <path>`; the removed `paragraph` Typography CSS class is replaced by hand with `.MuiTypography-root:where(p)` ✅[^D3-mui-v9] |
| Material UI | Use the same major version of `@mui/styled-engine-sc` as the Material UI packages ✅[^D3-mui-sc] | For example `@mui/styled-engine-sc@9.x` with `@mui/material@9.x` ✅[^D3-mui-sc] |
| Material UI | Avoid setting `typography.fontFamily` to `var(--font-roboto)` in the theme ✅[^D3-mui-nextjs] | Roboto-specific letter-spacing is applied only when `fontFamily` exactly matches the default font stack; for another font, load it as a CSS variable and set `typography.fontFamily` ✅[^D3-mui-nextjs] |
| Mantine | In most cases, changing component props is the most optimal way to customize a component ✅[^D3-mantine-styles] | Props such as `color` and `variant` control several CSS properties at once ✅[^D3-mantine-styles] |
| Mantine | Apply most styles with CSS modules ✅[^D3-mantine-styles] | Mantine calls them the most performant and flexible way ✅[^D3-mantine-styles] |
| Mantine | In most cases limit style props to 3-4 per component ✅[^D3-mantine-styles] | Style props are set in the `style` attribute and cannot be overridden with CSS without `!important`; they were never intended as the primary way of styling ✅[^D3-mantine-styles] |
| Tailwind CSS | Stay on v3.4 if you need older browsers ✅[^D3-tw-upgrade] | v4.0 targets Safari 16.4, Chrome 111 and Firefox 128, depends on `@property` and `color-mix()` and will not work in older browsers ✅[^D3-tw-upgrade] |
| Tailwind CSS | Run the upgrade tool in a new branch, then review the diff and test in the browser ✅[^D3-tw-upgrade] | The tool requires Node.js 20 or higher; for most projects it automates updating dependencies, migrating the configuration file to CSS and changing template files ✅[^D3-tw-upgrade] |
| Tailwind CSS | Import Tailwind with a regular CSS `@import`, not the v3 `@tailwind` directives ✅[^D3-tw-upgrade] | Customizations can be written in the CSS file that imports Tailwind instead of `tailwind.config.js` ✅[^D3-tw-v4]; a JavaScript config file is still supported but no longer detected automatically, and is loaded with `@config` ✅[^D3-tw-upgrade] |
| Tailwind CSS | In general, never add two conflicting classes to the same element ✅[^D3-tw-utility] | Of two classes that target the same CSS property, the one later in the stylesheet wins, whatever the order in the `class` attribute ✅[^D3-tw-utility] |
| Tailwind CSS | In component-based libraries, expose specific props for styling customizations ✅[^D3-tw-utility] | Extra classes added by consumers from outside a component will often conflict ✅[^D3-tw-utility] |
| Tailwind CSS | Use inline styles for values from a dynamic source such as a database or API ✅[^D3-tw-utility] | Inline styles cannot target hover or focus states or use media queries, which variants can ✅[^D3-tw-utility] |

## [D3] Lookup notes
- **"Version shown" is a page banner on one day.** The shadcn/ui post that made Base UI the default (July 2026) names Base UI 1.6.0 ✅[^D3-shadcn-baseui], while Base UI's own page showed 1.9.0 on 2026-12-16 ✅[^D3-baseui-about]. Check the registry before pinning a version.
- **No version was confirmed** for `radix-ui`, React Aria Components, Headless UI's current release, Chakra UI after v3 or the `shadcn` CLI: no saved page shows one.
- **Material UI's guide starts at v7.** The page says it explains how to upgrade from Material UI v7 to v9 ✅[^D3-mui-v9]; the saved pages say nothing about a v8.
- **Two Next.js lists.** The same Next.js guide that lists `@mui/material` as supported lists `emotion` as "currently working on support" ✅[^D3-next-cssinjs]; `react/ui-libraries/styling-and-server-components.md` (Edge cases) explains how the two fit together, and holds the open conflict about passing `next/link` to a component prop, with the lab run that settles it for a Server Component file on next 16.5.2.
- **"Not shown" is not "not supported".** An empty cell means the saved pages are silent, for example on how Radix, Base UI or React Aria components behave in Server Components.
- **Updating shadcn/ui components** has no official rule on the saved pages beyond the Base UI migration skill; what users report is in `react/ui-libraries/ui-library-families.md` (Edge cases).

## [D3] Takeaways
- Look up the version in the package registry before pinning: a documentation banner shows one day's value.
- Check an upgrade's browser and Node.js requirements before starting it: Tailwind CSS v4 and Material UI v9 both raised their browser targets. [rule-candidate]
- When Radix primitives are installed as separate packages, update them together. [rule-candidate]
- In a component styled with Tailwind, offer props for variations instead of accepting arbitrary extra classes. [rule-candidate]

## [D3] Verification status
- Verified: 86 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D4] React UI library families
Doc D4: `knowledge/react/ui-libraries/ui-library-families.md` · type: concept · status: verified · applies-to: ["@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "radix-ui (version not confirmed)", "React Aria Components (version not confirmed)", "shadcn/ui CLI (version not confirmed)", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"]

## [D4] Summary
**TL;DR:** React UI libraries fall into four families, told apart by the layer each one takes off your hands. Unstyled ("headless") primitives such as Radix Primitives and Base UI handle behaviour and accessibility wiring and ship no styles ✅[^D4-radix-intro][^D4-baseui-about]; shadcn/ui hands you the component code itself ✅[^D4-shadcn-intro]; a component library such as Material UI ships components usable in production out of the box ✅[^D4-mui-overview]; Tailwind CSS styles elements with utility classes written in the markup ✅[^D4-tw-utility]. Whatever a family does not take over (the styles, the visible focus indicator, the updates of copied code) stays your work.
**Use this when:** you choose a UI library family for a React project, explain to a team what "headless" or "open code" commits them to, or check who is responsible for accessibility, styling or upgrades in a library already in use.
**Not this doc:** how the styles are produced and what that means under React Server Components → `react/ui-libraries/styling-and-server-components.md`; packages, versions and each project's stated rules side by side → `react/ui-libraries/ui-libraries-compared.md`.

## [D4] Problem
shadcn/ui describes how most traditional component libraries work (install a package from npm, import the components, use them) and where that stops working: when a component must be customized to fit your design system, or the library lacks the one you need, you often end up wrapping library components, writing workarounds to override styles, or mixing components from different libraries with incompatible APIs ✅[^D4-shadcn-intro].

The other families answer that problem by handing work back to you, and their names hide how much. A team that reads "headless" as "accessible with nothing left to do", or "copied into the repository" as "no upgrades to plan", finds the remaining work late. The useful question for any library is therefore the same one: which layers does it own, and which are left to the project?

## [D4] Mental model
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

## [D4] How it works
Who owns which layer:

| Layer | Unstyled primitives | Open code (shadcn/ui) | Component library | Utility CSS (Tailwind CSS) |
|---|---|---|---|---|
| Behaviour and accessibility wiring | The library: Radix handles many of the difficult accessibility details, including aria and role attributes, focus management and keyboard navigation ✅[^D4-radix-intro] | The primitive library underneath: Base UI by default for new projects, Radix still fully supported ✅[^D4-shadcn-baseui] | The library: Material UI v9's upgrade guide describes updates to keyboard navigation, focus management and DOM structure in its core components ✅[^D4-mui-v9] | Not its layer: Tailwind styles things by combining utility classes in the markup ✅[^D4-tw-utility] |
| Look | You: components ship without styles and can be styled with any styling solution ✅[^D4-radix-intro] | Default styles chosen by shadcn/ui, in code you can modify ✅[^D4-shadcn-intro] | The library: Material UI implements Google's Material Design and adds customization options on top ✅[^D4-mui-overview] | Styles picked from a predefined design system rather than free values ✅[^D4-tw-utility] |
| Source code | A package in `node_modules`, for example `npm install radix-ui` ✅[^D4-radix-intro] | Files in your project: the CLI installs the component code, which is then yours to edit ✅[^D4-shadcn-intro] | A package, for example `@mui/material` ✅[^D4-mui-nextjs] | Classes in your own markup ✅[^D4-tw-utility] |

1. **Unstyled primitives ("headless").** Both words name one idea: the component brings behaviour and markup structure, the project brings all the CSS.
   - Radix Primitives calls itself a low-level UI component library focused on accessibility, customization and developer experience ✅[^D4-radix-intro].
   - Base UI, from the creators of Radix, Material UI and Floating UI, describes itself as an unstyled React component library for building accessible user interfaces; under the heading "Headless" it says its components are unstyled, do not bundle CSS and do not prescribe a styling solution ✅[^D4-baseui-about].
   - React Aria Components offers over 50 components with built-in behaviour, adaptive interactions, accessibility and internationalization, and is style-free out of the box ✅[^D4-react-aria]. Its components implement semantics and keyboard behaviour according to the W3C ARIA (Accessible Rich Internet Applications) Authoring Practices Guide ✅[^D4-react-aria].
   - Headless UI was announced by Tailwind Labs as a library of completely unstyled, fully accessible UI components designed to pair with Tailwind CSS ✅[^D4-tw-blog].
2. **How a primitive lets you style it.** Having no CSS of its own, a primitive exposes its state for your CSS to select on. Base UI components that render an HTML element accept a `className` prop (a string, or a function of the component's state), provide data attributes for their states, and expose CSS variables that often hold dynamic numeric values for sizing ✅[^D4-baseui-styling].
3. **Open code.** shadcn/ui says of itself "This is not a component library. It is how you build your component library." and describes two halves: the component code it hands you, and a distribution system made of a schema (a flat-file structure defining the components, their dependencies and properties) and a CLI (command-line tool) that installs components across projects ✅[^D4-shadcn-intro]. Where a typical library makes you override styles or wrap a component to change a button's behaviour, here you edit the button code directly ✅[^D4-shadcn-intro]. The primitive library under an item is a registry setting: a registry that wants to pin one ships a `registry:base` config, and items without one now init as Base UI ✅[^D4-shadcn-baseui].
4. **Component libraries.** Material UI is an open-source React component library that implements Google's Material Design; it includes prebuilt components ready for production use and customization options for building your own design system on top ✅[^D4-mui-overview]. Mantine's `@mantine/core` package is its core components library (inputs, buttons, overlays and more) ✅[^D4-mantine-next]. A component library can itself be built from the other families: Chakra UI v3 combines the headless library Ark UI with the styling APIs of Panda CSS and uses Park UI as its design system ✅[^D4-chakra-v3].
5. **Utility CSS.** With Tailwind CSS you style an element by combining many single-purpose presentational classes (utility classes) directly in the markup; a prefix such as `hover:` is called a variant and applies its utility only when the variant's condition matches ✅[^D4-tw-utility]. For reuse it points back to the framework: to reuse styles across files in a framework like React, its best strategy is to create a component ✅[^D4-tw-utility], which is why it is used together with families 1 and 2.

### When each fits, in the projects' own words

| Family | What its project says it is for |
|---|---|
| Unstyled primitives | Radix: use the components as the base layer of your design system, or adopt them incrementally ✅[^D4-radix-intro]. Base UI: you retain complete control over your application's CSS layer, with Tailwind, CSS Modules, plain CSS, CSS-in-JS or another styling engine ✅[^D4-baseui-about]. React Aria: build custom designs to fit your application or design system using any styling and animation solution ✅[^D4-react-aria] |
| Open code | shadcn/ui: full control to customize and extend the components to your needs, with the top layer of the component code open for modification ✅[^D4-shadcn-intro] |
| Component library | Material UI: comprehensive and usable in production out of the box ✅[^D4-mui-overview] |
| Utility CSS | Tailwind: its listed benefits (faster work, safer changes, CSS that stops growing) are, in its words, even more valuable for teams working on long-running projects at scale ✅[^D4-tw-utility] |

These are the projects' statements about themselves; this knowledge base ran no comparison of its own and ranks none of them.

## [D4] Worked example
Styling the thumb of a Base UI `Switch` with plain CSS, following Base UI's styling handbook ✅[^D4-baseui-styling]:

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

What the four steps did not produce is a focus indicator. Base UI manages focus, and states that visually indicating it is the developer's responsibility, typically with `:focus` or `:focus-visible` styles ✅[^D4-baseui-a11y]. A fifth rule such as `.SwitchThumb:focus-visible { outline: 2px solid; }` is therefore part of the job, not an extra.

## [D4] Edge cases
| Case | What happens | Why |
|---|---|---|
| "Headless means no accessibility work is left" | Base UI's accessibility page lists what the library handles (ARIA attributes, role attributes, pointer interactions, keyboard navigation, focus management) and also ways you need to augment it ✅[^D4-baseui-a11y]: visible focus is the developer's responsibility, colour contrast has to be met when styling the elements, and most applications have custom controls that require accessible names from `alt`, `aria-label` or `aria-labelledby` ✅[^D4-baseui-a11y] | A primitive owns behaviour, not the look, and those three depend on the look and the content. Base UI warns that poor accessibility can make an application difficult to navigate for all users, not just users with disabilities ✅[^D4-baseui-about] |
| A primitive's accessibility claim is conditional | Radix says its components adhere to the WAI-ARIA (Web Accessibility Initiative, Accessible Rich Internet Applications) design patterns "where possible" ✅[^D4-radix-intro] | The claim is scoped by the library itself; test the components you use |
| "shadcn/ui is a dependency you upgrade with a version bump" | There is no component package: shadcn/ui says it is not a component library ✅[^D4-shadcn-intro]. When it announced that it is going to deprecate AI SDK Elements, it added that the components installed from it keep working, because they were copied into the project ✅[^D4-shadcn-changelog] | Copied code does not change when upstream changes, in either direction |
| "Copied-in components need no maintenance" | Users report in a shadcn/ui discussion that upgrading means listing their components by hand and re-adding each one, and that the installed component versions are stored nowhere, so a diff compares against the latest files ✅[^D4-shadcn-790]. One user reports that after changing a component the only option re-adding gave was to override it, and another that the CLI diff highlights a team's own brand tweaks along with upstream changes ✅[^D4-shadcn-790] | Owning the code means owning its updates. One user's workaround: tag every local tweak with a comment that keeps the original code, so an update works like an upstream merge ✅[^D4-shadcn-790] |
| Moving shadcn/ui components from Radix to Base UI | shadcn/ui ships an agent skill for it instead of a codemod (a script that rewrites code mechanically): a codemod handles the components you never touched and breaks on the ones you did ✅[^D4-shadcn-baseui]. The migration is progressive by default, one component and its usage at a time while both libraries coexist, or the whole project in one go when asked; mechanical renames are fixed everywhere (`asChild` becomes `render`) and behaviour changes are flagged, not patched ✅[^D4-shadcn-baseui] | "Because you own the code", in shadcn/ui's words ✅[^D4-shadcn-baseui] |
| Switching primitive libraries in a working application | The shadcn/ui maintainer's stated view is "the worst thing you can do for your production app is switch component libraries"; Radix is not being deprecated and existing applications do not need to migrate ✅[^D4-shadcn-baseui] | A new default for new projects is not a reason to move a running one |

## [D4] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Unstyled primitives | Complete control over the look and feel, with many of the difficult accessibility implementation details handled ✅[^D4-radix-intro] | Every style is yours to write, including the focus indicator ✅[^D4-baseui-a11y] |
| Open code (shadcn/ui) | You see how each component is built and can modify any part of it ✅[^D4-shadcn-intro] | Updates are manual work on files you may have changed (see Edge cases) ✅[^D4-shadcn-790] |
| Component library | Prebuilt components ready for production use ✅[^D4-mui-overview] | A major upgrade removes deprecated APIs: Material UI's guide for v9 lists breaking changes and the removed APIs ✅[^D4-mui-v9] |
| Utility CSS | No class names to invent, and adding or removing a utility class only ever affects that element ✅[^D4-tw-utility] | By Tailwind's own account the approach contradicts a lot of traditional best practices, and repeated class lists need loops, multi-cursor editing or components to stay manageable ✅[^D4-tw-utility] |

## [D4] Takeaways
- Before adopting a library, write down who owns behaviour, look and source code; the layers the library leaves out are scheduled work.
- With unstyled primitives, style `:focus-visible`, check colour contrast and name every custom control: the library does not do these. [rule-candidate]
- Treat components copied in by a CLI as your own code: record local changes so that an update can be merged instead of overwritten.
- Do not switch the primitive library of a working application because the default for new projects changed.
- Pair Tailwind CSS with components (your own, primitives or open code); it styles elements and brings no behaviour.

## [D4] Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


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

### D3: `react/ui-libraries/ui-libraries-compared.md`
- `react/ui-libraries/ui-libraries-deep-dive.md` — the deep dive this doc was distilled from (research run of 2026-12-16; its saved source pages are under `research/react/ui-libraries-2026-12-16/cache/`).
- [Introduction](https://ui.shadcn.com/docs) — shadcn/ui, living. Rank 1. Backs: default styles in the component code you receive. [^D3-shadcn-intro]
- [July 2026 - Base UI as the Default](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default) — shadcn/ui, 2026. Rank 1. Backs: the `shadcn` CLI commands, `-b radix`, Base UI as default, the migration skill, Base UI 1.6.0 in July 2026. [^D3-shadcn-baseui]
- [Introduction (Radix Primitives)](https://www.radix-ui.com/primitives/docs/overview/introduction) — Radix, living. Rank 1. Backs: package names, "where possible", the single-package and update-together recommendations. [^D3-radix-intro]
- [About Base UI](https://base-ui.com/react/overview/about) — Base UI, living. Rank 1. Backs: npm 1.9.0, React 17 and newer, browser support. [^D3-baseui-about]
- [Styling](https://base-ui.com/react/handbook/styling) — Base UI, living. Rank 1. Backs: the `@base-ui/react` import path, style hooks. [^D3-baseui-styling]
- [Accessibility](https://base-ui.com/react/overview/accessibility) — Base UI, living. Rank 1. Backs: what Base UI handles, focus indication left to the developer. [^D3-baseui-a11y]
- [React Aria](https://react-spectrum.adobe.com/react-aria/index.html) — Adobe, living. Rank 1. Backs: the `react-aria-components` import, style-free parts, focus behaviour. [^D3-react-aria]
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: `@mui/material` v9.6.0, `@mui/material-nextjs` entry points, the font rule. [^D3-mui-nextjs]
- [Using styled-components](https://mui.com/material-ui/integrations/styled-components/) — MUI, living. Rank 1. Backs: Emotion by default, `@mui/styled-engine-sc`, the SSR recommendation, matching major versions. [^D3-mui-sc]
- [Upgrade to v9](https://mui.com/material-ui/migration/upgrade-to-v9/) — MUI, living. Rank 1. Backs: v7 to v9, companion packages, bundle targets, removed APIs and codemods, accessibility updates. [^D3-mui-v9]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: v9.9.1, package list, styles imports, Server Components statement, `optimizePackageImports`. [^D3-mantine-next]
- [Styles overview](https://mantine.dev/styles/styles-overview/) — Mantine, living. Rank 1. Backs: component props, CSS modules, style props. [^D3-mantine-styles]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: v4.3, compiled stylesheet, conflicting classes, styling props, inline styles. [^D3-tw-utility]
- [Upgrade guide](https://tailwindcss.com/docs/upgrade-guide) — Tailwind Labs, living. Rank 1. Backs: browser targets, the upgrade tool and its requirements, `@import`, JavaScript config files. [^D3-tw-upgrade]
- [Tailwind CSS v4.0](https://tailwindcss.com/blog/tailwindcss-v4) — Tailwind Labs, 2025. Rank 1. Backs: configuration in the CSS file. [^D3-tw-v4]
- [Blog](https://tailwindcss.com/blog) — Tailwind Labs, 2026. Rank 1. Backs: the Headless UI announcement and the v2.1 post. [^D3-tw-blog]
- [How to use CSS-in-JS libraries](https://nextjs.org/docs/app/guides/css-in-js) — Vercel / Next.js, living. Rank 1. Backs: the lists of supported libraries. [^D3-next-cssinjs]
- [Announcing v3](https://chakra-ui.com/blog/announcing-v3) — Chakra UI, 2024. Rank 1. Backs: the install command, Panda CSS styling APIs, Emotion kept. [^D3-chakra-v3]

### D4: `react/ui-libraries/ui-library-families.md`
- `react/ui-libraries/ui-libraries-deep-dive.md` — the deep dive this doc was distilled from (research run of 2026-12-16; its saved source pages are under `research/react/ui-libraries-2026-12-16/cache/`).
- [Introduction](https://ui.shadcn.com/docs) — shadcn/ui, living. Rank 1. Backs: the problem with traditional libraries, open code, schema and CLI, "not a component library". [^D4-shadcn-intro]
- [Changelog](https://ui.shadcn.com/docs/changelog) — shadcn/ui, 2026. Rank 1. Backs: components installed from AI SDK Elements were copied into the project and keep working. [^D4-shadcn-changelog]
- [July 2026 - Base UI as the Default](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default) — shadcn/ui, 2026. Rank 1. Backs: Base UI as default with Radix supported, `registry:base`, the migration skill, the maintainer's view on switching. [^D4-shadcn-baseui]
- [Introduction (Radix Primitives)](https://www.radix-ui.com/primitives/docs/overview/introduction) — Radix, living. Rank 1. Backs: low-level library, unstyled, accessibility handled "where possible", base layer or incremental adoption, the `radix-ui` package. [^D4-radix-intro]
- [About Base UI](https://base-ui.com/react/overview/about) — Base UI, living. Rank 1. Backs: unstyled and headless, control of the CSS layer, the accessibility warning. [^D4-baseui-about]
- [Styling](https://base-ui.com/react/handbook/styling) — Base UI, living. Rank 1. Backs: `className`, data attributes and CSS variables; the worked example. [^D4-baseui-styling]
- [Accessibility](https://base-ui.com/react/overview/accessibility) — Base UI, living. Rank 1. Backs: what Base UI handles and what the developer must add (focus indication, contrast, accessible names). [^D4-baseui-a11y]
- [React Aria](https://react-spectrum.adobe.com/react-aria/index.html) — Adobe, living. Rank 1. Backs: over 50 style-free components, ARIA Authoring Practices, custom designs with any styling solution. [^D4-react-aria]
- [Material UI - Overview](https://mui.com/material-ui/getting-started/) — MUI, living. Rank 1. Backs: Material Design implementation, production use out of the box, customization options. [^D4-mui-overview]
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: the `@mui/material` package name. [^D4-mui-nextjs]
- [Upgrade to v9](https://mui.com/material-ui/migration/upgrade-to-v9/) — MUI, living. Rank 1. Backs: accessibility updates in v9, removal of deprecated APIs, breaking changes. [^D4-mui-v9]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: `@mantine/core` as the core components library. [^D4-mantine-next]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: utility classes, variants, reuse through components, the stated benefits and the "contradicts traditional best practices" remark. [^D4-tw-utility]
- [Blog](https://tailwindcss.com/blog) — Tailwind Labs, 2026. Rank 1. Backs: the Headless UI announcement. [^D4-tw-blog]
- [Announcing v3](https://chakra-ui.com/blog/announcing-v3) — Chakra UI, 2024. Rank 1. Backs: Chakra v3 built from Ark UI, Panda CSS styling APIs and Park UI. [^D4-chakra-v3]
- [Need easy way to update components · Discussion #790](https://github.com/shadcn-ui/ui/discussions/790) — shadcn/ui community, 2023–2026. Rank 6. Backs: users' reports about updating copied-in components. [^D4-shadcn-790]
