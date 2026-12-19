# Report: materials-and-lighting-2026-12-16

Saved by the calling session from the research-orchestrator's final reply (2026-12-16). The plan was approved by the calling session under V's request of 2026-12-16 (`research/babylonjs/research-plan.md`).

- **Verdicts:** round 1 FAIL, 4.25 (citation 5, rank 5, factual grounding 3, structure 4): two claims said "must" where the page says "should", three said more than their source; only those five were patched. Round 2 PASS, 4.75 (5, 5, 5, 4); 79 of 79 claims checkable and supported. One structure WARN left: worked examples 4.2, 4.3 and 4.5 are snippets with no stated result. `status: verified`.
- **Tokens:** taxonomy 77,263; ground-truth 116,700; practitioner 99,675; pitfall 111,580; judge round 1 194,076; round 2 175,083; about 774k without the orchestrator's own use.
- **Tier B sources:** 17; the judge rated 15 Rank 1 (doc.babylonjs.com, the source at tag 9.40.0, the Documentation repo at commit c64b40b) and 2 forum threads Rank 6.
- **Proposed `source-ranks.json` rules (none added; V decides):** `doc.babylonjs.com/` → 1; `github.com/BabylonJS/` → 1 (org rule). No rule for forum.babylonjs.com.
- **Terms:** none dropped; a fifth light type (rectangular area light) added. Light units settled by a Rank 1 page: illuminance is lux, so the PBR pages' "(nit, cd/m2)" is wrong.
- **Open conflicts:** (1) the default shadow filter: the docs page says exponential shadow maps are on by default, the 9.40.0 source starts at `FILTER_NONE`; (2) the highest usable `maxSimultaneousLights`: two 2019 forum posts say above 12 errors and about 11; no official limit found.
- **Quotes:** all found.
- **Left out for want of a source:** KTX2/Basis Universal, sampling-mode constants, colour space for render targets; what `createDefaultEnvironment` creates besides the environment texture; `PBRMaterial`'s own defaults for metallic, roughness and environment intensity; a source stating PBR goes black with no environment texture.
- **Cut to stay at 80 claims (sourced and saved):** remaining CSM defaults, the specular-glossiness rename table, spot-light and hemispheric properties, `useLightFacingNormalBias` (in the 9.40.0 source), `.hdr`/`.exr` prefiltering on load, subsurface-scattering cost.
- **Process notes:** no probes (no `@babylonjs/core` in the harness image). Workers writing `sources.json` at once may drop entries: cache file `cc165147ea06.txt` has no entry there.
