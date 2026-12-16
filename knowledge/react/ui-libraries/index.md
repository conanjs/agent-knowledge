---
schema: topic-index/v1
kind: subtopic
topic: react/ui-libraries
last-updated: 2026-12-16
---

# React UI libraries

The four families of React UI libraries for the web (unstyled or "headless" primitives, open code as shadcn/ui distributes it, full component libraries, utility CSS), who owns behaviour, accessibility, styling and upgrades in each, how their CSS is produced and what that requires under React Server Components in the Next.js App Router, and nine projects side by side with the versions and rules their own pages state. Not covered: any ranking or "best library" verdict, bundle-size comparisons beyond the figures one project publishes about itself, Ant Design, React Native kits, charting, data-grid and editor products, design tokens, form handling (see `react-hook-form/`), and a setup how-to for Material UI (its two setup steps are the worked example in `styling-and-server-components.md`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [ui-library-families.md](ui-library-families.md) | concept | The four families by the layer each takes over (behaviour and accessibility, look, source code), when each fits in its project's own words, and what "headless" and "open code" leave to you | verified |
| [styling-and-server-components.md](styling-and-server-components.md) | concept | Runtime CSS-in-JS versus static or build-time CSS, why context forces Client Components, the App Router style registry, where `'use client'` goes, compound components, and the open conflict about `next/link` as a component prop | verified |
| [ui-libraries-compared.md](ui-libraries-compared.md) | reference | Nine libraries side by side: family, package, version shown, styling, accessibility, upgrade model, App Router notes, and the rules each project states | verified |
| [set-up-mantine-in-the-app-router.md](set-up-mantine-in-the-app-router.md) | how-to | Mantine's six setup steps for the App Router, the check its guide gives, and fixes for compound components, mixed routers and tree shaking | verified |
| [ui-libraries-deep-dive.md](ui-libraries-deep-dive.md) | deep-dive | The research run of 2026-12-16 end to end: the families in the projects' words, styling and the style registry, worked setups, versions and rules, five misconceptions with their harm, and the conflicts between sources; synthesized into the four docs above | verified |

## References
- [React documentation](https://react.dev/) — Meta and the React team, living. Backs: subtopic scope.
- `research/react/ui-libraries-2026-12-16/` — the research run behind these docs: saved source pages, ledgers and the judge's verdicts.

## Related
- `react/core/` — components, rendering, context and Suspense.
- `nextjs/rendering-and-routing/` — Server and Client Components, layouts and streaming in the App Router.
- `javascript/best-practices/browser-component-frameworks.md` — rule `JB-F9`: `'use client'` on interactive leaves.
- `javascript/browser/web-components.md` — shadow DOM and slots, the browser's own component and style encapsulation.
- `react-hook-form/` — form state for forms built with these components.
