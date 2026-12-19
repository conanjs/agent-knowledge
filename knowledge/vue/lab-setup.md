---
schema: knowledge-doc/v1
type: how-to
topic: vue
status: verified
applies-to: ["Vue 3.5.47 (development build, loaded from Node.js)", "Vue 3.6.0-rc.19 and @vue/compiler-vapor 3.6.0-rc.19 (release candidate)", "vue-router 5.7.1, pinia 4.1.0, @vue/devtools-api 8.2.1", "vue-tsc 3.4.2 with TypeScript 6.0.3", "jsdom 31.3.0", "Node.js 24.22.1 on Windows 11 x64, run natively"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, lab, jsdom, compiler, ssr, hydration, pinia, practice]
ranked-sources: true
---

# Run Vue behaviour probes in Node.js with jsdom

## Summary
**TL;DR:** The `vue/` docs back the behaviours the official pages do not settle with small ES-module scripts ("probes") run once with Node.js 24.22.1: reactivity and the compilers need no DOM, and mounting, hydration and lifecycle probes use jsdom as the global DOM ✅[^lab]. Importing `vue` from Node.js loads its development CommonJS build, so the probes see the same `[Vue warn]` messages a browser development build prints ✅[^lab].
**Use this when:** you want to reproduce a result quoted in a `vue/` doc, or check a Vue behaviour before you rely on it.
**Not this doc:** which versions exist and what changed → `vue/versions-and-migration.md`; the reading order → `vue/learning-path.md`.

## Goal & prerequisites
**End state:** `node src/reactivity.mjs` prints `vue 3.5.47` and the probe's lines, and every probe's output is saved under `out/`.

**Needs:**
- Node.js 24 (the lab used 24.22.1) and npm, network access once for `npm install`.
- No browser and no bundler: the probes call Vue's runtime and compilers directly.

Terms used below:
- **Probe**: one `.mjs` file that exercises one behaviour and prints what it saw, like a lab-notebook entry that can be re-run.
- **jsdom**: a DOM (Document Object Model, the browser's tree of page elements) written in JavaScript. Analogy: a flight simulator for the page; Vue mounts into it as it would into a browser tab. Artifact: `new JSDOM('<div id="app"></div>')`.

## Steps
1. **Pin every package.** The lab's `package.json` pins `vue` 3.5.47, `@vue/compiler-sfc` 3.5.47, `vue-router` 5.7.1, `pinia` 4.1.0 with its peer `@vue/devtools-api` 8.2.1, `jsdom` 31.3.0, and the 3.6 release candidate under an alias, `"vue36": "npm:vue@3.6.0-rc.19"`, with `@vue/compiler-vapor` 3.6.0-rc.19; `npm install` added 116 packages ✅[^lab].
   ```json
   { "type": "module",
     "dependencies": { "vue": "3.5.47", "@vue/compiler-sfc": "3.5.47", "vue-router": "5.7.1", "pinia": "4.1.0",
       "@vue/devtools-api": "8.2.1", "vue36": "npm:vue@3.6.0-rc.19", "@vue/compiler-vapor": "3.6.0-rc.19", "jsdom": "31.3.0" } }
   ```
2. **Install jsdom as the global DOM before importing `vue`.** Vue's runtime reads `document` and checks nodes with `instanceof HTMLElement` and `SVGElement` while it hydrates; with only `window` and `document` set, hydration stopped with `ReferenceError: HTMLElement is not defined` ✅[^lab]. The lab's helper copies the constructors it needs from the jsdom window (`navigator` is left out: in Node.js 24 it is a getter-only global, and assigning it threw `TypeError: Cannot set property navigator`) ✅[^lab].
   ```js
   // src/dom.mjs
   import { JSDOM } from 'jsdom';
   export function installDom(html = '<!DOCTYPE html><div id="app"></div>') {
     const dom = new JSDOM(html);
     for (const k of ['window', 'document', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'MathMLElement', 'Text', 'Comment', 'Event', 'CustomEvent', 'history', 'location'])
       globalThis[k] = k === 'window' ? dom.window : (dom.window[k] ?? globalThis[k] ?? class {});
     return dom;
   }
   ```
3. **Import `vue` after the DOM exists**, with a dynamic `import()`, so `@vue/runtime-dom` sees the globals when it loads ✅[^lab].
   ```js
   import { installDom } from './dom.mjs';
   installDom();
   const { createApp, h, version } = await import('vue');
   console.log('vue', version);
   createApp({ setup: () => () => h('p', 'hello') }).mount('#app');
   console.log(document.querySelector('#app').innerHTML); // <p>hello</p>
   ```
4. **Capture warnings** by replacing `console.warn` around the code under test, and keep only the first line of each message (the component trace follows on later lines) ✅[^lab].
5. **Run each probe and save its output** with the Node.js version, time and command on the first line:
   ```console
   $ node src/<probe>.mjs > out/<probe>.txt 2>&1
   ```
6. **Type-check probes** run `vue-tsc` on a small project instead of a script: the lab added `vue-tsc` 3.4.2, `typescript` 6.0.3 and `vue-component-type-helpers` 3.4.2, and ran `npx vue-tsc --noEmit -p ts/tsconfig.json` once per variant of `ts/` ✅[^lab].
7. **Clean up**: delete `node_modules/` after the runs; `package-lock.json` keeps the exact tree for a re-run.

## Verify
| Check | Command | Expected output |
|---|---|---|
| The pinned version loaded | `node -e "import('vue').then(v => console.log(v.version))"` | `3.5.47` ✅[^lab] |
| The release candidate loaded | `node -e "import('vue36').then(v => console.log(v.version))"` | `3.6.0-rc.19` ✅[^lab] |
| A development build is in use | `node src/components.mjs` | a line with `[Vue warn]: injection "missing-key" not found.` ✅[^lab] |

The probes behind each `vue/` doc, all run on 2026-12-16 ✅[^lab]:

| Probe | What it shows | Used by |
|---|---|---|
| `reactivity.mjs`, `reactivity-more.mjs` (on 3.5.47 and 3.6.0-rc.19) | `computed` laziness and caching; watcher flush order against component updates; destructuring a `reactive()` object; proxy identity; ref unwrapping in arrays; which operations are tracked; `triggerRef`; `onWatcherCleanup`; `effectScope` | `vue/reactivity/` docs |
| `compiler.mjs`, `compiler-flags.mjs`, `diff.mjs`, `vif-vfor.mjs`, `vapor.mjs`, `vapor-more.mjs` | Compiled output and patch flags of the 3.5.47 compiler; the static-string threshold; keyed and unkeyed list updates; `v-if` with `v-for`; the 3.6.0-rc.19 Vapor compiler's output | `vue/rendering/` docs |
| `lifecycle.mjs`, `components.mjs`, `sfc.mjs` | Parent/child hook order; attrs in update hooks; `inject()` without a provider; `Teleport` `defer`; `KeepAlive` hooks; compile errors and inferred names from `@vue/compiler-sfc` | `vue/components/` docs |
| `sfc-types.mjs`, `vue-tsc` on `ts/` | What type-based `defineProps` compiles to; type-resolution errors; `vue-tsc` output, `strictTemplates`, augmentation files | `vue/typescript/` docs |
| `hydration.mjs`, `ssr.mjs`, `ssr-template.mjs` (development and production builds) | Hydration mismatches: warnings, the summary error, which values the client corrects, `data-allow-mismatch`, `useId()`, `v-html` | `vue/ssr/` docs |
| `router.mjs`, `pinia.mjs`, `pinia-more.mjs`, `pinia-cjs.cjs` | Guard order and results in Vue Router 5.7.1; destructuring a store vs `storeToRefs`; `$subscribe` flush; `useStore()` before `app.use(pinia)`; `require('pinia')` | `vue/router-and-state/` docs, `vue/versions-and-migration.md` |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `ReferenceError: history is not defined` from `vue-router` after a navigation | With `document` defined, the router treats the process as a browser and reads `history.state` for scroll positions, even with `createMemoryHistory()` ✅[^lab] | Copy `history` and `location` from the jsdom window too |
| `ReferenceError: HTMLElement is not defined` during `mount()` of an SSR app | Hydration checks `el instanceof HTMLElement`, which Node.js does not define ✅[^lab] | Copy `HTMLElement`, `SVGElement` and `MathMLElement` from the jsdom window (Step 2) |
| `TypeError: Cannot set property navigator of #<Object> which has only a getter` | Node.js 24 defines `navigator` as a getter-only global ✅[^lab] | Leave `navigator` out of the copied globals |
| No `[Vue warn]` lines appear | A production build is loaded (for example through a bundler with `NODE_ENV=production`) | Import `vue` directly from Node.js, which resolves to the development build in this lab ✅[^lab] |

## Takeaways
- Pin exact package versions in a lab and print `version` at the start of every probe.
- Set up the DOM globals before the first `import('vue')`.

## Verification status
- Verified: 16 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/vue/lab-2026-12-16/` — the Vue lab of 2026-12-16: Node.js 24.22.1 (official Windows x64 build), npm 11.19.1, Windows 11 Pro x64, run natively; `vue` 3.5.47, `vue@3.6.0-rc.19` as `vue36`, `@vue/compiler-vapor` 3.6.0-rc.19, `vue-router` 5.7.1, `pinia` 4.1.0, `@vue/devtools-api` 8.2.1, `jsdom` 31.3.0, `vue-tsc` 3.4.2, `typescript` 6.0.3, `vue-component-type-helpers` 3.4.2. Probe sources in `src/`, raw outputs in `out/`, versions and the probe list in `README.md`. [^lab]

## Related
- `vue/learning-path.md` — the reading order.
- `vue/versions-and-migration.md` — the versions the lab pins.
- `nestjs/lab-setup.md` — the same lab approach for a server framework.
