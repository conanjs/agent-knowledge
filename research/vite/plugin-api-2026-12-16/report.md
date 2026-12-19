# Report: plugin-api-2026-12-16

Saved by the topic session from the orchestrator's step-10 reply, 2026-12-16.

- **Verdict:** round 1 PASS, mean 4.5 (citation 5, rank 5, grounding 4, structure 4). All 78 ✅ claims judged and checkable (100%): 76 match, 2 say more than the page. `quotes` check found all 4 judge quotes. No patch rounds.
- **Remaining WARNs (not patched after PASS):** §4.4 plugin-react 6.3.0's `transform` filter belongs to the React Compiler plugin, added only when `opts.compiler` is set (condition left out). §6 the `enforce: 'pre'` issue (Rank 6): the maintainer said "maybe you could implement your own query"; the doc says "should".
- **Tokens:** taxonomy 73,385; ground-truth 104,246; practitioner 73,705; pitfall 82,454; judge 172,437; total of agents started 506,227.
- **Probes:** none; the harness runs offline with a read-only filesystem and cannot install vite@8.4.4.
- **Tier B sources:** 16 rated Rank 1 (vite.dev pages, Vite source at v8.4.4 incl. the change note, rolldown.rs, plugin-react 6.3.0, plugin-vue 6.1.1, vite-plugin-inspect 11.3.3 README); voidzero.dev post Rank 4. Proposed rules (none added): `vite.dev/` → 1, `rolldown.rs/` → 1, `github.com/vitejs/` → 1, `voidzero.dev/posts/` → 4; none for unpkg.com.
- **Terms:** "universal hooks" → "Rolldown hooks"; "plugin factory" → "factory function"; "plugin preset" → "preset"; "Rollup-compatible" → "Compatible Rolldown Plugin"; no `rollup-plugin-*` naming rule in Vite 8.
- **Open conflict (`⚖️`):** whether `handleHotUpdate` is per-environment (Plugin API page yes; `hotUpdate` change note: called once for all environments).
- **Settled by Rank 1:** plugins extend Rolldown's interface; in dev `buildStart`/`buildEnd` run for the client environment only unless a flag is set; `shouldTransformCachedModule` unsupported in Vite 8.
- **Left out for want of a source:** `DEBUG=vite:*`; "Plugin Timings"; how to test a plugin; plugin-react `transformIndexHtml` before/after HTML; plugin-vue export-helper `\0` id.
- **Doc problems noticed:** vite.dev showed v8.4.2; the docs' `config` env type looks swapped compared with `configEnvironment` (not repeated).
- **Not covered:** Environment API itself, HMR beyond the hooks, Rolldown output options; `sharedDuringBuild` and `builder.sharedConfigBuild` only mentioned.
