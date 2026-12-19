# Plan: Three.js releases and ecosystem (r187)

Run: `research/threejs/releases-and-ecosystem-2026-12-16`, requested 2026-12-16.

## Question

How does Three.js ship and version itself as of r187 (npm `three` 0.187.0, 2026-10-30), how is it installed, imported and typed, what broke between r177 and r187, and what is React Three Fiber (R3F) and how does it relate to it?

Every Three.js claim must hold for r187. Rank 1 sources: threejs.org (docs, manual, `llms.txt`) and github.com/mrdoob/three.js (releases, wiki, source), by tier B guide rule 2; r3f.docs.pmnd.rs and the pmndrs repositories for claims about R3F; the three-types repository (`@types/three`) for claims about the types.

## Sub-questions per profile

- **taxonomy**: name the parts and their exact terms: the `rNNN` release name and the npm `0.NNN.x` version, the release page, the Migration Guide (wiki), deprecation and removal, addons (`three/addons/` vs `three/examples/jsm/`), the entry points (`three`, `three/webgpu`, `three/tsl`, `three/addons/*`), import maps, CDN, `@types/three`, React Three Fiber, `<Canvas>`, `useFrame`, `useThree`, drei. Each term from a Rank 1 or 3 source, and matched against the terms `knowledge/` already uses (`import map`, `bare specifier` in `javascript/modules/es-modules.md`; `MAJOR.MINOR.PATCH`, `major version zero` in `versioning/semantic-versioning.md`).
- **ground-truth**: the exact facts: how `rNNN` maps to the npm version; the `exports` map in `package.json` at r187 (which subpaths exist, what `three/addons/*` resolves to); the release cadence (dates of r180 to r187 from the releases page); the deprecation window ("Remove code deprecated in r177" in the r187 notes, and what the Migration Guide or releases say about how long deprecated code stays); the Migration Guide entries for r177→r178 through r186→r187 (each breaking change as listed); the manual's install routes (npm with a build tool, import map with a CDN, the versions it pins); `@types/three` versioning against `three`; R3F `<Canvas>` props and defaults, `useFrame` and `useThree` signatures, and the v9 requirement on React 19.
- **practitioner**: how users upgrade and depend on Three.js in practice: how to upgrade several releases at once with the Migration Guide (one step at a time, reading deprecation warnings), how to pin the version in npm ranges given `0.NNN.x` (what `^0.187.0` and `~0.187.0` admit), keeping `three` and `@types/three` in step, the libraries-and-plugins manual page, drei as R3F's helper library, R3F's scaling-performance advice (on-demand rendering, avoiding re-renders).
- **pitfall**: what goes wrong and why: a caret range on `0.x` read as "minor updates" when each release may break; mixing `three/examples/jsm/` and `three/addons/` or two copies of `three` in one bundle ("Multiple instances of Three.js being imported" warning if the sources record it); an import map whose CDN version differs from the addon version; `@types/three` out of step with `three`; R3F pitfalls (setState in `useFrame`, creating objects in the render loop, reading `useThree` state reactively), the v8→v9 migration's breaking changes, and the misconceptions the sources refute. For each: the false belief, what holds instead, and the harm as the source states it.

## Out of scope

- How each API works in depth (renderers, TSL, materials, loaders): other runs under `knowledge/threejs/` (`renderers-and-tsl/`, `fundamentals/`, and so on). The doc names `three/webgpu` and `three/tsl` as entry points only.
- drei and the pmndrs ecosystem in depth; React itself.
- Semantic versioning in general: link `knowledge/versioning/semantic-versioning.md` (covers MAJOR.MINOR.PATCH and "major version zero is initial development"); this doc covers only how npm ranges behave on `three`'s `0.NNN.x` versions.
- ES modules and import maps in general: link `knowledge/javascript/modules/es-modules.md` (bare names need an import map in browsers).
- The WebGPU API: `knowledge/webgpu/` does not exist yet in this clone; the doc names it by path only, as the topic index does.

## Related docs in `knowledge/`

- `knowledge/versioning/semantic-versioning.md`
- `knowledge/javascript/modules/es-modules.md`
- `knowledge/javascript/best-practices/browser-component-frameworks.md` (React re-render rules, for the R3F section)
- `knowledge/threejs/index.md` and `knowledge/threejs/renderers-and-tsl/index.md`
- `webgpu/` (by path; folder not present)

## Settings

- `topic: threejs/releases-and-ecosystem` (folder exists)
- `MODE: full-verified`
- `CAP: 4` sources per profile
- Seeds:
  - taxonomy: https://github.com/mrdoob/three.js/releases, https://threejs.org/manual/pages/installation.html, https://r3f.docs.pmnd.rs/getting-started/introduction
  - ground-truth: https://github.com/mrdoob/three.js/wiki/Migration-Guide, https://github.com/mrdoob/three.js/releases/tag/r187, https://threejs.org/docs/llms.txt, https://r3f.docs.pmnd.rs/api/hooks, https://github.com/mrdoob/three.js/blob/r187/package.json
  - practitioner: https://threejs.org/manual/pages/libraries-and-plugins.html, https://r3f.docs.pmnd.rs/advanced/scaling-performance, https://github.com/pmndrs/drei
  - pitfall: https://r3f.docs.pmnd.rs/advanced/pitfalls, https://r3f.docs.pmnd.rs/tutorials/v9-migration-guide, https://github.com/three-types/three-ts-types
- Workers are told to back off on HTTP 429 (eight other sessions fetch at the same time).
- Probes: none that import `three` (no network or npm in the harness). Behaviour claims the sources do not settle go to the report as lab candidates.

## Token estimate

- 4 workers x about 135k = about 540k
- Judge: up to 80 claims x 2,600 = about 210k per round; 1 to 3 rounds = 210k to 630k
- Orchestrator (reading passages, writing, patching): about 200k
- Total: about 0.95M (one judge round) to 1.4M (three rounds)
