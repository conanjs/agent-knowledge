# Phase-2 judge input: commit 55a0f674 excerpts (2 docs of knowledge/react/)

Phase-2 check of the React judge leftovers fixed in commit 55a0f674. This file holds only the passages added, changed, or moved by commit 55a0f674 (plus surrounding context lines/table headers/heading names and the References entries those lines cite). Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the exact claims to ground, each with its doc, doc_line, and the earlier finding it replaces (or null for a new/updated passage without an earlier claim id).

## [D1] Unstyled primitive libraries and the server-client boundary
Doc D1: `knowledge/react/ui-libraries/primitives-in-server-components.md` · type: concept · status: verified · applies-to: ["radix-ui 1.8.4 (@radix-ui/react-dialog 1.3.4, @radix-ui/react-slot 1.5.3)", "@base-ui/react 1.9.0", "react-aria-components 1.23.0", "@headlessui/react 2.2.10", "React Server Components (react.dev reference, living)", "Next.js App Router"] · earlier group: `react/g-primitives-in-server-components-r3`

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| Generated ids in Radix, Base UI or Headless UI | No saved page of these three describes an `SSRProvider` equivalent or an id hydration rule | React Aria documents its own rule: `SSRProvider` is required for server rendering with React 16 or 17, and unnecessary with React 18 or newer ✅[^D1-ra-ssrprovider] |

## [D2] UI library styling and React Server Components
Doc D2: `knowledge/react/ui-libraries/styling-and-server-components.md` · type: concept · status: verified · applies-to: ["@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3", "Chakra UI v3", "Next.js 16 App Router (docs 16.5.2)", "React Server Components"] · earlier group: `react/g-ui-libraries-r3-1`

## [D2] How it works
…
### Source walkthrough: Material UI integration
A walkthrough of the integration page: Material UI 9.6.0 in a Next.js App Router project, following Material UI's Next.js integration page ✅[^D2-mui-nextjs] (the build and its output were not run for this doc):
…
Result, as the page states it: during a server render the provider collects the CSS that MUI System generates while the HTML streams, and the styles are appended to `<head>` ✅[^D2-mui-nextjs].

## [D2] Worked example
In the lab run (next 16.5.2 with Turbopack, react 19.3.1, `@mui/material` 9.6.0 with `AppRouterCacheProvider`, `@mantine/core` 9.9.1 with `MantineProvider`), each library's `<Button component={Link} href=...>` sat in a page file without `'use client'`, with `Link` imported from `next/link`. `next build` failed with exit code 1 for both, while prerendering the page: "Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server"", pointing at `component: function i` ✅[^D2-lab]. With `Link` imported instead from a `'use client'` module that re-exports it (Material UI's fix), both builds passed, both pages returned HTTP 200 with the button rendered as `<a ... href="/...-target">`, and a click in headless Edge navigated to the target without a full page load ✅[^D2-lab]. So, on these versions, Mantine's direct form failed in a Server Component file and Material UI's wrapper was needed for both libraries. Not run: a page file that itself starts with `'use client'`, `next dev`, and dynamically rendered pages.

## [D2] Edge cases
…
**Passing `next/link` to a component prop: settled for a Server Component file on next 16.5.2 by the lab run (Worked example); ⚖️ open conflict for the cases the lab did not run.** Two Rank 1 pages, each about its own library, show different things, and no saved Rank 1 page settles it:
…
The recorded run is in Worked example above.

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Runtime CSS-in-JS (Emotion in Material UI and Chakra UI v3) | Chakra kept it to reduce the breaking-change surface and preserve the dynamic styling benefits ✅[^D2-chakra-v3] | Theming through context keeps components on the client ✅[^D2-mui-pigment]; Next.js describes an opt-in style registry wrapping the root layout’s children ✅[^D2-next-cssinjs]; Material UI recommends its `AppRouterCacheProvider`, but does not require it ✅[^D2-mui-nextjs] |
| Build-time CSS-in-JS (Pigment CSS) | For the same Material UI app built with Next.js, MUI observed First Load JS of 131 kB with Emotion against 104 kB with Pigment CSS (-20%), and total blocking time of 280 ms against 210 ms (-25%) ✅[^D2-mui-pigment] | Early alpha in the 2024 announcement, which planned incremental opt-in after upgrading to v6 ✅[^D2-mui-pigment]; Material UI’s current saved docs name Emotion as the default ✅[^D2-mui-sc] |

## [D2] Takeaways
…
- In a Server Component file, pass `next/link` to a `component` prop through a `'use client'` module that re-exports it: on next 16.5.2 the direct form failed `next build` for both Material UI and Mantine in one lab run (Worked example).

## References

### D1: `react/ui-libraries/primitives-in-server-components.md`
- [SSRProvider (React Aria)](https://react-spectrum.adobe.com/react-aria/SSRProvider.html) — Adobe, living. Rank 1. Backs: How it works 6–7, Edge cases. [^D1-ra-ssrprovider]

### D2: `react/ui-libraries/styling-and-server-components.md`
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 3; raw output in `out/3-build-1-all-pages.txt`, `out/3-build-2-mui-direct.txt`, `out/3-build-3-wrapped-controls.txt`, `out/3-next-start-render.txt` and the two `out/3-click-*.txt` files): next 16.5.2 (Turbopack), react and react-dom 19.3.1, `@mui/material` and `@mui/material-nextjs` 9.6.0 with Emotion 11.14, `@mantine/core` and `@mantine/hooks` 9.9.1, `next build` and `next start`, clicks in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. It built each library's `<Button component={Link}>` page from a Server Component file with `Link` from `next/link` and from a `'use client'` re-export. `next dev` and a `'use client'` page file were not run. Backs: Worked example and Edge cases (`next/link` in a component prop). [^D2-lab]
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: `AppRouterCacheProvider`, the source walkthrough, `enableCssLayer`, the `Link` wrapper, the Suspense recommendation and fallback advice. [^D2-mui-nextjs]
- [Using styled-components](https://mui.com/material-ui/integrations/styled-components/) — MUI, living. Rank 1. Backs: Emotion as Material UI's default, `styled()` injecting CSS. [^D2-mui-sc]
- [A preview of Pigment CSS: the next generation of CSS-in-JS](https://mui.com/blog/introducing-pigment-css/) — MUI, 2024. Rank 1. Backs: context and Server Components, zero-runtime processing, the measured figures, alpha status, the rejected atomic-class tools. [^D2-mui-pigment]
- [How to use CSS-in-JS libraries](https://nextjs.org/docs/app/guides/css-in-js) — Vercel / Next.js, living. Rank 1. Backs: the style registry, `useServerInsertedHTML`, streaming behaviour, the supported-libraries lists. [^D2-next-cssinjs]
- [Announcing v3](https://chakra-ui.com/blog/announcing-v3) — Chakra UI, 2024. Rank 1. Backs: Chakra v3 keeping Emotion and runtime CSS-in-JS. [^D2-chakra-v3]
