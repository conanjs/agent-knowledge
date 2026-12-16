---
schema: topic-index/v1
kind: subtopic
topic: threejs/releases-and-ecosystem
last-updated: 2026-12-16
---

# Three.js releases and ecosystem

The release and version model, the Migration Guide, installing and importing (npm, import maps, addons, `three/webgpu`), `@types/three`, and an overview of React Three Fiber. Written from the r187 release notes and `package.json`, the threejs.org manual (read 2026-12-16), the Migration Guide, the DefinitelyTyped and node-semver READMEs, the R3F docs (v9.8.2) and one lab run on three 0.187.0.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [releases-and-upgrades.md](releases-and-upgrades.md) | concept | `rNNN` = `0.NNN.0`, deprecate then remove after 10 releases, what `^0.187.0` admits (lab), `@types/three` versioning, upgrading in steps | verified |
| [install-and-import-three.md](install-and-import-three.md) | how-to | npm and Vite or an import map, addon paths, one copy of the core, the r187 `require("three")` deprecation (lab) | verified |
| [react-three-fiber-overview.md](react-three-fiber-overview.md) | concept | R3F 9: `<Canvas>` defaults, `useFrame` and `useThree`, render-loop pitfalls, v8 → v9 changes | verified |
| [releases-reference.md](releases-reference.md) | reference | Release dates r178–r187, the r187 `exports` map, Migration Guide entries 177 → 178 to 186 → 187 | verified |
| [releases-and-ecosystem-deep-dive.md](releases-and-ecosystem-deep-dive.md) | deep-dive | The research deep dive behind these docs | verified |

## References
- [Installation (manual)](https://threejs.org/manual/pages/installation.html) — three.js authors, living. Backs: subtopic scope.

## Related
- `threejs/` — the topic index.
- `versioning/` — semantic versioning in general.
