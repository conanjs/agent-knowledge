# Report: performance-and-troubleshooting-2026-12-16

Saved by the topic session from the orchestrator's step-10 reply, 2026-12-16.

- **Verdict:** round 1 PASS; citation 5, rank 4, grounding 4, structure 4 (overall 4.25); 80 of 80 checkable (100%): 73 entail, 7 overstate, none unsupported or contradicted. No patch round. Quote check: 9 found, 0 missing.
- **Remaining WARNs (not patched after PASS):** §5.2 "in these cases" missing from the browser-profile advice; §5.3 renaming chunks with `chunkFileNames` "might be possible", not a fix; §5.4 `build.cssMinify: 'esbuild'` needs esbuild installed; §5.4 "by default" missing for `import.meta.url` → `undefined`; §5.6 the library CSS file name follows `build.lib.fileName` when that is a string; §6.2 "only if" should be "technically possible if"; §6.5 the announcement's opening also promises "up to 10-30x faster builds"; §4 no first-hand run.
- **Tokens:** taxonomy 77,714; ground-truth 80,127; practitioner 77,896; pitfall 69,718; judge 174,075; total of agents started 479,530.
- **Tier B sources:** all 12 Rank 1; the two vite.dev announcements Rank 4 only for claims outside Vite (Node.js `require(esm)` §6.10, Vitest support §5.5). Proposed rules (none added): `vite.dev` `/guide/`, `/config/`, `/releases` → 1; `v6.vite.dev/guide/`, `v7.vite.dev/guide/` → 1; `github.com/vitejs/vite/` → 1.
- **Terms:** "pre-bundling" → "dependency pre-bundling"; "HMR boundary" dropped (no saved page uses it); `'modules'` backed later by the 6→7 guide.
- **Open conflicts:** §6.2 Vite 8 for dev with Vite 7 for build (two Rank 6 replies); §6.10 whether Node.js 20.19+/22.12+ can `require` ESM by default (troubleshooting page vs Vite 8 announcement, both Rank 1, out of scope for a Node.js claim).
- **Left out for want of a source:** out-of-memory on large builds and `--max-old-space-size`; the `DEBUG` variable; the startup cost of a large `optimizeDeps.include`; Rolldown/Oxc as a performance tip.
- **Cut for the 80-claim cap:** full esbuild → Oxc conversion tables and decorator examples; 7→8 "Advanced" items (extglobs, `define` object references, `bundle` object changes, parallel hooks); 6→7 type and Environment API property removals; cross-drive-link and white-screen rows; odd-numbered Node.js note; `rolldown-vite` native-plugin toggle, chunk-hash invalidation on first deploy, Full Bundle Mode figures, PLAID and GitLab/Excalidraw figures.
- **Not covered:** dev-server figures on stable Vite 8; 8.4.x-specific changes; dated 6→7 build reports.
