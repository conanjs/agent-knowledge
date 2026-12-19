# Judge input: T-rvf4k6 judge: knowledge/react/ui-libraries/primitives-in-server-components.md (commit aa5a49e0)

This file holds an excerpt of 1 doc(s) of the knowledge base, showing all lines added or changed by commit `aa5a49e0` (plus surrounding context lines where needed to interpret a changed block), under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Unstyled primitive libraries and the server-client boundary
Doc D1: `knowledge/react/ui-libraries/primitives-in-server-components.md` · type: concept · status: verified · applies-to: ["radix-ui 1.8.4 (@radix-ui/react-dialog 1.3.4, @radix-ui/react-slot 1.5.3)", "@base-ui/react 1.9.0", "react-aria-components 1.23.0", "@headlessui/react 2.2.10", "React Server Components (react.dev reference, living)", "Next.js App Router", "harness probe 2026-12-19: @base-ui/react 1.9.0 and react-aria-components 1.23.0 with next 16.5.2 and react 19.3.1 (image kb-probe-reactlibs1:1.0.0)"] · last-verified: 2026-12-16 · last-updated: 2026-12-19

## [D1] Problem
In an app built on React Server Components (RSC), the app is server-rendered by default, and `'use client'` is what opens a client part of the module tree ✅[^D1-react-use-client]. A component defined in a file with no directive, and that is not a transitive dependency of a client-marked module (imported by one, directly or through other modules), is therefore a Server Component ✅[^D1-react-use-client], and the same one-line import of a dialog behaves differently per library: for three of the four libraries here the component files read carry the directive ✅[^D1-radix-dialog][^D1-baseui-dialogroot][^D1-hui-dialog] (How it works, step 3), while React Aria Components needs the client wrapper built in Worked example (page C). Without knowing which case applies, developers either wrap every primitive in their own client file, which turns the wrapper's whole import subtree into client code ✅[^D1-react-use-client], or, from server code, they pass a render function to a primitive, which React does not support across the boundary unless it is a Server Function or exported from a client-marked module ✅[^D1-react-use-client].

## [D1] Mental model
…
**Artifact:** one server page that imports two libraries. The comments state what the published files show (How it works, step 3); Worked example builds this page:
```tsx
// app/settings/page.tsx: no 'use client' here, so this module is server code
import { Dialog } from '@base-ui/react/dialog';   // the Dialog part files start with 'use client'
import { Button } from 'react-aria-components';  // the entry file runs `import "client-only";`
```

## [D1] How it works
…
   | Library @ version | A bare import resolves to | Where the client marker sits | From a Server Component file |
   |---|---|---|---|
   | `radix-ui` 1.8.4 | `./dist/index.mjs` for `import` ✅[^D1-radix-pkg], which starts with namespace imports such as `import * as Dialog from "@radix-ui/react-dialog";` and has no directive ✅[^D1-radix-index] | `@radix-ui/react-dialog` 1.3.4, the version `radix-ui` 1.8.4 pins ✅[^D1-radix-pkg], starts with `"use client";` ✅[^D1-radix-dialog]; `@radix-ui/react-slot` 1.5.3, also pinned ✅[^D1-radix-pkg], has no directive ✅[^D1-radix-slot] | Dialog parts carry their own marker; `Slot` does not (see Edge cases) |
   | `@base-ui/react` 1.9.0 | `./index.mjs`, and `./dialog/index.mjs` for the `./dialog` subpath ✅[^D1-baseui-pkg]; the root file re-exports each component folder with `export * from` and has no directive ✅[^D1-baseui-index] | `dialog/index.mjs` has none and re-exports the parts as the `Dialog` namespace ✅[^D1-baseui-dialog-index]; those parts come from files such as `./root/DialogRoot.mjs` ✅[^D1-baseui-dialog-parts], which starts with `'use client';`, as does `button/Button.mjs` ✅[^D1-baseui-dialogroot][^D1-baseui-button] | Dialog and Button carry their own marker |
   | `react-aria-components` 1.23.0 | `./dist/exports/index.mjs` for `import`, with `client-only` `^0.0.1` among the dependencies ✅[^D1-rac-pkg] | No `'use client'`; the root entry and `dist/exports/Button.mjs` both contain `import "client-only";` ✅[^D1-rac-index][^D1-rac-button-entry] | Build-time error, per the files' own comment ✅[^D1-rac-index][^D1-rac-button-entry] |

## [D1] Worked example
One recorded run of a settings page, `app/settings/page.js`, a file with no `'use client'`, in the harness probe `probe-04` on 2026-12-19: next 16.5.2 (Turbopack), react 19.3.1, `@base-ui/react` 1.9.0, `react-aria-components` 1.23.0, Node.js 24.22.1 on Linux, no network ✅[^probe-04]. The probe built the page three ways with `next build`, then ran `next start` and requested the page that built.

Page A, the page of this example: a Base UI dialog and a React Aria button imported straight into the server file.
```jsx
// app/settings/page.js: no 'use client' here, so this module is server code
import { Dialog } from '@base-ui/react/dialog';
import { Button } from 'react-aria-components';

export default function Page() {
  return (
    <main>
      <Dialog.Root>
        <Dialog.Trigger>Open settings</Dialog.Trigger>
      </Dialog.Root>
      <Button>Save</Button>
    </main>
  )
}
```
Page B: an accordion from `@base-ui/react/accordion` whose `Accordion.Header` gets the function form, `render={(props) => <h2 {...props} />}`. Base UI's docs show both forms of `render`, and render `<Accordion.Header render={<h2 />}>` to fit a page's heading levels ✅[^D1-baseui-composition].
Page C, the fix: page A's dialog, the accordion with the element form `render={<h2 />}`, and `Button` imported from `./save-button`, a file that holds only `'use client'` and `export { Button } from 'react-aria-components'`.

| Build | Observed |
|---|---|
| A | `next build` exited with code 1 while collecting page data: `Error: Failed to collect configuration for /settings`, `[cause]: TypeError: l.default.createContext is not a function` ✅[^probe-04] |
| B | `next build` exited with code 1 while prerendering `/settings`: "Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server"", pointing at `{render: function render, children: </>}` ✅[^probe-04] |
| C | `next build` exited with code 0, `/settings` `○ (Static)`; `GET /settings` returned 200 with the Base UI trigger `<button type="button" … aria-haspopup="dialog" aria-expanded="false">`, the accordion header as `<h2 data-orientation="vertical" …>` and React Aria's `<button class="react-aria-Button" … type="button" …>` ✅[^probe-04] |

What each result maps to:
- **The dialog.** It built in page C straight from the server file. The `./dialog` subpath resolves to a file without the directive whose parts come from files that start with `'use client'` (How it works, step 3), and a server module may import components from a `'use client'` module ✅[^D1-react-use-client].
- **The React Aria button.** Page A failed at build time, as the package's entry file announces with its comment on `import "client-only";` ✅[^D1-rac-index], but with a `createContext` error rather than a message naming `client-only` ✅[^probe-04]; the lab run in Edge cases records the same error. Through the `'use client'` re-export in page C it built and rendered.
- **`render`.** The element form passed in page C, and the function form failed in page B ✅[^probe-04]: a plain function is not a supported prop from a Server Component, while JSX is ✅[^D1-react-use-client]. A function form, or a class-name function such as the React Aria styling page's `<ListBoxItem className={({isSelected}) => isSelected ? 'selected' : 'unselected'}>` example ✅[^D1-ra-styling], belongs in a `'use client'` file.

So, on these versions, the page kept its own server code, the Base UI parts needed no wrapper, and only the React Aria button and the `render` function needed a `'use client'` file ✅[^probe-04].

## References

### D1: `react/ui-libraries/primitives-in-server-components.md`
- [`research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-04.js`](../../../research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-04.js) — the `probe-04` block of `research/judge-leftovers-2026-12-19/worked-react-claude/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-reactlibs1:1.0.0` (next 16.5.2 with Turbopack, react 19.3.1, `@base-ui/react` 1.9.0, `react-aria-components` 1.23.0, Node.js 24.22.1, no network). It writes `app/settings/page.js` three ways, prints pages A and C, each `next build`'s exit code and error lines, and the trigger, header and button tags of `GET /settings` under `next start`, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/worked-react-claude/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-04]
- ['use client' directive](https://react.dev/reference/rsc/use-client) — React team, living. Rank 1. Backs: Summary, Problem, How it works 1–3 and 5, Worked example, Edge cases, Trade-offs. [^D1-react-use-client]
- [Composition (Base UI)](https://base-ui.com/react/handbook/composition) — Base UI, living. Rank 1. Backs: How it works 4, Worked example. [^D1-baseui-composition]
- [Styling (React Aria)](https://react-spectrum.adobe.com/react-aria/styling.html) — Adobe, living. Rank 1. Backs: How it works 4, Worked example. [^D1-ra-styling]
- [radix-ui@1.8.4 package.json](https://unpkg.com/radix-ui@1.8.4/package.json) — Radix, npm package file, fetched 2026. Rank 1. Backs: How it works 3, the `import` entry and the pinned `@radix-ui/react-dialog` 1.3.4 and `@radix-ui/react-slot` 1.5.3. [^D1-radix-pkg]
- [radix-ui@1.8.4 dist/index.mjs](https://unpkg.com/radix-ui@1.8.4/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D1-radix-index]
- [@radix-ui/react-dialog@1.3.4 dist/index.mjs](https://unpkg.com/@radix-ui/react-dialog@1.3.4/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2, 3 and 6, Edge cases. [^D1-radix-dialog]
- [@radix-ui/react-slot@1.5.3 dist/index.mjs](https://unpkg.com/@radix-ui/react-slot@1.5.3/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: How it works 3–4, Edge cases. [^D1-radix-slot]
- [@base-ui/react@1.9.0 package.json](https://unpkg.com/@base-ui/react@1.9.0/package.json) — Base UI, npm package file, fetched 2026. Rank 1. Backs: How it works 3. [^D1-baseui-pkg]
- [@base-ui/react@1.9.0 index.mjs](https://unpkg.com/@base-ui/react@1.9.0/index.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D1-baseui-index]
- [@base-ui/react@1.9.0 dialog/index.mjs](https://unpkg.com/@base-ui/react@1.9.0/dialog/index.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: How it works 3. [^D1-baseui-dialog-index]
- [@base-ui/react@1.9.0 dialog/index.parts.mjs](https://unpkg.com/@base-ui/react@1.9.0/dialog/index.parts.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: How it works 3. [^D1-baseui-dialog-parts]
- [@base-ui/react@1.9.0 dialog/root/DialogRoot.mjs](https://unpkg.com/@base-ui/react@1.9.0/dialog/root/DialogRoot.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D1-baseui-dialogroot]
- [@base-ui/react@1.9.0 button/Button.mjs](https://unpkg.com/@base-ui/react@1.9.0/button/Button.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2–3. [^D1-baseui-button]
- [react-aria-components@1.23.0 package.json](https://unpkg.com/react-aria-components@1.23.0/package.json) — Adobe, npm package file, fetched 2026. Rank 1. Backs: How it works 3. [^D1-rac-pkg]
- [react-aria-components@1.23.0 dist/exports/index.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/exports/index.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: Summary, Problem, How it works 3 and 7, Worked example, Trade-offs. [^D1-rac-index]
- [react-aria-components@1.23.0 dist/exports/Button.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/exports/Button.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3. [^D1-rac-button-entry]
- [@headlessui/react@2.2.10 dist/components/dialog/dialog.js](https://unpkg.com/@headlessui/react@2.2.10/dist/components/dialog/dialog.js) — Tailwind Labs, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2, 3 and 6, Edge cases. [^D1-hui-dialog]
