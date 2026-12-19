// Prints the first line of each library entry file the lab imports from (and of the file
// that defines the component), and whether the file starts with a 'use client' directive.
import { readFileSync, existsSync } from 'node:fs'

const files = [
  ['radix-ui (root entry, `import { Dialog } from "radix-ui"`)', 'node_modules/radix-ui/dist/index.mjs'],
  ['@radix-ui/react-dialog (what radix-ui re-exports as Dialog)', 'node_modules/@radix-ui/react-dialog/dist/index.mjs'],
  ['@base-ui/react/dialog (entry, `import { Dialog } from "@base-ui/react/dialog"`)', 'node_modules/@base-ui/react/dialog/index.mjs'],
  ['@base-ui/react/dialog/index.parts.mjs', 'node_modules/@base-ui/react/dialog/index.parts.mjs'],
  ['@base-ui/react/dialog/root/DialogRoot.mjs', 'node_modules/@base-ui/react/dialog/root/DialogRoot.mjs'],
  ['@base-ui/react/dialog/trigger/DialogTrigger.mjs', 'node_modules/@base-ui/react/dialog/trigger/DialogTrigger.mjs'],
  ['react-aria-components (root entry, exports["."].import)', 'node_modules/react-aria-components/dist/exports/index.mjs'],
  ['react-aria-components/dist/private/Button.mjs (what the root entry re-exports as Button)', 'node_modules/react-aria-components/dist/private/Button.mjs'],
  ['@headlessui/react (root entry, exports["."].import)', 'node_modules/@headlessui/react/dist/headlessui.esm.js'],
  ['@headlessui/react/dist/components/menu/menu.js', 'node_modules/@headlessui/react/dist/components/menu/menu.js'],
]
for (const [label, file] of files) {
  if (!existsSync(file)) { console.log(`${label}\n  ${file}: NOT FOUND\n`); continue }
  const text = readFileSync(file, 'utf8')
  const first = text.split('\n')[0]
  const starts = /^\s*['"]use client['"]/.test(text)
  console.log(`${label}\n  file: ${file}\n  first line (first 160 chars): ${first.slice(0, 160)}\n  starts with 'use client': ${starts}\n`)
}
