---
schema: knowledge-doc/v1
type: reference
topic: vite
status: verified
applies-to: ["vite 8.x (checked against 8.4.4)", "vite 7.x and 6.x (migration sections)", "rolldown-vite 7.x (gradual migration)", "release lines as published on 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, versions, release-policy, migration, upgrade, rolldown, oxc, lightningcss, commonjs, build-target, node-js]
derived-from: [vite/performance-and-troubleshooting/performance-and-troubleshooting-deep-dive.md, vite/build/build-deep-dive.md]
ranked-sources: true
---

# Vite release lines and upgrading from Vite 5, 6 and 7

## Summary
**TL;DR:** On 2026-12-16, `vite@8.4` gets regular patches, `vite@7.3` and `vite@8.3` important fixes and security patches, `vite@6.4` and `vite@8.2` security patches only, and every older line nothing ✅[^releases]. Vite 8 replaces esbuild and Rollup with Rolldown and Oxc based tools and still converts the old `esbuild` and `optimizeDeps.esbuildOptions` settings, but both are deprecated ✅[^mig8]. Upgrade one major at a time: a Vite 6 project applies the 6→7 guide before the 7→8 one ✅[^mig8].
**Use this when:** you plan an upgrade 5→6, 6→7 or 7→8, an upgrade broke a build, or you need to know whether a release line still gets patches and which Node.js versions it needs.
**Not this doc:** every `build.*` option with its Vite 8 default → `vite/build/build-options.md`; which Rollup plugins and hooks still work → `vite/plugins/rollup-plugin-compatibility.md`; error messages unrelated to an upgrade → `vite/performance-and-troubleshooting/troubleshooting.md`.

## Scope
Vite's release policy page and the three migration guides (Vite 8 "Migration from v7", Vite 7 "Migration from v6", Vite 6 "Migration from v5"), read 2026-12-16, plus the Vite 7 and Vite 8 announcements and the package files at tag v8.4.4. At tag v8.4.4, the vite package depends on `rolldown` `~1.5.0` and lists esbuild as an optional peer dependency ✅[^pkg]; 8.4.4 is the newest entry of the changelog at that tag ✅[^changelog], which says nothing about later releases or npm's `latest` tag. Terms: a **major** is the first version number (the 8 in 8.4.4), a **minor** the second (8.4), a **patch** the third; the rules behind them → `versioning/semantic-versioning.md`. NRV marks the 7→8 sections that also apply to projects coming from `rolldown-vite` ✅[^mig8]. Abbreviations: CJS = CommonJS, ESM = ECMAScript module, UMD = Universal Module Definition, IIFE = immediately invoked function expression, SSR = server-side rendering, API = application programming interface. Not covered: the 7→8 "Advanced" items (extglobs, `define` object references), the 6→7 type and Environment API property removals, and Vite 5 and earlier.

## Catalog
### Release lines on 2026-12-16
| Line | What it gets |
|---|---|
| `vite@8.4` | Regular patches ✅[^releases] |
| `vite@7.3`, `vite@8.3` | Important fixes and security patches ✅[^releases] |
| `vite@6.4`, `vite@8.2` | Security patches ✅[^releases] |
| Anything older | No longer supported; users should upgrade to receive updates ✅[^releases] |

### How the supported lines are chosen
| Role | What it gets |
|---|---|
| Current Minor | Regular fixes ✅[^releases] |
| Previous Major (only its latest minor) and Previous Minor | Important fixes and security patches ✅[^releases] |
| Second-to-last Major (only its latest minor) and Second-to-last Minor | Security patches ✅[^releases] |
| All versions before these | No longer supported ✅[^releases] |

### Release dates and requirements
| Item | Value |
|---|---|
| 8.4.4 | Released 2026-12-15 ✅[^changelog] |
| 8.0.0 | Released 2026-03-12 ✅[^changelog] |
| 7.0.0 | Released 2025-06-24 ✅[^changelog] |
| 6.0.0 | Released 2024-11-26 ✅[^changelog] |
| Node.js for 8.4.4 | `"engines": { "node": "^20.19.0 \|\| >=22.12.0" }` ✅[^pkg], the same floor of 20.19+ / 22.12+ that Vite 7 set when it dropped Node.js 18 ✅[^mig7] |
| esbuild in Vite 8 | No longer used directly; an optional dependency ✅[^mig8] |
| Lightning CSS in Vite 8 | A normal dependency, about 10 MB of the roughly 15 MB by which Vite 8 is larger than Vite 7; about 5 MB more comes from the Rolldown binary ✅[^ann8] |

### Policy rules that affect upgrades
| Topic | Rule |
|---|---|
| Deprecations | A feature deprecated in a minor keeps working with a type or logged warning and is removed in the next major, whose Migration Guide lists the removal ✅[^releases] |
| TypeScript definitions | May change incompatibly between minors; you can use a semver range that locks the current minor ✅[^releases] |
| Experimental features | May change between minors, so users must pin their Vite version when they rely on them ✅[^releases] |
| Pre-releases | "Do not use pre-releases in production"; "Always pin to exact versions" ✅[^releases] |

### 7 → 8
| Change | What to do |
|---|---|
| Upgrade order | A project on Vite 6 applies the 6→7 guide first ✅[^mig8] |
| Coming from `rolldown-vite` | Read only the sections marked NRV, and replace `"vite": "npm:rolldown-vite@7.2.2"` with `"vite": "^8.0.0"` in `devDependencies` ✅[^mig8] |
| Larger or more complex projects | The Vite team recommends switching to `rolldown-vite` on Vite 7 first, so Rolldown problems show up apart from the other Vite 8 changes, then upgrading ✅[^ann8] |
| Default `build.target` (`'baseline-widely-available'`) raised: Chrome 107 → 111, Edge 107 → 111, Firefox 104 → 114, Safari 16.0 → 16.4 ✅[^mig8] | These browsers were all released about two and a half years ago ✅[^mig8]; so set `build.target` yourself if you must support older ones (the option → `vite/build/build-options.md`) |
| Rolldown optimizes dependencies instead of esbuild; `optimizeDeps.esbuildOptions` is deprecated and converted to `optimizeDeps.rolldownOptions` ✅[^mig8] | Move to `optimizeDeps.rolldownOptions`, as the guide encourages; esbuild plugins convert with partial support only ✅[^mig8] |
| Oxc transforms JavaScript; the `esbuild` option is deprecated and converted to `oxc` ✅[^mig8] | Move to `oxc`; read the converted values in a plugin's `configResolved` hook as `config.optimizeDeps.rolldownOptions` and `config.oxc` ✅[^mig8] |
| `esbuild.supported` is not supported by Oxc; `esbuild.banner` and `esbuild.footer` are not converted ✅[^mig8] | Replace banner and footer with a custom plugin using the `transform` hook ✅[^mig8] |
| Oxc does not lower native decorators yet ✅[^mig8] | Use Babel or SWC for now ✅[^mig8] |
| `transformWithEsbuild` is deprecated ✅[^mig8] | A plugin that calls it needs esbuild installed as a devDependency; `transformWithOxc` is recommended ✅[^mig8] |
| The Oxc Minifier minifies JavaScript ✅[^mig8] | `esbuild.drop` moves to `build.rolldownOptions.output.minify.compress.drop*` ✅[^mig8] |
| Lightning CSS minifies CSS by default; CSS bundles might grow slightly ✅[^mig8] | `build.cssMinify: 'esbuild'` switches back, and needs esbuild installed as a devDependency ✅[^mig8] |
| The default import from a CJS module is now `module.exports` when the importer is `.mjs` or `.mts`, its closest `package.json` has `"type": "module"`, or the importee's `module.exports.__esModule` is not `true`; otherwise `module.exports.default` ✅[^mig8] | This may break code that imports CJS modules; the deprecated `legacy.inconsistentCjsInterop: true` restores the old behaviour temporarily ✅[^mig8]; the error messages → `vite/performance-and-troubleshooting/troubleshooting.md` |
| Format sniffing between a package's `browser` and `module` fields is gone ✅[^mig8] | Check packages that set both fields; the guide's section gives the options |
| `require` calls to externalized modules stay `require` ✅[^mig8] | `esmExternalRequirePlugin` converts them to imports ✅[^mig8] |
| `import.meta.url` is no longer polyfilled in UMD and IIFE output and becomes `undefined` by default ✅[^mig8] | Code built in those formats must not rely on it |
| `build.rollupOptions` → `build.rolldownOptions`, `worker.rollupOptions` → `worker.rolldownOptions` (old names deprecated, to be removed in the future); `build.commonjsOptions` is a no-op ✅[^mig8] | Rename the keys |
| `build.rollupOptions.watch.chokidar` removed ✅[^mig8] | Use `build.rolldownOptions.watch.watcher` ✅[^mig8] |
| The object form of `output.manualChunks` is removed and its function form deprecated ✅[^mig8] | Use Rolldown's `codeSplitting` ✅[^mig8]; manual code splitting can change behaviour if side effects run before the modules are used, and `output.strictExecutionOrder` keeps source execution order at a bundle-size cost ✅[^rolldown-codesplitting] |
| `build()` throws a `BundleError` ✅[^mig8] | Read the individual errors from its `.errors` ✅[^mig8] |
| Plugins that turn other content into JavaScript ✅[^mig8] | May need to return `moduleType: 'js'` ✅[^mig8]; other plugin and hook changes → `vite/plugins/rollup-plugin-compatibility.md` |
| A URL passed to `import.meta.hot.accept` is no longer supported ✅[^mig8] | Change the call |
| `output.format` `'system'` and `'amd'`, and ES5 output through plugin-legacy, are not supported; several versions of one browser in `build.target` now error ✅[^mig8] | No Vite 8 equivalent for those formats; list each browser once |
| `@vitejs/plugin-react` | v5 still works with Vite 8, so the plugin can be upgraded after Vite ✅[^ann8] |

### 6 → 7
| Change | What to do |
|---|---|
| Node.js 18 no longer supported ✅[^mig7] | Use Node.js 20.19+ or 22.12+ ✅[^mig7] |
| Default `build.target` raised: Chrome 87 → 107, Edge 88 → 107, Firefox 78 → 104, Safari 14.0 → 16.0 ✅[^mig7] | `'modules'`, the default's name in Vite 5, is no longer available; use `'baseline-widely-available'` ✅[^mig7] |
| Sass legacy API support removed ✅[^mig7] | Use the modern API |
| `splitVendorChunkPlugin` removed ✅[^mig7] | Use `build.rollupOptions.output.manualChunks` ✅[^mig7] (in Vite 8, see the 7 → 8 table) |
| Hook-level `enforce` / `transform` on `transformIndexHtml` removed ✅[^mig7] | Use `order` / `handler` ✅[^mig7] |
| `legacy.proxySsrExternalModules` removed ✅[^mig7] | Delete it |
| `optimizeDeps.entries` values are always treated as globs ✅[^mig7] | Write them as globs |
| Some middlewares run before `configureServer` / `configurePreviewServer` ✅[^mig7] | A route that must not get `server.cors` / `preview.cors` headers needs them removed ✅[^mig7] |
| Vitest | Vite 7.0 is supported from Vitest 3.2 ✅[^ann7] |

### 5 → 6
| Change | What to do |
|---|---|
| `resolve.conditions` defaults changed; only users who set `resolve.conditions`, `ssr.resolve.conditions` or `ssr.resolve.externalConditions` are affected ✅[^mig6] | Include the conditions no longer added internally, for example `['custom', ...defaultClientConditions]` ✅[^mig6] |
| `json.stringify: true` no longer disables `json.namedExports`; the new default `'auto'` stringifies only large JSON files ✅[^mig6] | Check code that relied on named exports being off |
| Sass uses the modern API by default ✅[^mig6] | Migrate before Vite 7, which removes the legacy API ✅[^mig7] |
| The library-mode CSS file is named after `"name"` in `package.json`, or after `build.lib.fileName` when that is a string ✅[^mig6] | `build.lib.cssFileName: 'style'` keeps `style.css` ✅[^mig6] |
| TypeScript PostCSS configs need `tsx` or `jiti`, YAML ones `yaml` ✅[^mig6] | Install the loader |
| `build.cssMinify` is on for SSR builds too; the minimum Terser is 5.16.0; `commonjsOptions.strictRequires` defaults to `true`; range and incremental braces in globs are gone; `fs.cachedChecks` is removed; an update to an SSR-only module no longer triggers a full page reload in the client ✅[^mig6] | Check each against your config |

## Lookup notes
- **Vite 8 cannot build with Rollup.** Vite 8 uses Rolldown and Oxc based tools instead of esbuild and Rollup, and `build.rollupOptions` is only a deprecated name for `build.rolldownOptions` ✅[^mig8]. In discussion #22820, one reply claims a `builder: 'rollup'` option (Rank 6, wrong per the Rank 1 guide), while other replies state that no config flag, environment variable or `rollupOptions` setting brings Rollup back, and that the realistic options are keeping that build on Vite 7 or fixing the break ✅[^disc22820] (Rank 6).
- ⚖️ open conflict — **Vite 8 for dev, Vite 7 for the build.** One reply in discussion #22820 proposes installing Vite 7 under an npm alias (`"vite7": "npm:vite@^7.1.0"`) and running `vite7 build` while dev stays on Vite 8 ✅[^disc22820] (Rank 6). A later reply says this is technically possible if the two are isolated, for example in separate workspace packages, and that the two configurations should not be treated as interchangeable ✅[^disc22820] (Rank 6). No Rank 1 page addresses the setup.
- **The compatibility layer is not exact.** Besides `esbuild.supported` (7 → 8 table), a migration of eight SvelteKit sites found that the layer handles an empty `drop` array differently from Vite 7's esbuild, so its author passes `undefined` instead of `[]` outside production ✅[^sveltekit] (Rank 6). So move to the native keys rather than rely on the conversion.
- **Type checking does not catch the CJS change.** The same migration saw it break two projects at runtime on older packages with ambiguous CJS exports; the author warns not to ship `legacy.inconsistentCjsInterop: true` ✅[^sveltekit] (Rank 6). Details → `vite/performance-and-troubleshooting/troubleshooting.md`.
- **What replaces `manualChunks`.** Vite 8's guide names Rolldown's `codeSplitting`, and it governs for Vite 8 ✅[^mig8]; the Vite 7 Rolldown integration guide names `advancedChunks`, for `rolldown-vite` on Vite 7 ✅[^rolldown7]; a reply in discussion #22820 repeats `advancedChunks` for Vite 8 (Rank 6, superseded by the Vite 8 guide) ✅[^disc22820].
- **Default browser target.** A reply in discussion #22820 advises checking browser targets explicitly after the upgrade ✅[^disc22820] (Rank 6); the saved Rank 1 pages do not say what breaks in older browsers.
- **Vitest 3 and Vite 8.** Vitest 3.x does not support Vite 8's Rolldown bundler, and the eight-site author recommends upgrading Vitest to 4.x on Vite 7 first, as a separate step ✅[^sveltekit] (Rank 6).
- **Build-time expectations after 7 → 8** → `vite/performance-and-troubleshooting/dev-and-build-performance.md`.

## Takeaways
- Stay on a line that still gets fixes: on 2026-12-16 that means `vite@8.4` for regular patches. [rule-candidate]
- Upgrade one major at a time and read that major's migration guide; on Vite 6, do 6 → 7 first. [rule-candidate]
- For a large project, go Vite 7 → `rolldown-vite` → Vite 8, so bundler problems show up on their own.
- After 7 → 8, rename `rollupOptions` and `esbuild` keys to their Rolldown and Oxc names instead of relying on the conversion. [rule-candidate]
- Build and smoke-test after 7 → 8; the CommonJS default-import change shows only at runtime. [rule-candidate]
- Pin exact versions for pre-releases and pin Vite when you use experimental features.

## Verification status
- Verified: 98 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Releases | Vite](https://vite.dev/releases) — Vite project, living. Rank 1. Backs: Summary, release lines, support rule, policy rules. [^releases]
- [Migration from v7 | Vite](https://vite.dev/guide/migration) — Vite project, living. Rank 1. Backs: Summary, Scope (NRV), esbuild row, 7 → 8 table, Lookup notes (Rollup, `manualChunks`). [^mig8]
- [Migration from v6 | Vite 7 docs](https://v7.vite.dev/guide/migration) — Vite project, 2025. Rank 1. Backs: Node.js row, 6 → 7 table, 5 → 6 Sass row. [^mig7]
- [Migration from v5 | Vite 6 docs](https://v6.vite.dev/guide/migration) — Vite project, 2024. Rank 1. Backs: 5 → 6 table. [^mig6]
- [vite package.json at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/package.json) — Vite project, 2026. Rank 1. Backs: Scope (`rolldown`, optional esbuild peer), Node.js engines. [^pkg]
- [vite CHANGELOG.md at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/CHANGELOG.md) — Vite project, 2026. Rank 1. Backs: Scope (newest entry), release dates. [^changelog]
- [Vite 8.0 is out!](https://vite.dev/blog/announcing-vite8) — Vite team, 2026. Rank 1. Backs: install size, gradual migration, `@vitejs/plugin-react`. [^ann8]
- [Vite 7.0 is out!](https://vite.dev/blog/announcing-vite7) — Vite team, 2025. Rank 1. Backs: Vitest row. [^ann7]
- [Rolldown Integration | Vite 7 docs](https://v7.vite.dev/guide/rolldown) — Vite project, 2025. Rank 1. Backs: Lookup notes (`advancedChunks`). [^rolldown7]
- [codeSplitting (OutputOptions)](https://rolldown.rs/reference/OutputOptions.codeSplitting) — Rolldown project, living, read 2026-12-16. Rank 1. Backs: `manualChunks` row (execution order). [^rolldown-codesplitting]
- [I there a way in Vite 8.1.0 to use Rollup temporarily? (vitejs/vite discussion #22820)](https://github.com/vitejs/vite/discussions/22820) — discussion participants, 2026. Rank 6. Backs: Lookup notes (Rollup, dev/build split, `manualChunks`, targets). [^disc22820]
- [Migrating 8 SvelteKit Sites to Vite 8 in a day: What We Learned](https://dev.to/rickcogley/migrating-8-sveltekit-sites-to-vite-8-in-a-day-what-we-learned-4le8) — Rick Cogley, 2026. Rank 6. Backs: Lookup notes (compatibility layer, CJS, Vitest). [^sveltekit]
- `vite/performance-and-troubleshooting/performance-and-troubleshooting-deep-dive.md` — the judged deep dive this doc was synthesized from (release lines, the three migrations).
- `vite/build/build-deep-dive.md` — the judged deep dive this doc was synthesized from (§6.2, Vite 7 to 8 migration traps).

## Related
- `vite/index.md` — the Vite topic.
- `vite/build/build-options.md` — Vite 8 build options and defaults.
- `vite/plugins/rollup-plugin-compatibility.md` — Rollup and Rolldown plugins under Vite 8.
- `vite/performance-and-troubleshooting/troubleshooting.md` — symptoms, causes and fixes.
- `vite/performance-and-troubleshooting/dev-and-build-performance.md` — what Rolldown changes for build times.
- `versioning/semantic-versioning.md` — majors, minors and patches.
