# Judge input: T-rvf4k6 judge: knowledge/react/ui-libraries/styling-and-server-components.md (commit aa5a49e0)

This file holds an excerpt of 1 doc(s) of the knowledge base, showing all lines added or changed by commit `aa5a49e0` (plus surrounding context lines where needed to interpret a changed block), under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] UI library styling and React Server Components
Doc D1: `knowledge/react/ui-libraries/styling-and-server-components.md` · type: concept · status: verified · applies-to: ["@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "Next.js 16 App Router (docs 16.5.2)", "React Server Components", "harness probe 2026-12-19: @mui/material 9.6.0 and @mantine/core 9.9.1 with next 16.5.2 and react 19.3.1 (image kb-probe-reactlibs1:1.0.0)"] · last-verified: 2026-12-16 · last-updated: 2026-12-19

## [D1] How it works
…
A walkthrough of the integration page: Material UI 9.6.0 in a Next.js App Router project, following Material UI's Next.js integration page ✅[^D1-mui-nextjs]. Of its steps, only step 2's layout was built and run, with `v16-appRouter` for Next.js 16, in the Worked example's probe; the install command of step 1 and steps 3 to 5 were not run:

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
3. Only for a custom font other than Roboto: create `src/theme.ts` with the `'use client'` directive, set `typography.fontFamily` to the font's CSS variable (`'var(--font-inter)'`), and render `<ThemeProvider theme={theme}>` inside the cache provider ✅[^D1-mui-nextjs].
4. Only when a styling solution other than Emotion customizes the components (CSS Modules, Tailwind CSS, plain CSS): pass `options={{ enableCssLayer: true }}`. Material UI's styles are then wrapped in a CSS `@layer mui` rule, which is overridden by anonymous-layer styles: CSS Modules, Tailwind CSS, or plain CSS that does not use `@layer` ✅[^D1-mui-nextjs].
5. For a page whose controls read the URL (`useSearchParams()` for filters, tabs, pagination): keep `page.tsx` a Server Component when possible and wrap only the client subtree that calls `useSearchParams` in `<Suspense>` ✅[^D1-mui-nextjs].

Result, as the page states it: during a server render the provider collects the CSS that MUI System generates while the HTML streams, and the styles are appended to `<head>` ✅[^D1-mui-nextjs]. In the Worked example's probe (next 16.5.2, `@mui/material-nextjs` 9.6.0), the Material UI page's one `<style data-emotion>` tag was in `<head>` ✅[^probe-05].

## [D1] Worked example
One recorded run of each library's `<Button component={Link}>` in a Server Component file, in the harness probe `probe-05` on 2026-12-19: next 16.5.2 (Turbopack), react 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0 with `@emotion/react` and `@emotion/cache` 11.14.0, `@mantine/core` 9.9.1, Node.js 24.22.1 on Linux, no network ✅[^probe-05]. It repeats run 3 of the lab (Windows 11, see References) in the harness.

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
The Mantine page is the same with `import { Button } from '@mantine/core'` and no `variant`.

| Build | Pages | Observed |
|---|---|---|
| 1 | Material UI, `Link` from `next/link` | `next build` exited with code 1 while prerendering `/mui-direct`: "Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server"", pointing at `{id: "nav", component: function i, href: ..., variant: ..., children: ...}` ✅[^probe-05] |
| 2 | Mantine, `Link` from `next/link` | Exit 1 while prerendering `/mantine-direct`, the same error, pointing at `{id: "nav", component: function i, href: ..., children: ...}` ✅[^probe-05] |
| 3 | Both, `Link` from `components/client-link.js` | Exit 0, every page `○ (Static)`. Under `next start` both pages returned 200 with the button rendered as an anchor: `<a class="MuiButtonBase-root MuiButton-root … " tabindex="0" id="nav" href="/mui-target">` and `<a style="--button-color:var(--mantine-color-white)" class="… mantine-Button-root … " id="nav" href="/mantine-target">`. The Material UI page had one `<style data-emotion>` tag, in `<head>`, and none in `<body>` ✅[^probe-05] |

So, on these versions, Mantine's direct form failed in a Server Component file just as Material UI's did, and Material UI's wrapper made both build and render ✅[^probe-05]. The lab run on Windows 11 got the same error for both direct pages and the same anchors with the wrapper, and there a click in headless Edge navigated to the target without a full page load ✅[^D1-lab]. Not run: a page file that itself starts with `'use client'`, `next dev`, and dynamically rendered pages; the probe had no browser, so the click rests on the lab alone.

## [D1] Edge cases
…
**Passing `next/link` to a component prop: settled for a Server Component file on next 16.5.2 by the lab run and the harness probe (Worked example); ⚖️ open conflict for the cases the lab did not run.** Two Rank 1 pages, each about its own library, show different things, and no saved Rank 1 page settles it:

## [D1] Takeaways
…
- In a Server Component file, pass `next/link` to a `component` prop through a `'use client'` module that re-exports it: on next 16.5.2 the direct form failed `next build` for both Material UI and Mantine in a lab run and in a harness probe (Worked example).

## References

### D1: `react/ui-libraries/styling-and-server-components.md`
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 3; raw output in `out/3-build-1-all-pages.txt`, `out/3-build-2-mui-direct.txt`, `out/3-build-3-wrapped-controls.txt`, `out/3-next-start-render.txt` and the two `out/3-click-*.txt` files): next 16.5.2 (Turbopack), react and react-dom 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0 with Emotion 11.14, `@mantine/core` and `@mantine/hooks` 9.9.1, `next build` and `next start`, clicks in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. It built each library's `<Button component={Link}>` page from a Server Component file with `Link` from `next/link` and from a `'use client'` re-export. `next dev` and a `'use client'` page file were not run. Backs: Worked example and Edge cases (`next/link` in a component prop). [^D1-lab]
- [`research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-05.js`](../../../research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-05.js) — the `probe-05` block of `research/judge-leftovers-2026-12-19/worked-react-claude/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-reactlibs1:1.0.0` (next 16.5.2 with Turbopack, react 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0, `@emotion/react` and `@emotion/cache` 11.14.0, `@emotion/styled` 11.14.1, `@mantine/core` and `@mantine/hooks` 9.9.1, Node.js 24.22.1, no network). It writes the lab's run-3 layouts and pages as `.js` files, prints each `next build`'s exit code and error lines, the button's tag in each page under `next start` and where the Emotion `<style>` tags sit, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/worked-react-claude/verdicts/round-1.harness.json`. Backs: Worked example, How it works (source walkthrough result). [^probe-05]
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: `AppRouterCacheProvider`, the source walkthrough, `enableCssLayer`, the `Link` wrapper, the Suspense recommendation and fallback advice. [^D1-mui-nextjs]
