---
schema: knowledge-doc/v1
type: how-to
topic: vue/ssr
status: verified
applies-to: ["Vue 3.5.47 (runtime-core source at tag v3.5.47; development and production builds in the lab)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, ssr, hydration, hydration-mismatch, data-allow-mismatch, useId, client-only, v-html, idPrefix]
derived-from: [vue/ssr/ssr-deep-dive.md]
ranked-sources: true
---

# Find and fix Vue hydration mismatches

## Summary
**TL;DR:** A hydration mismatch is a place where the HTML the server rendered differs from what the client app expects ✅[^ssr-guide]. Vue 3.5.47 overwrites mismatched text, removes or replaces mismatched nodes and patches some bound attributes, but leaves a mismatched `class` as the server rendered it; a development build names each mismatch, while a production build prints only one summary error ✅[^core-hydration][^lab]. Fix the cause (invalid HTML nesting, random values, time zones, generated IDs), render values that must differ only on the client, and mark the rest with `data-allow-mismatch`, which silences the reports but does not change what Vue repairs ✅[^ssr-guide][^ssr-api][^core-hydration].
**Use this when:** the console shows `[Vue warn]: Hydration ... mismatch` or `Hydration completed but contains mismatches.`, a server-rendered page shows server values after it loads, or you are deciding whether `data-allow-mismatch` is the right fix.
**Not this doc:** how SSR and hydration work overall → `vue/ssr/ssr-and-hydration.md`; mismatches specific to Nuxt data fetching → `vue/ssr/nuxt-overview.md`.

## Goal & prerequisites
**End state:** the page hydrates in a development build with no line starting `[Vue warn]: Hydration` and no `Hydration completed but contains mismatches.` error; every value that must differ between server and client is either rendered only on the client or marked with `data-allow-mismatch`.

**Needs:**
- Vue 3.5 or later: `useId()` and `data-allow-mismatch` arrived in 3.5 ✅[^blog-35].
- A development build to read the details: each per-mismatch warning is emitted only under `__DEV__ || __FEATURE_PROD_HYDRATION_MISMATCH_DETAILS__`, so a production build prints them only with that feature flag on ✅[^core-hydration].

**Terms:**
- **Hydration mismatch**: the server's DOM and the client's virtual DOM disagree at some node. Analogy: furniture delivered to a room that does not match the floor plan the movers carry. Example: the server rendered `<p>server text</p>` and the client expected `<p>client text</p>`.
- **`data-allow-mismatch`**: a special attribute that suppresses hydration mismatch warnings ✅[^ssr-api]. Analogy: a "known difference" sticker on the plan; the movers still rearrange the room. Example: `<div data-allow-mismatch="text">{{ data.toLocaleString() }}</div>` ✅[^ssr-api].

## Steps
1. **Reproduce the page in a development build and collect the messages.** Each kind of mismatch has its own warning ✅[^core-hydration]:
   - `Hydration text mismatch in` (a text node) and `Hydration text content mismatch on` (an element's text), each with the server and client values;
   - `Hydration children mismatch on`, with "more child nodes" or "fewer child nodes than client vdom";
   - `Hydration node mismatch` (a node of the wrong type);
   - `Hydration class mismatch on`, `Hydration style mismatch on` or `Hydration attribute mismatch on`, each ending with "this mismatch is check-only. The DOM will not be rectified in production due to performance overhead."

   Every reported mismatch also calls a function that prints `console.error('Hydration completed but contains mismatches.')` the first time only; the code comment says this error should show up in production ✅[^core-hydration]. In the lab, Vue 3.5.47 printed that error once per loaded runtime: in the development build only for the first app with a mismatch (a later app in the same process with three text mismatches printed three warnings and no error), and in the production build without any per-node warning ✅[^lab].

2. **Read what Vue did with each one.** In Vue 3.5.47 ✅[^core-hydration]:

   | Mismatch | What Vue does |
   |---|---|
   | Text node or element text differs | Sets the text to the client value |
   | The server element has more child nodes | Removes the extra nodes |
   | The server element has fewer child nodes | Mounts the missing ones |
   | A node of the wrong type | Removes the server node and mounts the client vnode in its place |
   | `class`, `style` or an attribute differs | Checks and reports only (development, or the details flag); skipped on elements whose directives have `created` hooks. Some bound props are still patched with the client value (step 3) |

   In the lab, mismatched text was corrected to the client text in both the development and the production build ✅[^lab].

3. **Know which bound values the client overwrites anyway.** Separately from the check, `hydrateElement` in v3.5.47 patches some props with the client value: keys listed in the vnode's `dynamicProps` (code comment "#9033 force hydrate dynamic props"), keys ending in `value` and `indeterminate` on `<input>` and `<option>`, `.prop` bindings and custom-element props ✅[^core-hydration]. In the lab, Vue 3.5.47 behaved like this, identically in development and production builds ✅[^lab]:
   - compiled template `<div :class="c" :data-v="c">x</div>`, server `c = 'srv'`, client `c = 'cli'`: the page ended with `class="srv" data-v="cli"`, so the bound attribute took the client value and the bound class kept the server value;
   - compiled template `<input :value="c">`: the page ended with `value="cli"`;
   - render function `h('div', { class, 'data-v' })` with the same values: neither changed (`class="srv" data-v="srv"`);
   - the `class` and `attribute` warnings appeared only in the development build.

   So a check-only warning does not mean the value stays: a dynamically bound attribute in a compiled template is replaced, while a class stays wrong in production with no message.

4. **Remove the cause.** The guide's common causes and fixes ✅[^ssr-guide]:
   - **Invalid HTML nesting.** The browser's parser "corrects" it, so the DOM no longer matches: `<p><div>hi</div></p>` is parsed as `<p></p><div>hi</div><p></p>`. Fix the template.
   - **Random values.** The server run and the client run produce different values. Render that part only on the client (`v-if` plus `onMounted`, step 5), or use a seeded random generator and send the seed in the serialized state.
   - **Time zones.** The server's time zone may differ from the user's, which the server may not know; do the local-time conversion as a client-only operation.
   - **Browser-only APIs.** Universal code cannot assume them; the guide calls accessing them lazily inside client-only hooks such as `onMounted` the common approach.

   For generated IDs, use `useId()`: its IDs are guaranteed to be stable across the server and client renders, so they do not cause hydration mismatches ✅[^helpers]. With more than one Vue app on the same page, give each one an `app.config.idPrefix`; and `useId()` should not be called inside a `computed()`, because that may cause instance conflicts, so declare the ID outside and use it inside ✅[^helpers]. In the lab, two `useId()` calls gave `v-0` and `v-1` on both server and client, with no warning ✅[^lab].

5. **Render values that must differ only on the client.** The guide's `v-if` plus `onMounted` approach ✅[^ssr-guide], written out:
   ```vue
   <script setup>
   import { ref, onMounted } from 'vue'
   const mounted = ref(false)
   onMounted(() => { mounted.value = true })
   </script>
   <template>
     <span v-if="mounted">{{ Math.random() }}</span>
   </template>
   ```
   `onMounted` is not called during SSR, so the part guarded by `mounted` is rendered only on the client ✅[^ssr-guide]. Frameworks may offer a built-in component for this, such as `<ClientOnly>` in VitePress ✅[^ssr-guide].

6. **Mark the differences that must stay with `data-allow-mismatch`.** Allowed values: `text`, `children` (the API reference says only for direct children), `class`, `style` and `attribute`; with no value, every type is allowed ✅[^ssr-api]. In the v3.5.47 source the value is split on commas, so one attribute can list several types, and `children` also allows `text` mismatches ✅[^core-hydration]. In the lab, `<p data-allow-mismatch="text,class">` with a different text and class printed no warning and no error; the text still became the client's, and the class stayed the server's ✅[^lab].

   It only silences the reports: the allow check gates the warning and the `console.error`, while text is still overwritten and a wrong node is still removed and remounted ✅[^core-hydration]. Keep it for values that will inevitably differ, such as dates ✅[^blog-35].

7. **Repeat step 1** until the development console is clean.

## Verify
1. Reload the server-rendered page with the development build. **Expected:** no console line starting `[Vue warn]: Hydration`, and no `Hydration completed but contains mismatches.`; these are the strings Vue 3.5.47 prints for mismatches ✅[^core-hydration].
2. To check a component outside the browser, run the lab's probe (`npm install`, then `node src/ssr.mjs` in `research/vue/lab-2026-12-16/`, as `vue/lab-setup.md` describes). **Expected** for its `useId()` case, as printed by Vue 3.5.47 ✅[^lab]:
   ```console
   5 useId
     server: <div><label for="v-0">v-0</label><input id="v-0"><span>v-1</span></div>
     client DOM: <div><label for="v-0">v-0</label><input id="v-0"><span>v-1</span></div>
     same root node kept: true
     warnings (0): []
     errors (0): []
   ```
   A mismatch shows up as a non-empty `warnings` list, and the `client DOM` line shows what Vue left in the page.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Production console shows only `Hydration completed but contains mismatches.` | Per-mismatch warnings are emitted only in development or with the details flag ✅[^core-hydration]; in the lab the production build printed this error with zero warnings ✅[^lab] | Reproduce in a development build (step 1) |
| Many mismatches, one summary error | The error is printed the first time only ✅[^core-hydration] | Count the `[Vue warn]` lines instead |
| The page keeps the server's class after hydration in production, with no message | Class mismatches are check-only ✅[^core-hydration]; in the lab a bound `:class` kept the server value in both builds ✅[^lab] | Make server and client compute the same class (step 4) |
| `Hydration attribute mismatch` in development, yet the element already shows the client value | Vue patched the bound prop with the client value ✅[^core-hydration]; in the lab `:data-v` and `<input :value>` did so in both builds ✅[^lab] | Still a mismatch: remove the cause; in production it is patched without a message ✅[^lab] |
| `data-allow-mismatch` added, but the DOM still changes | The attribute suppresses reports only ✅[^core-hydration] | Expected. To keep the server markup, render the same value on both sides |
| No warnings, yet nodes are discarded and remounted | The guide says recovery costs rendering performance, because incorrect nodes are discarded and new nodes mounted ✅[^ssr-guide] | Fix avoidable causes instead of silencing them; the guide says to eliminate mismatches during development ✅[^ssr-guide] |
| `Attempting to hydrate existing markup but container is empty` | The mount container had no child nodes, so Vue did a full mount ✅[^core-hydration] | Put the server HTML inside the element you mount on, as the guide's `<div id="app">${html}</div>` does ✅[^ssr-guide] |
| Mismatch warnings around a `<div>` placed inside a `<p>` | Invalid nesting corrected by the browser's parser ✅[^ssr-guide] | Fix the nesting |
| A mismatch on a date or time | The server and client run in different time zones ✅[^ssr-guide] | Convert on the client only, or mark the element with `data-allow-mismatch="text"` ✅[^ssr-api] |
| No class, style or attribute warning on an element with a custom directive | The props check is skipped when the element's directives have `created` hooks ✅[^core-hydration] | Compare the server HTML and the client DOM by hand |
| Nodes inside an unchanged `v-html` are replaced on every load | Issue #16583, filed against 3.5.47 (a regression since 3.5.39), says hydration re-assigns `innerHTML` for a dynamic `v-html` even when the content is identical, losing references to its nodes; it measured about 10 ms for 33 blocks at 4x CPU throttling ✅[^issue-16583]. In the lab, Vue 3.5.47 replaced the inner `<p>` of `<div v-html="h">` with identical `<p>same</p>` in both builds, with no warning ✅[^lab] | The issue's workaround: render those blocks with `h()` ✅[^issue-16583]. It was closed on Dec 8, 2026 by PR #16584; the page names no release that ships the fix ✅[^issue-16583] |

**"Error" or "warning"?** The guide speaks of a "hydration mismatch error" and the API reference of "hydration mismatch warnings" ✅[^ssr-guide][^ssr-api]. The source has both: a `warn` per mismatch and one `console.error` ✅[^core-hydration].

**⚖️ open conflict: how far `data-allow-mismatch="children"` reaches.** The API reference says `children` "only allows mismatch for direct children" ✅[^ssr-api]. In the v3.5.47 source, the check for text and children mismatches walks up the parent elements to the nearest one that carries the attribute ✅[^core-hydration]. Both are Rank 1 and they describe the scope differently. An observation, not a ruling: in the lab, Vue 3.5.47 with `data-allow-mismatch="children"` on the grandparent `<div>` of a `<p>` whose text differed printed no warning and no error, in both builds, and the `<p>` text was still corrected to the client's ✅[^lab].

## Takeaways
- Treat every hydration warning in development as a bug to fix before release: in production a class mismatch stays in the page with no message. [rule-candidate]
- Generate IDs that reach the HTML with `useId()`, never with a counter or `Math.random()`. [rule-candidate]
- Use `data-allow-mismatch` only for values that must differ, such as locale-formatted dates; it hides the report, not the repair.
- Render random, time-zone-dependent or browser-only output after `onMounted`.

## Verification status
- Verified: 54 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 development and production builds, jsdom 31.3.0; each probe run once as is and once with `NODE_ENV=production`). Probe `src/hydration.mjs`, output `research/vue/lab-2026-12-16/out/hydration.txt`: one text mismatch, the warning, the summary error, the client text in the DOM. Probe `src/ssr.mjs` (render functions via `h()`), outputs `out/ssr-dev.txt` and `out/ssr-prod.txt`: bound class and attribute unchanged, `data-allow-mismatch="children"` on a grandparent and on the parent, `"text,class"`, three text mismatches, `useId()`. Probe `src/ssr-template.mjs` (compiled templates), outputs `out/ssr-template-dev.txt` and `out/ssr-template-prod.txt`: `:class` kept, `:data-v` and `<input :value>` patched, identical and different `v-html` (inner `<p>` not kept). [^lab]
- `vue/ssr/ssr-deep-dive.md` — the judged deep dive this doc was distilled from.
- [Server-Side Rendering (SSR) guide](https://vuejs.org/guide/scaling-up/ssr.html) — Vue team, living. Rank 1. Backs: what a mismatch is, common causes and fixes, recovery cost, "mismatch error", the mount container in the tutorial. [^ssr-guide]
- [Server-Side Rendering API](https://vuejs.org/api/ssr.html) — Vue team, living. Rank 1. Backs: `data-allow-mismatch` values and example, "direct children", "mismatch warnings". [^ssr-api]
- [Composition API: Helpers (`useId`)](https://vuejs.org/api/composition-api-helpers.html) — Vue team, living. Rank 1. Backs: stable IDs, `app.config.idPrefix`, the `computed()` caution. [^helpers]
- [Announcing Vue 3.5](https://blog.vuejs.org/posts/vue-3-5) — Evan You, 2024. Rank 1. Backs: `useId()` and `data-allow-mismatch` in 3.5, dates as the inevitable case. [^blog-35]
- [`runtime-core/src/hydration.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydration.ts) — Vue core team, 2026. Rank 1. Backs: warning strings, the details flag, the first-time-only error, what each mismatch triggers, the forced patch of dynamic props, the comma list, the walk up to the nearest attribute, the directive skip. [^core-hydration]
- [vuejs/core issue #16583: hydration re-assigns `v-html`](https://github.com/vuejs/core/issues/16583) — a Vue user, 2026. Rank 6. Backs: Troubleshooting, one report, its workaround and closing PR. [^issue-16583]

## Related
- `vue/ssr/ssr-and-hydration.md` — the server render and the hydration walk this doc assumes.
- `vue/ssr/nuxt-overview.md` — Nuxt's payload, which avoids fetching data twice.
- `vue/ssr/ssr-deep-dive.md` — the full narrative with all sources.
- `vue/components/lifecycle-hooks.md` — `onMounted` and the hooks that do not run on the server.
- `vue/lab-setup.md` — how to re-run the probes.
- `javascript/best-practices/browser-component-frameworks.md` — framework practices, with React hydration notes.
