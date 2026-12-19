# Judge input: Re-judge of commit 37d3e97f (Antigravity), primitives-in-server-components.md: every claim the commit added or changed in Problem, the Mental model artifact and the Worked example (HEAD 37d3e97f)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Unstyled primitive libraries and the server-client boundary
Doc D1: `knowledge/react/ui-libraries/primitives-in-server-components.md` · type: concept · status: verified · applies-to: ["radix-ui 1.8.4 (@radix-ui/react-dialog 1.3.4, @radix-ui/react-slot 1.5.3)", "@base-ui/react 1.9.0", "react-aria-components 1.23.0", "@headlessui/react 2.2.10", "React Server Components (react.dev reference, living)", "Next.js App Router", "harness probe 2026-12-19: @base-ui/react 1.9.0 and react-aria-components 1.23.0 with next 16.5.2 and react 19.3.1 (image kb-probe-reactlibs1:1.0.0)"]

## [D1] Problem
In an app built on React Server Components (RSC), the app is server-rendered by default, and `'use client'` is what opens a client part of the module tree ✅[^D1-react-use-client]. A component defined in a file with no directive, and that is not a transitive dependency of a client-marked module (imported by one, directly or through other modules), is therefore a Server Component ✅[^D1-react-use-client], and the same one-line import of a dialog behaves differently per library: for three of the four libraries here the component files read carry the directive ✅[^D1-radix-dialog][^D1-baseui-dialogroot][^D1-hui-dialog] (How it works, step 3), while for React Aria Components (whose entry file carries `import "client-only";` ✅[^D1-rac-index]), importing from a Server Component may need a client wrapper module ✅[^D1-react-use-client], such as page C's `Button` re-export in Worked example. Without knowing which case applies, developers either wrap every primitive in their own client file, which turns the wrapper's whole import subtree into client code ✅[^D1-react-use-client], or, from server code, they pass a render function to a primitive, which React does not support across the boundary unless it is a Server Function or exported from a client-marked module ✅[^D1-react-use-client].

## [D1] Mental model
…
**Artifact:** one server page that imports two libraries. The comments state what the published files show (How it works, step 3); Worked example builds this page:
```jsx
// app/settings/page.js: no 'use client' here, so this module is server code
import { Dialog } from '@base-ui/react/dialog';   // e.g. DialogRoot.mjs starts with 'use client'
import { Button } from 'react-aria-components';  // the entry file runs `import "client-only";`
```

## [D1] Worked example
Run date 2026-12-19; `run-code-harness.mjs` ran `probe-04` in a container with `--network none` (recorded in the harness JSON `runtimes.reactlibs1.sandbox`, kernel `6.18.58.1-microsoft-standard-WSL2`; `next.config.js` sets `turbopack: { root: '/' }`; see References `[^probe-04]`). One recorded run of a settings page, `app/settings/page.js`, a file with no `'use client'`, using `next` 16.5.2, `react` 19.3.1, `@base-ui/react` 1.9.0, `react-aria-components` 1.23.0, and Node.js v24.22.1 ✅[^probe-04]. The probe built the page five ways with `next build`, then ran `next start` and requested the pages that built (C and D).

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
Page A2: `Button` from `react-aria-components` alone (no Base UI `Dialog`), isolating `Button` from `Dialog`.
Page B: an accordion from `@base-ui/react/accordion` whose `Accordion.Header` gets the function form, `render={(props) => <h2 {...props} />}`. Base UI's docs show both forms of `render`, and render `<Accordion.Header render={<h2 />}>` to fit a page's heading levels ✅[^D1-baseui-composition].
Page C, the element-form fix: page A's dialog, the accordion with the element form `render={<h2 />}`, and `Button` imported from `./save-button`, a file that holds only `'use client'` and `export { Button } from 'react-aria-components'`.
Page D, the client-file fix for the `render` function: page A's dialog, `Button` from `./save-button`, and the same accordion with `render={(props) => <h2 {...props} />}` moved inside `./header-accordion`, a file starting with `'use client'`.

| Build | Observed |
|---|---|
| A | `next build` exited with code 1 while collecting configuration for `/settings`: `Failed to collect configuration for /settings`, caused by a `createContext is not a function` `TypeError`, with no `client-only` text ✅[^probe-04] |
| A2 | `next build` exited with code 1 with the same failure: `Failed to collect configuration for /settings`, `createContext is not a function`, no `client-only` text ✅[^probe-04] |
| B | `next build` exited with code 1 while prerendering `/settings`: "Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server".", pointing at `{render: function render, children: </>}` ✅[^probe-04] |
| C | `next build` exited with code 0, `○ /settings` (static); `GET /settings` returned 200 with the Base UI trigger `<button type="button" … aria-haspopup="dialog" aria-expanded="false">`, the accordion header as `<h2 data-orientation="vertical" …>` and React Aria's `<button class="react-aria-Button" … type="button" …>` ✅[^probe-04] |
| D | `next build` exited with code 0, `○ /settings` (static); `GET /settings` returned 200 with the same Base UI trigger, `<h2 data-orientation="vertical" …>`, and React Aria `<button class="react-aria-Button" … type="button" …>` ✅[^probe-04] |

What each result maps to:
- **The dialog.** It built in pages C and D straight from the server file. The `./dialog` subpath resolves to a file without the directive ✅[^D1-baseui-dialog-index] that re-exports the parts ✅[^D1-baseui-dialog-parts], including `./root/DialogRoot.mjs`, which starts with `'use client';` ✅[^D1-baseui-dialogroot] (How it works, step 3), and a server module may import components from a `'use client'` module ✅[^D1-react-use-client].
- **The React Aria button.** Pages A and A2 failed at build time, as the package's entry file announces with its comment on `import "client-only";` ✅[^D1-rac-index], but with a `createContext is not a function` error rather than a message naming `client-only` ✅[^probe-04]; the lab run in Edge cases records the same error. Through the `'use client'` re-export in pages C and D it built and rendered.
- **`render`.** The element form passed in page C, the function form failed in page B, and the function form inside `'use client'` `./header-accordion` passed in page D ✅[^probe-04]: a function that is neither a Server Function nor exported from a client-marked module is not a supported prop from a Server Component to a Client Component, while JSX is ✅[^D1-react-use-client]. A function form, or a class-name function such as the React Aria styling page's `<ListBoxItem className={({isSelected}) => isSelected ? 'selected' : 'unselected'}>` example ✅[^D1-ra-styling], belongs in a `'use client'` file.

So, on these versions, for `app/settings/page.js` (no `'use client'`, statically built; no server-only API was run to test server execution), the tested Base UI parts (`Dialog.Root`, `Dialog.Trigger`, and the `Accordion` parts above) built without a wrapper, React Aria's `Button` failed alone (A2) and built via `./save-button` (C, D), and the `render` function failed from server code (B) while passing as an element (C) or inside a `'use client'` file (D) ✅[^probe-04].

## References

### D1: `react/ui-libraries/primitives-in-server-components.md`
- [`research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-04.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-04.js) — the `probe-04` block of `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/doc.md` (updated from `worked-react-claude` to add isolated `Button`-only build A2, client-file `render`-function build D, `page B` output, and `expect=` checks for every reported value), as `run-code-harness.mjs` extracted and ran it (run date 2026-12-19, external to `harness.json`): verify, one run in the image `kb-probe-reactlibs1:1.0.0` (next 16.5.2, `next.config.js` sets `turbopack: { root: '/' }`, react 19.3.1, `@base-ui/react` 1.9.0, `react-aria-components` 1.23.0, Node.js v24.22.1; `--network none` recorded in `runtimes.reactlibs1.sandbox`). It writes `next.config.js`, `app/layout.js`, `app/settings/save-button.js`, `app/settings/header-accordion.js`, and `app/settings/page.js` five ways (A, A2, B, C, D); prints `versions:`, `page B`, selected regex-matched lines (dropping stack traces and extra lines) from each `next build` with its exit code, the trigger, header and button tags of `GET /settings` under `next start` for builds C and D, and a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-04]
- ['use client' directive](https://react.dev/reference/rsc/use-client) — React team, living. Rank 1. Backs: Summary, Problem, How it works 1–3 and 5, Worked example, Edge cases, Trade-offs. [^D1-react-use-client]
- [Composition (Base UI)](https://base-ui.com/react/handbook/composition) — Base UI, living. Rank 1. Backs: How it works 4, Worked example. [^D1-baseui-composition]
- [Styling (React Aria)](https://react-spectrum.adobe.com/react-aria/styling.html) — Adobe, living. Rank 1. Backs: How it works 4, Worked example. [^D1-ra-styling]
- [@radix-ui/react-dialog@1.3.4 dist/index.mjs](https://unpkg.com/@radix-ui/react-dialog@1.3.4/dist/index.mjs) — Radix, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2, 3 and 6, Edge cases. [^D1-radix-dialog]
- [@base-ui/react@1.9.0 dialog/index.mjs](https://unpkg.com/@base-ui/react@1.9.0/dialog/index.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: How it works 3, Worked example. [^D1-baseui-dialog-index]
- [@base-ui/react@1.9.0 dialog/index.parts.mjs](https://unpkg.com/@base-ui/react@1.9.0/dialog/index.parts.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: How it works 3, Worked example. [^D1-baseui-dialog-parts]
- [@base-ui/react@1.9.0 dialog/root/DialogRoot.mjs](https://unpkg.com/@base-ui/react@1.9.0/dialog/root/DialogRoot.mjs) — Base UI, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 3, Worked example. [^D1-baseui-dialogroot]
- [react-aria-components@1.23.0 dist/exports/index.mjs](https://unpkg.com/react-aria-components@1.23.0/dist/exports/index.mjs) — Adobe, npm package file, fetched 2026. Rank 1. Backs: Summary, Problem, How it works 3 and 7, Worked example, Trade-offs. [^D1-rac-index]
- [@headlessui/react@2.2.10 dist/components/dialog/dialog.js](https://unpkg.com/@headlessui/react@2.2.10/dist/components/dialog/dialog.js) — Tailwind Labs, npm package file, fetched 2026. Rank 1. Backs: Summary, How it works 2, 3 and 6, Edge cases. [^D1-hui-dialog]
