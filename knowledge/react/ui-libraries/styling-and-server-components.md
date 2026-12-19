---
schema: knowledge-doc/v1
type: concept
topic: react/ui-libraries
status: verified
applies-to: ["@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "Next.js 16 App Router (docs 16.5.2)", "React Server Components", "harness probe 2026-12-19: @mui/material 9.6.0 and @mantine/core 9.9.1 with next 16.5.2 and react 19.3.1 (image kb-probe-reactlibs1:1.0.0)", "harness probe 2026-12-19 in a browser: the same versions in Chromium headless shell 161.0.8219.4 with Playwright 1.66.1 (image kb-probe-reactbrowser1:1.0.0)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, ui-libraries, css-in-js, emotion, pigment-css, tailwind-css, style-registry, use-client, server-components, app-router, material-ui, mantine, compound-components]
derived-from: [react/ui-libraries/ui-libraries-deep-dive.md]
ranked-sources: true
---

# UI library styling and React Server Components

## Summary
**TL;DR:** A UI library either generates its CSS while the application runs (runtime CSS-in-JS, for example Emotion, which Material UI uses by default ✅[^mui-sc]) or has it ready before the application runs: CSS files that the library ships and the app imports ✅[^mantine-next], Tailwind's utilities, generated when the CSS is compiled ✅[^tw-utility], or build-time CSS-in-JS such as Pigment CSS ✅[^mui-pigment]. Traditional runtime engines like Emotion rely heavily on React context, which works only with client-side components ✅[^mui-pigment], so in the Next.js App Router their components run as Client Components and a style registry collects the CSS of each server render and puts it into the HTML ✅[^next-cssinjs]. Even when a library ships CSS files instead of generating CSS at run time, it can still need Client Components: Mantine ships CSS files and still cannot be used as Server Components, because its components need context ✅[^mantine-next].
**Use this when:** you wire a UI library into the Next.js App Router, decide where a `'use client'` directive goes, see unstyled HTML flash on first load, or get an error from a library component used inside a Server Component.
**Not this doc:** which family a library belongs to and who owns accessibility → `react/ui-libraries/ui-library-families.md`; versions, packages and upgrade rules → `react/ui-libraries/ui-libraries-compared.md`; the general rule for placing `'use client'` (rule `JB-F9`) → `javascript/best-practices/browser-component-frameworks.md`.

## Problem
React Server Components (RSC) are components rendered on the server; Client Components are rendered on the client, and event handlers such as `onClick` can only be defined in Client Components ✅[^react-use-client]. Many UI libraries were designed before that split. Their styling engine reads a theme from React context, and MUI's own account is that the "traditional" CSS-in-JS solutions cannot come along to Server Components because the React context API only works with client-side components ✅[^mui-pigment].

The symptoms are concrete: a library component that throws when a Server Component file uses it ✅[^mantine-next], an error about passing functions to Client Components ✅[^mui-nextjs], or styles that land in `<body>` instead of `<head>` ✅[^mui-nextjs]. Each has a known cause once you know where the library makes its CSS and why it needs the client.

## Mental model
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

## How it works
Three actors take part:
- **The styling engine** — its job: turn the library's style definitions into CSS rules, via a runtime API such as `styled()` or a build step.
- **React and Next.js on the server** — their job: render Server Components and stream HTML, via the App Router and the `useServerInsertedHTML` hook.
- **Your module graph** — its job: decide which code is client code, via the `'use client'` directive.

1. **Where the CSS is made.**
   - *At run time.* Material UI uses Emotion by default to generate CSS styles, and all its components rely on the `styled()` API to inject CSS into the page ✅[^mui-sc]. Chakra UI v3 also kept Emotion, which its announcement calls runtime CSS-in-JS ✅[^chakra-v3].
   - *At build time, from JavaScript.* Pigment CSS, MUI's zero-runtime CSS-in-JS library, generates colocated styles (styles written beside the component) to their own CSS files at build time ✅[^mui-pigment]. "Zero-runtime" is literal: it has no access to the end user's browser JavaScript runtime, so it does all its processing at build time and pre-generates CSS that becomes part of the output bundle ✅[^mui-pigment].
   - *At build time, from class names.* Tailwind generates the CSS needed based on the classes you are actually using when you compile your CSS, by scanning the project's files for any symbol that looks like a class name, and compiles the result into one stylesheet ✅[^tw-utility]. Tailwind CSS v4.0 finds those files by automatic content detection, ignoring anything in `.gitignore`, and makes all design tokens available as CSS variables by default ✅[^tw-v4].
   - *As shipped CSS files.* Every Mantine package except `@mantine/hooks` requires a styles import, for example `@mantine/core/styles.css` ✅[^mantine-next].
2. **Why a runtime engine needs Client Components.** Emotion relies heavily on `React.useContext` for theming, and MUI calls having to let go of that API in Server Components a major blocker for that generation of style engines ✅[^mui-pigment]. Using context with Server Components is unsupported ✅[^vercel-mistakes]. So the components that carry such styles run on the client side of the boundary.
3. **Context is the constraint, not CSS generation.** All Mantine components require context to support default props and the Styles API, so they cannot be used as Server Components and render on both the server and the client ✅[^mantine-next]. The entry points (`index.js` files) of all `@mantine/*` packages already have the `'use client'` directive, so you do not need to add it to your own pages, layouts and components (dotted compound components are the exception in step 7) ✅[^mantine-next].
4. **The style registry.** Next.js states that using CSS-in-JS with Server Components and streaming requires library authors to support the latest version of React, including concurrent rendering, and describes the setup as a three-step opt-in ✅[^next-cssinjs]:
   1. a style registry collects all CSS rules in a render;
   2. the `useServerInsertedHTML` hook injects the rules before any content that might use them;
   3. a Client Component wraps the app with the registry during the initial server-side rendering (SSR).

   With the registry in place the CSS rules are part of the server-rendered HTML, which prevents a flash of unstyled content (FOUC) on page load ✅[^next-cssinjs]. In the guide's styled-components example, styles from each chunk are collected and appended to the existing styles during streaming, and after client-side hydration the library takes over and injects any further dynamic styles ✅[^next-cssinjs]. The registry is a Client Component at the top of the tree on purpose: Next.js says this avoids re-generating styles on subsequent server renders and prevents them from being sent in the Server Component payload ✅[^next-cssinjs].
5. **A library's own registry.** Material UI ships this as `AppRouterCacheProvider`, which collects the CSS generated by MUI System on the server while Next.js streams chunks of the HTML page to the client; it is not required, but recommended so that the styles are appended to `<head>` instead of rendering in `<body>` ✅[^mui-nextjs].
6. **Where `'use client'` goes.** The directive marks a module and its transitive dependencies as client code, and all code in that client module sub-tree is sent to and run by the client ✅[^react-use-client]. It must be at the very beginning of the file, above any imports or other code (comments are OK), written with single or double quotes, not backticks ✅[^react-use-client]. Three consequences for UI libraries:
   - A library that has been updated for Server Components already includes `'use client'` markers of its own and can be used directly from Server Components; for one that has not, or for a component that needs props such as event handlers, React says you may need to add your own Client Component file in between ✅[^react-use-client].
   - Props passed from a Server Component to a Client Component must be serializable, and functions that are not exported from client-marked modules or marked with `'use server'` are not supported ✅[^react-use-client].
   - A provider (theme, registry) goes into its own Client Component that takes `children` as a prop and renders them, which lets Server and Client Components interleave below it ✅[^vercel-mistakes].
7. **Compound components.** A compound component is a part reached through a property of its parent, such as `Popover.Target`. Mantine states that compound components cannot be used in Server Components; use the `ComponentXXX` form (`PopoverTarget`) instead, or add `'use client'` to the top of the file ✅[^mantine-next].

### Source walkthrough: Material UI integration
A walkthrough of the integration page: Material UI 9.6.0 in a Next.js App Router project, following Material UI's Next.js integration page ✅[^mui-nextjs]. Of its steps, only step 2's layout was built and run, with `v16-appRouter` for Next.js 16 (written as JavaScript route-group `app/(mui)/layout.js` with `{ children }` rather than TypeScript `app/layout.tsx` with `props.children`), in the Worked example's probe [^probe-05]; the install command of step 1 and steps 3 to 5 were not run:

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
3. Only for a custom font other than Roboto: create `src/theme.ts` with the `'use client'` directive, set `typography.fontFamily` to the font's CSS variable (`'var(--font-inter)'`), and render `<ThemeProvider theme={theme}>` inside the cache provider ✅[^mui-nextjs].
4. Only when a styling solution other than Emotion customizes the components (CSS Modules, Tailwind CSS, plain CSS): pass `options={{ enableCssLayer: true }}`. Material UI's styles are then wrapped in a CSS `@layer mui` rule, which is overridden by anonymous-layer styles: CSS Modules, Tailwind CSS, or plain CSS that does not use `@layer` ✅[^mui-nextjs].
5. For a page whose controls read the URL (`useSearchParams()` for filters, tabs, pagination): keep `page.tsx` a Server Component when possible and wrap only the client subtree that calls `useSearchParams` in `<Suspense>` ✅[^mui-nextjs].

Result, as the page states it: during a server render the provider collects the CSS that MUI System generates while the HTML streams, and the styles are appended to `<head>` ✅[^mui-nextjs]. In the Worked example's probe (next 16.5.2, `@mui/material-nextjs` 9.6.0), the Material UI page's one `<style data-emotion>` tag was in `<head>` ✅[^probe-05].

## Worked example
Run date 2026-12-19; `run-code-harness.mjs` ran `probe-05` in a container with `--network none` (recorded in the harness JSON `runtimes.reactlibs1.sandbox`, kernel `6.18.58.1-microsoft-standard-WSL2`; `next.config.js` sets `turbopack: { root: '/' }`; see References `[^probe-05]`). One recorded run of each library's `<Button component={Link}>` in a Server Component file, using `next` 16.5.2, `react` 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0 with `@emotion/react` and `@emotion/cache` 11.14.0, `@mantine/core` 9.9.1, and Node.js v24.22.1 ✅[^probe-05]. It repeats run 3 of the lab (Windows 11, see References) in the harness.

Input: two root layouts, Material UI's (`AppRouterCacheProvider` from `@mui/material-nextjs/v16-appRouter` around the children in `<body>`) and Mantine's (`@mantine/core/styles.css`, `ColorSchemeScript`, `mantineHtmlProps`, `MantineProvider`); one page per library in a file without `'use client'`; and `components/client-link.js`, Material UI's fix, which holds `'use client'`, `import Link from 'next/link'` and `export default Link`. The Material UI page:
```jsx
// Server Component file (no 'use client')
import Link from 'next/link';
import Button from '@mui/material/Button';

export default function Page() {
  return (
    <Button id="nav" component={Link} href="/mui-target" variant="contained">
      Go to target
    </Button>
  );
}
```
The Mantine page is the same with `import { Button } from '@mantine/core'`, `href="/mantine-target"`, and no `variant`.

| Build | Pages | Observed |
|---|---|---|
| 1 | Material UI, `Link` from `next/link` | `next build` exited with code 1 while prerendering `/mui-direct`: "Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server". …", pointing at `{id: "nav", component: function i, href: ..., variant: ..., children: ...}` ✅[^probe-05] |
| 2 | Mantine, `Link` from `next/link` | Exit 1 while prerendering `/mantine-direct`, the same error, pointing at `{id: "nav", component: function i, href: ..., children: ...}` ✅[^probe-05] |
| 3 | Both, `Link` from `components/client-link.js` | Exit 0, all 5 listed routes marked `○` (static; the legend line is omitted from stdout). Under `next start` both wrapped pages (`/mui-wrapped` and `/mantine-wrapped`) returned 200 with the button rendered as an anchor: `<a class="MuiButtonBase-root MuiButton-root …" tabindex="0" id="nav" href="/mui-target">` and `<a style="--button-color:var(--mantine-color-white)" class="… mantine-Button-root …" id="nav" href="/mantine-target">`. The Material UI page had one `<style data-emotion>` tag, in `<head>`, and none in `<body>` ✅[^probe-05] |
| 3, clicked in a browser | Both, `Link` from `components/client-link.js` | In a second probe, `probe-25` (Chromium headless shell 161.0.8219.4 driven by Playwright 1.66.1, the same library versions), a click on each button went to its target page, `/mui-target` (`MUI target`) and `/mantine-target` (`Mantine target`); a marker set on `window` before the click was still there, so there was no full page load, and the browser sent no request after the click ✅[^probe-25] |

So, on these versions, Mantine's direct form failed in a Server Component file just as Material UI's did, and Material UI's wrapper made both build and render ✅[^probe-05]. The lab run on Windows 11 got the same error for both direct pages and the same anchors with the wrapper, and there a click in headless Edge navigated to the target without a full page load ✅[^lab], as the click in Chromium did ✅[^probe-25]. Not run: a page file that itself starts with `'use client'`, `next dev`, and dynamically rendered pages.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `<Popover.Target>` in a file without `'use client'` | Mantine's example of it is marked "This will throw an error"; the `PopoverTarget` form and the same file with `'use client'` are both marked "No error" ✅[^mantine-next]. The guide's flat-form example passes bare text, `<PopoverTarget>Trigger</PopoverTarget>`; a lab run on `@mantine/core` 9.9.1 with next 16.5.2 got HTTP 500 for that exact code and a rendered page once the child was an element, recorded in `react/ui-libraries/set-up-mantine-in-the-app-router.md` (Verify) | Compound components cannot be used in Server Components ✅[^mantine-next] |
| `'use client'` placed high in the tree | Inside the client boundary, siblings become Client Components without a directive of their own; the Vercel post describes a component high up the tree becoming a Client Component as an approach for incremental adoption ✅[^vercel-mistakes] | All code in the client module sub-tree is sent to and run by the client ✅[^react-use-client] |
| `fallback={null}` on the `<Suspense>` around a URL-driven toolbar | The server HTML omits that subtree, and the content appears only after the client hydrates, which often causes layout shift; Material UI recommends a fallback whose size and structure approximate the final UI ✅[^mui-nextjs] | With no boundary at all around a component that calls `useSearchParams()`, Next.js may fail the build or report a missing Suspense boundary, depending on its version and on static versus dynamic rendering ✅[^mui-nextjs] |
| Collecting every rule into one `<style>` tag for the HTML | The React 18 working group's upgrade guide for CSS-in-JS libraries (a GitHub discussion, Rank 6) says this does not work for streaming, because not all style tags exist up front ✅[^react18-cssinjs] | Rules have to be emitted before the HTML they belong to, chunk by chunk ✅[^react18-cssinjs] |
| A library inserts style rules during render | The same guide warns that this recalculates all CSS rules against all DOM nodes every frame while React is rendering ("VERY slow"), and that conflicting rules start showing up before the content they belong to ✅[^react18-cssinjs] | The guide states no plans for a solution in React itself and prefers `<link rel="stylesheet">` for statically extracted styles plus inline styles for dynamic values ✅[^react18-cssinjs] |
| Next.js lists `emotion` as "currently working on support" but `@mui/material` as supported | Both lists are in the Next.js CSS-in-JS guide; `@mui/material` is among the libraries supported in Client Components in the `app` directory ✅[^next-cssinjs], and its default engine is Emotion ✅[^mui-sc] | For Material UI its own docs settle it: `AppRouterCacheProvider` collects its CSS during streaming ✅[^mui-nextjs]. The guide does not say what "working on support" covers |
| "Material UI now uses Pigment CSS" | Not by default: Material UI's current docs say it uses Emotion by default ✅[^mui-sc]. The Pigment CSS post (2024) called it early alpha and planned it as an incremental opt-in after upgrading to v6 ✅[^mui-pigment] | MUI recalls that the move from JSS to Emotion between v4 and v5 came with a painful migration, which it does not want to impose again ✅[^mui-pigment] |
| A Tailwind class name assembled at run time (`` `bg-${skill.bgColor}` ``) | One developer's report (2024, Rank 6): the production build kept only the classes it found in use, the interpolated ones were removed, and the deployed site showed a transparent background ✅[^devto-tw] | Tailwind generates CSS for the class names it finds by scanning files ✅[^tw-utility]. The report describes a purge step; no saved source says how v4's detection treats the same pattern |
| A UI library in `node_modules` styled with Tailwind classes | Its files are not scanned by default; add the path with `@source` in the CSS file ✅[^tw-v4] | Automatic detection ignores what `.gitignore` lists, such as `node_modules` ✅[^tw-v4] |

**Passing `next/link` to a component prop: settled for statically prerendered `next build` / `next start` of a Server Component file on next 16.5.2 (with react 19.3.1, `@mui/material` 9.6.0, `@mantine/core` 9.9.1) by the lab run and the harness probe (Worked example); ⚖️ open conflict for the cases neither the lab nor the probe ran (`next dev`, dynamically rendered pages, a `'use client'` page file, and other library versions).** Two Rank 1 pages, each about its own library, show different things, and no saved Rank 1 page settles it:
- Material UI: if passing Next.js `Link` to a Material UI `component` prop produces the error "Functions cannot be passed directly to Client Components" (the page's heading names Next.js v16), create a wrapper module with the `'use client'` directive that re-exports `Link`, and import that instead ✅[^mui-nextjs].
- Mantine: its Next.js guide passes `Link` directly, as `<Button component={Link} href="/hello">`, with no wrapper and no stated condition ✅[^mantine-next].

Neither page says in which kind of file (Server or Client Component) its example holds.

The recorded run is in Worked example above.

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Runtime CSS-in-JS (Emotion in Material UI and Chakra UI v3) | Chakra kept it to reduce the breaking-change surface and preserve the dynamic styling benefits ✅[^chakra-v3] | Theming through context keeps components on the client ✅[^mui-pigment]; Next.js describes an opt-in style registry wrapping the root layout’s children ✅[^next-cssinjs]; Material UI recommends its `AppRouterCacheProvider`, but does not require it ✅[^mui-nextjs] |
| Build-time CSS-in-JS (Pigment CSS) | For the same Material UI app built with Next.js, MUI observed First Load JS of 131 kB with Emotion against 104 kB with Pigment CSS (-20%), and total blocking time of 280 ms against 210 ms (-25%) ✅[^mui-pigment] | Early alpha in the 2024 announcement, which planned incremental opt-in after upgrading to v6 ✅[^mui-pigment]; Material UI’s current saved docs name Emotion as the default ✅[^mui-sc] |
| Utility classes compiled ahead of time (Tailwind CSS) | Only the styles actually needed end up in the stylesheet ✅[^tw-utility] | MUI ruled out atomic-class tools (Tailwind CSS, StyleX, Panda CSS) for its own engine, because it wants colocated styles and nested selectors at scale ✅[^mui-pigment] |
| Shipped CSS files and CSS Modules (Mantine) | Mantine calls CSS modules the most performant and flexible way of styling its components ✅[^mantine-styles] | The components still cannot be used as Server Components ✅[^mantine-next] |

The first and second rows are two projects' choices about their own engines, not a factual disagreement; the figures are MUI's, measured on its own demo, and were not reproduced here.

## Takeaways
- Ask of any UI library where its CSS is made; if the answer is "at run time", plan a registry or the library's own cache provider in the root layout. [rule-candidate]
- Put providers in a separate Client Component that renders `children`, so that pages below stay Server Components. [rule-candidate]
- Expect a library's components to be Client Components when they need context, even if the CSS is static.
- In Server Component files use the flat form of a compound component (`PopoverTarget`), or move the markup into a client file.
- With Material UI, if passing `next/link` to a `component` prop produces "Functions cannot be passed directly to Client Components", create a `'use client'` wrapper module that re-exports `Link` and import that instead ✅[^mui-nextjs]; Mantine's guide shows direct `Link` with no wrapper ✅[^mantine-next], so see Worked example and Edge cases for the open conflict and static-build test results.
- Write Tailwind class names out in full in source files; do not assemble them from parts at run time.

## Verification status
- Verified: 83 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/ui-libraries/ui-libraries-deep-dive.md` — the deep dive this doc was distilled from (research run of 2026-12-16; its saved source pages are under `research/react/ui-libraries-2026-12-16/cache/`).
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 3; raw output in `out/3-build-1-all-pages.txt`, `out/3-build-2-mui-direct.txt`, `out/3-build-3-wrapped-controls.txt`, `out/3-next-start-render.txt` and the two `out/3-click-*.txt` files): next 16.5.2 (Turbopack), react and react-dom 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0 with Emotion 11.14, `@mantine/core` and `@mantine/hooks` 9.9.1, `next build` and `next start`, clicks in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. It built each library's `<Button component={Link}>` page from a Server Component file with `Link` from `next/link` and from a `'use client'` re-export. `next dev`, dynamically rendered pages, and a `'use client'` page file were not run. Backs: Worked example and Edge cases (`next/link` in a component prop). [^lab]
- [`research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-05.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-05.js) — the `probe-05` block of `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/doc.md` (updated from `worked-react-claude` so `expect=` checks versions, exact error sentences and object shapes, all 5 static route marks, anchor structure without trailing space in `class`, and Emotion `<style>` counts), as `run-code-harness.mjs` extracted and ran it (run date 2026-12-19, external to `harness.json`): verify, one run in the image `kb-probe-reactlibs1:1.0.0` (next 16.5.2, `next.config.js` sets `turbopack: { root: '/' }`, react 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0, `@emotion/react` and `@emotion/cache` 11.14.0, `@mantine/core` 9.9.1, Node.js v24.22.1; `--network none` recorded in `runtimes.reactlibs1.sandbox`; `@emotion/styled` 11.14.1 and `@mantine/hooks` 9.9.1 are in `reactlibs1.Dockerfile` but are not imported or printed by `probe-05`). It writes the lab's run-3 layouts and pages as `.js` files, prints each `next build`'s exit code, `Compiled` line, and error lines (builds 1 and 2) or route table (build 3), the button's `<a>` tag (truncated to 260 characters) for `/mui-wrapped` and `/mantine-wrapped` under `next start`, the Emotion `<style data-emotion=>` tag count in `<head>` and `<body>` on `/mui-wrapped`, and a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/verdicts/round-1.harness.json`. Backs: Worked example, How it works (source walkthrough result). [^probe-05]
- [`research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-25.js`](../../../research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-25.js) — the `probe-25` block of `research/judge-leftovers-2026-12-19/browser-round-claude/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-reactbrowser1:1.0.0` (next 16.5.2 with Turbopack, react 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0, `@emotion/react` and `@emotion/cache` 11.14.0, `@emotion/styled` 11.14.1, `@mantine/core` and `@mantine/hooks` 9.9.1, Playwright 1.66.1 with Chromium headless shell 161.0.8219.4, Node.js 24.22.1, no network). It builds `probe-05`'s build 3, starts it, and in Chromium clicks each button, printing the URL and target text after the click, whether a marker set on `window` before it survived, and the requests sent after it, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/browser-round-claude/verdicts/round-2.harness.json`. Backs: Worked example (the click). [^probe-25]
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: `AppRouterCacheProvider`, the source walkthrough, `enableCssLayer`, the `Link` wrapper, the Suspense recommendation and fallback advice (How it works, Edge cases, Takeaways). [^mui-nextjs]
- [Using styled-components](https://mui.com/material-ui/integrations/styled-components/) — MUI, living. Rank 1. Backs: Emotion as Material UI's default, `styled()` injecting CSS. [^mui-sc]
- [A preview of Pigment CSS: the next generation of CSS-in-JS](https://mui.com/blog/introducing-pigment-css/) — MUI, 2024. Rank 1. Backs: context and Server Components, zero-runtime processing, the measured figures, alpha status, the rejected atomic-class tools. [^mui-pigment]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: styles imports, context requirement, `'use client'` entry points, compound components, `Link` passed directly (Summary, How it works, Edge cases, Trade-offs, Takeaways). [^mantine-next]
- [Styles overview](https://mantine.dev/styles/styles-overview/) — Mantine, living. Rank 1. Backs: CSS modules as the most performant and flexible way. [^mantine-styles]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: CSS generated from the classes found by scanning files, the compiled `hover:` rule. [^tw-utility]
- [Tailwind CSS v4.0](https://tailwindcss.com/blog/tailwindcss-v4) — Tailwind Labs, 2025. Rank 1. Backs: automatic content detection, `.gitignore`, `@source`, tokens as CSS variables. [^tw-v4]
- ['use client' directive](https://react.dev/reference/rsc/use-client) — React team, living. Rank 1. Backs: Server and Client Components, the directive's rules, third-party libraries, serializable props. [^react-use-client]
- [How to use CSS-in-JS libraries](https://nextjs.org/docs/app/guides/css-in-js) — Vercel / Next.js, living. Rank 1. Backs: the style registry, `useServerInsertedHTML`, streaming behaviour, the supported-libraries lists. [^next-cssinjs]
- [Announcing v3](https://chakra-ui.com/blog/announcing-v3) — Chakra UI, 2024. Rank 1. Backs: Chakra v3 keeping Emotion and runtime CSS-in-JS. [^chakra-v3]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel (Lee Robinson, VP of Developer Experience), 2024. Rank 4. Backs: context unsupported in Server Components, providers as a separate Client Component, siblings inside a client boundary. [^vercel-mistakes]
- [Library Upgrade Guide: &lt;style&gt; (most CSS-in-JS libs) · Discussion #110](https://github.com/reactwg/react-18/discussions/110) — React 18 working group, 2021. Rank 6. Backs: streaming and concurrent-rendering problems of runtime style insertion. [^react18-cssinjs]
- [Solved: Tailwind properties missing in production](https://dev.to/utk09/solved-tailwind-properties-missing-in-production-1ghc) — Utkarsh Tiwari on DEV, 2024. Rank 6. Backs: one report of interpolated class names missing in production. [^devto-tw]

## Related
- `react/ui-libraries/ui-library-families.md` — the four families and who owns behaviour, look and source code.
- `react/ui-libraries/ui-libraries-compared.md` — per-library notes on Server Components next to versions and rules.
- `react/ui-libraries/set-up-mantine-in-the-app-router.md` — the ordered steps for one library.
- `javascript/best-practices/browser-component-frameworks.md` — rule `JB-F9`: `'use client'` on interactive leaves.
- `nextjs/rendering-and-routing/` — Server and Client Components, layouts and streaming in the App Router.
- `react/core/` — rendering, context and Suspense.
