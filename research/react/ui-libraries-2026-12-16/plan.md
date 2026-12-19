# Plan: React UI library families (research run 2026-12-16)

## Question

What are the main families of React UI libraries, and when does each fit?

1. **Headless primitives:** Radix UI (`radix-ui` 1.8), Base UI (`@base-ui/react` 1.9), React Aria Components 1.23, Headless UI 2.2.
2. **Copy-in component sets:** shadcn/ui (CLI `shadcn` 4.24): code copied into the repo, the registry model.
3. **Full component suites:** MUI (`@mui/material` 9), Mantine 9, Ant Design, Chakra UI (current majors: workers confirm each).
4. **Utility CSS:** Tailwind CSS 4.3.

For each family: how it is built and styled (unstyled vs themed; runtime CSS-in-JS vs static CSS), who owns accessibility, how upgrades work, bundle and runtime cost as the projects themselves state it, and compatibility with React 19 Server Components and the Next.js 16 App Router (which parts need `'use client'`, the limits of runtime CSS-in-JS). Versions are npm `latest` on 2026-12-16; workers confirm each from the project's own release notes or package page.

## Sub-questions per profile

- **taxonomy:** Define the four families in the projects' own words and fix the terms the later workers use: "headless" / "unstyled" / "primitives", "copy-in" / "open code" / "registry" (shadcn/ui), "component suite" / "design system", "utility-first CSS", "runtime CSS-in-JS" vs "zero-runtime" / static CSS, "client component" / `'use client'`. Say which library belongs to which family and what each project calls itself, and confirm the current major and the npm `latest` of each library named above. Seeds: https://ui.shadcn.com/docs , https://www.radix-ui.com/primitives/docs/overview/introduction .
- **ground-truth:** From each project's official docs (or its docs source on GitHub when the site renders client-side): how components are styled (class names, data attributes, CSS variables, theme providers, Emotion or another engine), what accessibility each library says it handles (WAI-ARIA patterns, focus management, keyboard, screen readers) and what it leaves to the user, how upgrades and versions work (semver majors, codemods, migration guides; for shadcn/ui, how copied code is updated from the registry), what the projects state about bundle size or runtime cost, and the Next.js 16 App Router / React 19 Server Components integration each documents (`'use client'`, `AppRouterCacheProvider` or equivalent, style registries, which entry points are server-safe). Include the Next.js guide on CSS-in-JS in the App Router and the React docs on `'use client'`. Seeds: https://base-ui.com/react/overview/about , https://react-spectrum.adobe.com/react-aria/index.html , https://mui.com/material-ui/integrations/nextjs/ , https://mantine.dev/guides/next/ , https://tailwindcss.com/docs/styling-with-utility-classes , https://nextjs.org/docs/app/guides/css-in-js .
- **practitioner:** How teams choose and run these families in practice, from the projects' changelogs, release posts and maintainers' or established practitioners' write-ups: shadcn/ui CLI and registry changes (e.g. `shadcn` 4.x, Base UI as an alternative base to Radix), Tailwind CSS v4 changes (CSS-first config, the engine), suite majors' move away from runtime CSS-in-JS where they state it (MUI Pigment CSS or static CSS, Chakra v3, Ant Design's CSS variables / zero-runtime mode), and stated reasons for picking one family over another. Seeds: https://ui.shadcn.com/docs/changelog , https://tailwindcss.com/blog .
- **pitfall:** What goes wrong and the misconceptions, each refuted from a source with the harm of acting on it: (a) "copy-in components (shadcn/ui) need no maintenance"; (b) "a full suite works unchanged in Server Components"; (c) "headless means no accessibility work is left"; (d) "Tailwind is inline styles"; (e) "shadcn/ui is a component library you install as a dependency". Also: runtime CSS-in-JS with streaming SSR (style ordering, flash of unstyled content), `'use client'` spread too high in the tree, mixing two primitive libraries, Tailwind class purging / dynamic class names, and upgrade breaks. Seeds: none.

## Out of scope

- React Native UI kits, mobile, and non-React frameworks (Vue, Svelte, Angular ports of the same libraries).
- Charting, data-grid and rich-text editor libraries as separate products (mentioned only when a suite bundles them).
- Design tokens and design-system governance in general; Figma kits.
- Forms and validation: link `knowledge/react-hook-form/` instead.
- How React renders, hooks, `'use client'` placement in general: link `knowledge/javascript/best-practices/browser-component-frameworks.md` (rule `JB-F9`) and the `react/core/` and `nextjs/rendering-and-routing/` subtopics (being filled by parallel runs) instead of repeating them.
- Browser platform (DOM, focus, events, web components, shadow DOM): link `knowledge/javascript/browser/` instead.
- A ranking of "the best" library; benchmark numbers the doc cannot source to the projects themselves.

## Existing docs to link (`## Related`)

- `knowledge/javascript/best-practices/browser-component-frameworks.md` — `'use client'` at interactive leaves, render-only libraries in Server Components (`JB-F9`).
- `knowledge/javascript/browser/web-components.md` — shadow DOM, slots and styling encapsulation (contrast with React UI libraries).
- `knowledge/javascript/browser/forms-focus-and-selection.md` — focus behaviour the headless libraries manage.
- `knowledge/javascript/browser/index.md` — the browser platform.
- `knowledge/react-hook-form/index.md` — forms with these components.
- `knowledge/react/index.md`, `knowledge/nextjs/index.md` — sibling subtopics.

## Run settings

- **Doc topic:** `react/ui-libraries` (the folder exists with an empty index). Doc file: `RUN/doc.md`, a `deep-dive/v1`.
- **MODE:** `full-verified`.
- **CAP:** 4 sources per profile.
- **Seeds per profile:** taxonomy 2, ground-truth 6, practitioner 2, pitfall 0 (listed above). Note: the ground-truth seeds already exceed CAP 4; the worker keeps the 4 highest-ranked that answer its sub-question and may use a project's GitHub docs source when a docs site renders client-side.
- **Rate limits:** eight other sessions fetch at the same time; every worker is told to back off on rate limits instead of retrying hard.
- **Token estimate:** 4 workers × about 135k = about 540k; the doc kept to at most 80 ✅ claims, so one judge round ≈ 80 × 2,600 ≈ 210k; this orchestrator about 150k. Expected total about 900k with one judge round; up to about 1.3M with 2 patch rounds (3 judge rounds).
