# Report: releases-and-ecosystem-2026-12-16

Saved by the caller from the orchestrator's step 10 reply (2026-12-16).

- **Verdict:** round 1 PASS 4.5 (citation 5, rank 5, grounding 4, structure 4); no patch round. 64 sampled claims, all checkable: the judge read all 46 claims of the Summary and §1–§5 and 18 of 29 in §6 (every note between sources, every second other claim); 63 hold, 1 overstates. Doc `status: verified`.
- **Warnings left (not fixed after the PASS):** C37, the 184 → 185 row of §5.3 leaves out the `positionLocal` / `SkinnedMesh` entry; §1 thesis item 1 and the last line of §4.4 say caret and tilde ranges on any `0.x` version admit only patches, while node-semver says this holds for `0.X >= 0.1.0` (true for `0.187.0`), and those lines carry no ✅; §4.5 is an upgrade plan rather than a run, §4.6 and §4.7 show docs code without output.
- **Tokens:** taxonomy 62,660; ground-truth 105,997; practitioner 80,261; pitfall 81,099; judge round 1 163,825 (agents 493,842); orchestrator 168,067 (task notification); total 661,909.
- **Sources:** 19 tier B; 18 rated Rank 1 (each project's home, docs or source at a tag), npm registry data for `@types/three` Rank 2. Proposed rules (none added), all Rank 1: `threejs.org/manual/`, `threejs.org/docs/`, `github.com/mrdoob/three.js/`, `raw.githubusercontent.com/mrdoob/three.js/`, `r3f.docs.pmnd.rs/`, `github.com/three-types/`, `github.com/pmndrs/drei/`.
- **Terms:** none dropped; "import map" and "bare specifier" match the sources; "MAJOR.MINOR.PATCH" and "major version zero" appear only in Related.
- **Open conflict (§6):** the R3F Canvas page says `legacy` "Enables" `THREE.ColorManagement`, the hooks page says it "Disables" it. Settled: the 127 → 128 CDN note is replaced by the 136 → 137 import-map change; the `v` in the manual's version example is settled by `package.json`; R3F's `Clock` and `PCFSoftShadowMap` are notes (R3F still uses classes three.js deprecated). Quotes: 1 found, 0 missing.
- **Left out for want of a source:** that `rNNN` becomes `0.NNN.0` (only the values show it); that three.js releases monthly (between r180 and r187 the gaps ran from 21 to 85 days); a patch-release policy.
- **Not covered:** drei in depth; one bundle importing both `three/examples/jsm/...` and `three/addons/...`.
- **Lab candidates:** jsDelivr serving `three@v0.187.0`; Vite with mixed `examples/jsm` and `addons` imports; deprecation warnings from `<Canvas shadows>` or `state.clock` on r187; what `legacy` does in the R3F 9.8.2 source; `^0.187.0` staying off r188.
- **Process problems:** `fetch-source.mjs` rewrites `sources.json` without a lock, so parallel workers erased each other's entries (re-saved with `--refresh`, same hashes); the ledger check takes one `--cap` for all profiles (default 4 fails the ground-truth cap of 6; `--cap 6` passes).
- **Approval:** started with the caller's `APPROVED: yes` (V's request of 2026-12-16).
