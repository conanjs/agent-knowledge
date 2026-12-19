# Judge input: Re-judge of commit 37d3e97f (Antigravity), styling-and-server-components.md: every claim the commit added or changed in How it works, the Worked example, Edge cases and Takeaways, plus the claims that cite the rerun probe-05 (HEAD 37d3e97f)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] UI library styling and React Server Components
Doc D1: `knowledge/react/ui-libraries/styling-and-server-components.md` · type: concept · status: verified · applies-to: ["@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "Next.js 16 App Router (docs 16.5.2)", "React Server Components", "harness probe 2026-12-19: @mui/material 9.6.0 and @mantine/core 9.9.1 with next 16.5.2 and react 19.3.1 (image kb-probe-reactlibs1:1.0.0)", "harness probe 2026-12-19 in a browser: the same versions in Chromium headless shell 161.0.8219.4 with Playwright 1.66.1 (image kb-probe-reactbrowser1:1.0.0)"]

## [D1] How it works
…
A walkthrough of the integration page: Material UI 9.6.0 in a Next.js App Router project, following Material UI's Next.js integration page ✅[^D1-mui-nextjs]. Of its steps, only step 2's layout was built and run, with `v16-appRouter` for Next.js 16 (written as JavaScript route-group `app/(mui)/layout.js` with `{ children }` rather than TypeScript `app/layout.tsx` with `props.children`), in the Worked example's probe [^probe-05]; the install command of step 1 and steps 3 to 5 were not run:
…
Result, as the page states it: during a server render the provider collects the CSS that MUI System generates while the HTML streams, and the styles are appended to `<head>` ✅[^D1-mui-nextjs]. In the Worked example's probe (next 16.5.2, `@mui/material-nextjs` 9.6.0), the Material UI page's one `<style data-emotion>` tag was in `<head>` ✅[^probe-05].

## [D1] Worked example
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

So, on these versions, Mantine's direct form failed in a Server Component file just as Material UI's did, and Material UI's wrapper made both build and render ✅[^probe-05]. The lab run on Windows 11 got the same error for both direct pages and the same anchors with the wrapper, and there a click in headless Edge navigated to the target without a full page load ✅[^D1-lab], as the click in Chromium did ✅[^probe-25]. Not run: a page file that itself starts with `'use client'`, `next dev`, and dynamically rendered pages.

## [D1] Edge cases
…
**Passing `next/link` to a component prop: settled for statically prerendered `next build` / `next start` of a Server Component file on next 16.5.2 (with react 19.3.1, `@mui/material` 9.6.0, `@mantine/core` 9.9.1) by the lab run and the harness probe (Worked example); ⚖️ open conflict for the cases neither the lab nor the probe ran (`next dev`, dynamically rendered pages, a `'use client'` page file, and other library versions).** Two Rank 1 pages, each about its own library, show different things, and no saved Rank 1 page settles it:
- Material UI: if passing Next.js `Link` to a Material UI `component` prop produces the error "Functions cannot be passed directly to Client Components" (the page's heading names Next.js v16), create a wrapper module with the `'use client'` directive that re-exports `Link`, and import that instead ✅[^D1-mui-nextjs].
- Mantine: its Next.js guide passes `Link` directly, as `<Button component={Link} href="/hello">`, with no wrapper and no stated condition ✅[^D1-mantine-next].

Neither page says in which kind of file (Server or Client Component) its example holds.

## [D1] Takeaways
…
- With Material UI, if passing `next/link` to a `component` prop produces "Functions cannot be passed directly to Client Components", create a `'use client'` wrapper module that re-exports `Link` and import that instead ✅[^D1-mui-nextjs]; Mantine's guide shows direct `Link` with no wrapper ✅[^D1-mantine-next], so see Worked example and Edge cases for the open conflict and static-build test results.

## References

### D1: `react/ui-libraries/styling-and-server-components.md`
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 3; raw output in `out/3-build-1-all-pages.txt`, `out/3-build-2-mui-direct.txt`, `out/3-build-3-wrapped-controls.txt`, `out/3-next-start-render.txt` and the two `out/3-click-*.txt` files): next 16.5.2 (Turbopack), react and react-dom 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0 with Emotion 11.14, `@mantine/core` and `@mantine/hooks` 9.9.1, `next build` and `next start`, clicks in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. It built each library's `<Button component={Link}>` page from a Server Component file with `Link` from `next/link` and from a `'use client'` re-export. `next dev`, dynamically rendered pages, and a `'use client'` page file were not run. Backs: Worked example and Edge cases (`next/link` in a component prop). [^D1-lab]
- [`research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-05.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-05.js) — the `probe-05` block of `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/doc.md` (updated from `worked-react-claude` so `expect=` checks versions, exact error sentences and object shapes, all 5 static route marks, anchor structure without trailing space in `class`, and Emotion `<style>` counts), as `run-code-harness.mjs` extracted and ran it (run date 2026-12-19, external to `harness.json`): verify, one run in the image `kb-probe-reactlibs1:1.0.0` (next 16.5.2, `next.config.js` sets `turbopack: { root: '/' }`, react 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0, `@emotion/react` and `@emotion/cache` 11.14.0, `@mantine/core` 9.9.1, Node.js v24.22.1; `--network none` recorded in `runtimes.reactlibs1.sandbox`; `@emotion/styled` 11.14.1 and `@mantine/hooks` 9.9.1 are in `reactlibs1.Dockerfile` but are not imported or printed by `probe-05`). It writes the lab's run-3 layouts and pages as `.js` files, prints each `next build`'s exit code, `Compiled` line, and error lines (builds 1 and 2) or route table (build 3), the button's `<a>` tag (truncated to 260 characters) for `/mui-wrapped` and `/mantine-wrapped` under `next start`, the Emotion `<style data-emotion=>` tag count in `<head>` and `<body>` on `/mui-wrapped`, and a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/verdicts/round-1.harness.json`. Backs: Worked example, How it works (source walkthrough result). [^probe-05]
- [`research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-25.js`](../../../research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-25.js) — the `probe-25` block of `research/judge-leftovers-2026-12-19/browser-round-claude/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-reactbrowser1:1.0.0` (next 16.5.2 with Turbopack, react 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0, `@emotion/react` and `@emotion/cache` 11.14.0, `@emotion/styled` 11.14.1, `@mantine/core` and `@mantine/hooks` 9.9.1, Playwright 1.66.1 with Chromium headless shell 161.0.8219.4, Node.js 24.22.1, no network). It builds `probe-05`'s build 3, starts it, and in Chromium clicks each button, printing the URL and target text after the click, whether a marker set on `window` before it survived, and the requests sent after it, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/browser-round-claude/verdicts/round-2.harness.json`. Backs: Worked example (the click). [^probe-25]
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: `AppRouterCacheProvider`, the source walkthrough, `enableCssLayer`, the `Link` wrapper, the Suspense recommendation and fallback advice (How it works, Edge cases, Takeaways). [^D1-mui-nextjs]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: styles imports, context requirement, `'use client'` entry points, compound components, `Link` passed directly (Summary, How it works, Edge cases, Trade-offs, Takeaways). [^D1-mantine-next]
