---
schema: knowledge-doc/v1
type: concept
topic: threejs/releases-and-ecosystem
status: verified
applies-to: ["three r187 (npm three 0.187.0)", "@types/three 0.187.0", "lab: Node.js 24.22.1 with npm's node-semver 7.8.5, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, releases, migration-guide, deprecation, npm, semver, version-range, types-three, upgrade]
derived-from: [threejs/releases-and-ecosystem/releases-and-ecosystem-deep-dive.md]
ranked-sources: true
---

# Three.js releases, version ranges and upgrades

## Summary
**TL;DR:** Each three.js release `rNNN` is the npm version `0.NNN.0`, and any release may remove APIs: deprecation warnings last 10 releases, then the code goes. A caret or tilde range such as `^0.187.0` admits patch versions only, so new releases come in when you choose; upgrade in steps of about 10 releases with the Migration Guide. Keep `@types/three` on the same major and minor as `three`, and expect type changes in its patch updates.
**Use this when:** you write the version range for `three` or `@types/three`, plan an upgrade across several releases, or wonder why an API vanished.
**Not this doc:** installing and importing → `threejs/releases-and-ecosystem/install-and-import-three.md`; the per-release entries → `threejs/releases-and-ecosystem/releases-reference.md`.

## Problem
A three.js app pinned months ago fails after an update: a class is gone or renamed. Or a `package.json` range lets a new release in by surprise. Both come from how three.js numbers releases and retires APIs.

## Mental model
**Analogy:** three.js is a magazine with numbered issues. Each issue (`r187`) comes with an errata page (the Migration Guide section 186 → 187). A feature that is going away is first marked "to be withdrawn" (deprecated) and stays, with a warning, for ten issues; then it is gone. Reading many issues of errata at once is hard, so you catch up in steps of ten.

**The facts behind it:** the `package.json` at tag `r187` names the package `three` with version `0.187.0` ✅[^pkg], and the r187 release notes read "Remove code deprecated in r177" ✅[^rel-r187].

## How it works
1. **Release to version.** A release is a GitHub tag such as `r187`, published on 2026-10-30 ✅[^gh-rel]; its `package.json` version is `0.187.0`, the release number in the minor position of a zero major ✅[^pkg]. Its notes link to the Migration Guide section for that release ✅[^rel-r187].
2. **Deprecate, then remove.** An API is first marked deprecated with its replacement; deprecation warnings last for 10 releases, so the guide recommends upgrading in increments of 10 (r70 → r80 → r90, not r70 → r140) ✅[^wiki-mig].
3. **Ranges on a zero major.** node-semver's caret allows patch updates only for `0.X >= 0.1.0`, and its tilde allows patch-level changes when a minor is given ✅[^semver]. In the lab, npm's node-semver 7.8.5 said `^0.187.0` and `~0.187.0` admit `0.187.1` but not `0.188.0`, while `^0.x` admits both ✅[^lab].
4. **Types.** `@types/three` comes from the three-ts-types repository, pushed to DefinitelyTyped periodically ✅[^ttt]. DefinitelyTyped aligns only the major and minor with the library; the patch number counts its own publications, and all changes, breaking or not, ship as patch revisions ✅[^dt].

## Worked example
Upgrading an r165 project to r187 with the guide's increments of 10 ✅[^wiki-mig] takes three steps, r165 → r175 → r185 → r187. At each step read the guide's sections between the two releases, run the app, and fix every deprecation warning before the next step, because the step after removes what it warned about. On the last step, for example, the r187 notes remove the code deprecated in r177 ✅[^rel-r187], and the 186 → 187 section says `CubeUVReflectionMapping` has been removed ✅[^wiki-mig].

## Edge cases
- **Release cadence.** Between r180 and r187 the gap between releases ran from 21 days (r181 → r182) to 85 days (r185 → r186) ✅[^gh-rel]; no source here states a fixed schedule.
- **`@types/three` lags.** Type package updates may lag library updates by days, weeks or even months ✅[^dt].
- **Addon types.** Complete declarations for every `examples/jsm` module are not a goal of three-ts-types ✅[^ttt].
- **The wiki runs ahead.** When read on 2026-12-16 the Migration Guide already had a 187 → 188 section ✅[^wiki-mig], which does not apply to r187.
- **CommonJS is on its way out.** In r187, `require("three")` re-exports the ES module and emits the deprecation warning `THREE_CJS_DEPRECATED` ("will be removed") on Node.js 24.22.1 ✅[^lab].

## Trade-offs
- **Exact or patch range.** `^0.187.0` (or `~0.187.0`) gets patch fixes automatically and never a new release ✅[^lab]; a range such as `^0.x` takes in every release with its removals. Pinning `0.187.0` exactly trades patch fixes for full reproducibility.
- **Big jump vs steps.** A single jump past a removal skips the warnings that named the replacement ✅[^wiki-mig]; steps of 10 cost more runs but each one is small.

## Takeaways
- `rNNN` = `0.NNN.0`; `^0.187.0` stays on r187.
- Upgrade in steps of about 10 releases, fixing deprecation warnings at each.
- Match `@types/three` major.minor to `three`.

## Verification status
- Verified: 20 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [package.json at r187](https://github.com/mrdoob/three.js/blob/r187/package.json) — three.js authors, 2026. Rank 1. Backs: Mental model, How it works 1. [^pkg]
- [Release r187](https://github.com/mrdoob/three.js/releases/tag/r187) — three.js authors, 2026. Rank 1. Backs: Mental model, How it works 1, Worked example. [^rel-r187]
- [GitHub releases API for mrdoob/three.js](https://api.github.com/repos/mrdoob/three.js/releases?per_page=10) — three.js authors via GitHub, 2026. Rank 1. Backs: How it works 1, Edge cases. [^gh-rel]
- [Migration Guide (wiki)](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, living (last edited 2026-12-15). Rank 1. Backs: How it works 2, Worked example, Edge cases, Trade-offs. [^wiki-mig]
- [node-semver README at v7.7.3](https://raw.githubusercontent.com/npm/node-semver/v7.7.3/README.md) — npm, living (tag v7.7.3). Rank 1. Backs: How it works 3. [^semver]
- [three-types/three-ts-types](https://github.com/three-types/three-ts-types) — three-types, living (read 2026-12-16). Rank 1. Backs: How it works 4, Edge cases. [^ttt]
- [DefinitelyTyped README at 08e6867](https://raw.githubusercontent.com/DefinitelyTyped/DefinitelyTyped/08e6867b99808cb8730702aa549eac3796a0544e/README.md) — DefinitelyTyped, 2026. Rank 1. Backs: How it works 4, Edge cases. [^dt]
- `research/threejs/lab-2026-12-16/src/r8-packaging.mjs` and `out/r8-packaging.txt` — lab run, Node.js 24.22.1 with npm's node-semver 7.8.5 and three 0.187.0, 2026-12-16: which ranges admit 0.187.1 and 0.188.0; the `require("three")` deprecation warning. [^lab]
- `threejs/releases-and-ecosystem/releases-and-ecosystem-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/releases-and-ecosystem/releases-reference.md` — release dates and the Migration Guide entries r178–r187.
- `versioning/semantic-versioning.md` — `MAJOR.MINOR.PATCH` and major version zero in general.
- `threejs/best-practices.md` — TB-28.
