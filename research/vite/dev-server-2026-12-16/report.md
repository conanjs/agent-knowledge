# Report: dev-server-2026-12-16

Saved by the topic session from the orchestrator's step-10 reply, 2026-12-16.

- **Verdicts** (citation / rank / grounding / structure; 80 of 80 claims checkable in every round): round 1 FAIL 4.0 (5/5/2/4; the CSS case of the early 304, the `rolldownOptions` type and what `accept()` takes contradicted their sources); round 2 FAIL 4.25 (5/5/3/4; one middleware named where `transform.ts` has two); round 3 PASS 4.5 (5/5/4/4). 80 ✅, no ⚠️, no probes.
- **Remaining WARNs (not patched after PASS):** §3.2 document requests also skip the 304 check; §3.3 a plugin-created import is an example, not "a typical case"; §3.1 `cacheDir/deps` is the client's, other environments get folders such as `deps_ssr`; Summary and §1 should say "by default" (v8.4.4 has an opt-in `experimental.bundledDev` mode that skips the HMR walk); §4 examples come from the docs.
- **Tokens:** taxonomy 70,944; ground-truth 119,234; practitioner 68,170; pitfall 81,652; judge r1 194,932; r2 202,909; r3 195,370; total 933,211.
- **Tier B sources:** vite.dev pages and github.com/vitejs/vite files at v8.4.4 Rank 1; offsec.com/blog Rank 4; safeguard.sh Rank 6. Proposed rules (none added): `vite.dev/` → 1; `github.com/vitejs/vite/` → 1; `www.offsec.com/blog/` → 4.
- **Terms:** `/@vite/client` → "HMR client"; "the scanner" → "automatic dependency discovery (initial scan)"; `EnvironmentModuleGraph` → "module graph", `EnvironmentModuleNode` → "module node", `DepsOptimizer` → "dependency optimizer"; dropped "full bundle mode", "Environment API", "esbuild".
- **Open conflicts (§6.5):** default `optimizeDeps.entries` (options page: all `.html` files; source comment: `index.html`); stopping a profile (`p` + enter vs `p` then `q`); whether moving a hook to its own file restores React Fast Refresh (two Rank 6 sources).
- **Quotes not found:** C24, C41, C51 (round 1), C19 (round 2), none in round 3.
- **Left out for want of a source:** `server.proxy` instead of opening CORS; polling in Docker on Linux/macOS and `server.ws.clientPort` with port mapping; `server.strictPort` default; how the client applies updates; how the scanner crawls entries; rolldown 1.5.0; where esbuild is still used; advisories GHSA-vg6x-rcgg-rjx6 and GHSA-v2wj-q39q-566r (CVE-2026-39364, 8.0.0–8.0.4, fixed in 8.0.5) found but outside the pitfall profile's ranks.
- **Not covered:** `bundledDev` mode; Docker beyond WSL 2; no independent engineering blog among practitioner sources.
