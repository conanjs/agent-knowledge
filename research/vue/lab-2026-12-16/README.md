# Vue lab (2026-12-16)

Sources and raw outputs behind the `[^lab]` claims in `knowledge/vue/` (the how-to is `knowledge/vue/lab-setup.md`). Functional checks only: nothing here measures time. Each probe prints the Vue version it loaded; each output file starts with the Node.js version, the UTC time and the command.

## Versions

| Item | Version |
|---|---|
| Runtime | Node.js v24.22.1 (official Windows x64 build), npm 11.19.1, Windows 11 Pro x64, run natively (no container) |
| Vue | `vue` 3.5.47 (`@vue/compiler-dom`, `@vue/compiler-sfc`, `@vue/compiler-ssr`, `@vue/server-renderer`, `@vue/runtime-dom`, `@vue/reactivity` 3.5.47 as its dependencies) |
| Vue 3.6 release candidate | `vue36` = `npm:vue@3.6.0-rc.19`, `@vue/compiler-vapor` 3.6.0-rc.19 (with its own `@vue/compiler-dom` 3.6.0-rc.19) |
| Ecosystem | `vue-router` 5.7.1, `pinia` 4.1.0, `@vue/devtools-api` 8.2.1 (Pinia 4's peer) |
| Type checking | `vue-tsc` 3.4.2, `typescript` 6.0.3, `vue-component-type-helpers` 3.4.2; the project in `ts/` (`tsconfig.json`, three `.vue` files, `augment.ts`) |
| DOM | `jsdom` 31.3.0, installed as the global DOM by `src/dom.mjs` |

Imports of `vue` from an ES module in Node.js resolve to the development CommonJS build (`runtime-core.cjs.js`), so dev-only warnings are printed.

## Install and run

```console
$ npm install            # added 116 packages in 2m (then vue-tsc, typescript, vue-component-type-helpers)
$ node src/<probe>.mjs > out/<probe>.txt 2>&1
```

## Probes

| Probe | What it shows | Output |
|---|---|---|
| `src/reactivity.mjs` | `computed` laziness and caching; `pre`/`post`/`sync` watcher flush order; one `pre` callback for two writes in a tick; destructuring a `reactive()` vs `toRefs`; proxy identity; ref unwrapping in a reactive array vs object; `onWatcherCleanup` order | `out/reactivity.txt` |
| `src/compiler.mjs` | The render function `@vue/compiler-dom` 3.5.47 emits for a sample template: cached static `<p>` (`-1 /* CACHED */`), patch flags `3 /* TEXT, CLASS */`, `1 /* TEXT */`, `128 /* KEYED_FRAGMENT */`, blocks (`openBlock`/`createElementBlock`) | `out/compiler.txt` |
| `src/vapor.mjs` | What `@vue/compiler-vapor` 3.6.0-rc.19 emits for the same template: a `template()` HTML string, `renderEffect` setting class and text directly, `createIf` for `v-if`; no vnodes | `out/vapor.txt` |
| `src/hydration.mjs` | `renderToString` output, then hydration in jsdom with different client text: the warning, the error line and the DOM after hydration | `out/hydration.txt` |
| `src/pinia.mjs` | Destructuring a Pinia store vs `storeToRefs`; which keys `storeToRefs` returns | `out/pinia.txt` |
| `src/lifecycle.mjs` | Hook order of a parent and two children on mount, on a child's prop change and on unmount | `out/lifecycle.txt` |
| `src/components.mjs` | Which update hook sees new fallthrough attrs; `inject()` with no provider; `Teleport` to a target rendered later, with and without `defer`; `onMounted`/`onActivated`/`onDeactivated` under `KeepAlive` | `out/components.txt` |
| `src/sfc.mjs` | `compileScript` on `watch(destructuredProp)`; whether an empty `<script setup>` gets an inferred `__name` | `out/sfc.txt` |
| `src/reactivity-more.mjs` | Run with `vue` and with `vue36`: a computed with an unchanged value and a dependent effect; `watch(reactive)` with `deep` unset vs `false`; watcher and component update order in one tick; `triggerRef` and a child prop; a getter returning an array vs an array of getters; `in`/`hasOwnProperty` tracking and `Object.defineProperty`; `onWatcherCleanup` after `await`; `effectScope` | `out/reactivity-more-vue.txt`, `out/reactivity-more-vue36.txt` |
| `src/compiler-flags.mjs` | The patch flag for each kind of binding; when consecutive static elements become one `createStaticVNode`. One case compiled again in full with `node -e` (which vnode carries `TEXT` when text has an element sibling) | `out/compiler-flags.txt`, `out/compiler-text-sibling.txt` |
| `src/diff.mjs` | Keyed vs unkeyed list update: which DOM nodes are kept and how many inserts/removes; the patch flag of a hand-written slot through `renderSlot` | `out/diff.txt` |
| `src/vif-vfor.mjs` | `v-if` and `v-for` on one element with the item in the condition | `out/vif-vfor.txt` |
| `src/vapor-more.mjs` | Vapor output for single- and multi-root `v-for`, `v-memo`, `@click` and `@click.delegate` | `out/vapor-more.txt` |
| `src/ssr.mjs` | Hydration mismatches with `h()` render functions, development and production builds: bound class and attribute, `data-allow-mismatch` on a grandparent and as a list, several mismatches, `useId()`, identical `innerHTML` | `out/ssr-dev.txt`, `out/ssr-prod.txt` |
| `src/ssr-template.mjs` | The same with templates compiled at runtime: bound `:class`, `:data-v`, `<input :value>`, `v-html` identical and different | `out/ssr-template-dev.txt`, `out/ssr-template-prod.txt` |
| `src/router.mjs` | Vue Router 5.7.1 with memory history: guard and hook order on one navigation and on a param-only change; guard returning `false`, a path, throwing; a guard that declares `next` and returns a value | `out/router.txt` |
| `src/pinia-more.mjs` | `useStore()` before `app.use(pinia)`; `$subscribe` flush after `$patch` and a direct mutation; a getter returning a function | `out/pinia-more.txt` |
| `src/pinia-cjs.cjs` | CommonJS `require('pinia')` of the ESM-only Pinia 4.1.0 on Node.js 24 | `out/pinia-cjs.txt` |
| (npm) | `npm install --dry-run pinia@4.1.0 vue@3.5.47` in an empty folder: the peer `@vue/devtools-api` is added | `out/pinia-peer-install.txt` |
| `src/sfc-types.mjs` | `compileScript` on type-based `defineProps` with `isProd` false and true; an imported type with and without `registerTS`; conditional types | `out/sfc-types.txt` |
| `ts/` + `npx vue-tsc --noEmit -p ts/tsconfig.json` | A template type error; `strictTemplates` true vs false; an augmentation file without `export {}`; augmenting `@vue/runtime-core` instead of `vue`; `ComponentExposed` on a generic SFC | `out/vue-tsc-*.txt` |

## Cleanup

After the runs, `node_modules/` (116 packages, then 3 more for type checking) was deleted; `package.json` and `package-lock.json` pin every version for a re-run.
