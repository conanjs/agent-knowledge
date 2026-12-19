# Plan: headless UI primitives and React Server Components

Run: `research/react/primitives-in-server-components-2026-12-16/` · requested 2026-12-16 · tracker item T-33hcp5 (gaps of the React topic).

## Question
How do headless (unstyled) UI primitive libraries behave with React Server Components (RSC) in the Next.js App Router?
- Can their components be imported into a Server Component file (a file with no `'use client'`)?
- Which libraries ship a `'use client'` directive in their published package files, and at which entry points?
- Which parts need state, context or effects and therefore render as Client Components?
- What can be rendered on the server: static markup, and slot props such as Radix `asChild` and Base UI `render`, including what kinds of child they accept across the server-client boundary?
- What each library's own docs recommend for the App Router: wrapper files, client-only boundaries, server-side rendering (SSR) and generated ids (hydration).

Libraries and versions on 2026-12-16 (from the request; workers confirm each from the registry or the package file): `radix-ui` 1.8.4, `@base-ui/react` 1.9.0, `react-aria-components` 1.23.0, `@headlessui/react` 2.2.10; Next.js 16.5.2; React 19.3.1.

## Profiles and sub-questions
V limited this run to two profiles to keep it small.

- **taxonomy: not run.** Step 2 is skipped. The terms passed to both workers are the ones `knowledge/` already uses for the same things (checked in `react/ui-libraries/` and `nextjs/rendering-and-routing/server-and-client-components.md`): Server Component, Client Component, `'use client'` directive, client boundary (module dependency tree), serializable props, unstyled primitive ("headless"), compound component, provider, hydration, server-side rendering (SSR). New terms the workers meet in the libraries' own docs (`asChild`, `Slot`, `render` prop, `SSRProvider`, `useId`) are recorded with the page that defines them, not assumed.
- **practitioner: not run.**
- **ground-truth** must find, for each of the four libraries, what its own docs (Rank 1) state about: Server Components or the Next.js App Router; whether its components are Client Components and why (state, context, effects, refs); its composition prop (Radix `asChild` / `Slot`, Base UI `render`, React Aria render props and slots, Headless UI `as`) and the conditions it puts on the child (element type, forwarding refs, spreading props); SSR and generated ids (React Aria's SSR page: `SSRProvider`, React 18+ `useId`; any equivalent in the others). Also the React reference rules that decide the answer: a library with its own `'use client'` markers is usable directly from a Server Component; props crossing the boundary must be serializable; JSX passed as `children` is rendered on the server — cited only as far as this doc needs them, linking to the KB doc that already holds them.
- **pitfall** must find: the top of the published entry files of each package at the stated version (npm or unpkg; a package file counts as Rank 1 source code of the project) and whether each starts with `'use client'`, per entry point; issues and discussions in each repository about Server Components (errors such as "createContext only works in Client Components", functions passed to Client Components, `asChild` / `render` with a Server Component child, id hydration mismatches). It must state, refute with a source, and give the harm of these misconceptions:
  1. "headless primitives cannot be used from a Server Component file at all";
  2. "wrapping every primitive in my own `'use client'` file is required";
  3. "`asChild` / `render` props work across the server-client boundary with any child".
  For each, what holds instead (and, for a practice, what to do instead), and for which library and version.

## Out of scope
- Library families, styling engines, the style registry, compound components in Mantine, the `next/link` component-prop conflict: `knowledge/react/ui-libraries/styling-and-server-components.md`, `ui-library-families.md`, `ui-libraries-compared.md` (whose Server Components table says no saved page states the behaviour of Radix, Base UI, React Aria or Headless UI: this run fills that cell).
- The general Server/Client Component model, composition through `children`, context providers, third-party components without `'use client'`: `knowledge/nextjs/rendering-and-routing/server-and-client-components.md`.
- Styled libraries (Material UI, Mantine, Chakra UI), shadcn/ui's generated files (only where a primitive's own doc points to it), React Native, accessibility audits, bundle-size measurement, a setup how-to.

## Doc settings
- `topic:` `react/ui-libraries`
- `MODE:` full-verified
- `CAP:` 4 sources per profile
- Workers back off on rate limits (other sessions fetch at the same time); no hard retries.

## Seeds (workers confirm each)
- **ground-truth:** https://www.radix-ui.com/primitives/docs/overview/introduction , https://base-ui.com/react/overview/quick-start , https://react-spectrum.adobe.com/react-aria/ssr.html , https://headlessui.com/
- **pitfall:** the published entry files of `radix-ui@1.8.4`, `@base-ui/react@1.9.0`, `react-aria-components@1.23.0`, `@headlessui/react@2.2.10` on npm or unpkg (exact file paths to be found by the worker from each `package.json` `exports`); issues about Server Components in the repositories `radix-ui/primitives`, `mui/base-ui`, `adobe/react-spectrum`, `tailwindlabs/headlessui`.
- **Probes (step 5):** if Docker is available, a `node24` probe may import each package's entry file and print whether its first statement is `'use client'`, as an observation for those versions only.

## Token estimate
- 2 workers at CAP 4: about 2 × 135k = 270k.
- Orchestrator (merge, reading passages, writing, scripts): about 150k.
- Judge: about 60 claims × 2,600 = about 156k per round; 1 round expected, up to 3 with 2 patch rounds (about 470k).
- Total: about 580k with one judge round, up to about 890k with two patch rounds.
