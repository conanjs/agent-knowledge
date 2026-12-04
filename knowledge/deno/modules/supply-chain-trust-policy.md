---
schema: knowledge-doc/v1
type: how-to
topic: deno/modules
status: verified
applies-to: ["Deno ≥ 2.9.0 (trust policy); measured in Deno 2.9.8"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [deno/modules/supply-chain-trust-policy-deep-dive.md]
tags: [deno, npm, supply-chain, trust-policy, no-downgrade, provenance, staged-publishing, npmrc, min-release-age, deno-ci, deno-audit]
ranked-sources: true
---

# Blocking npm publishing-trust downgrades in a Deno project

## Summary
**TL;DR:** Add `trust-policy=no-downgrade` to the project's `.npmrc`. From then on, `deno install` refuses an npm version whose publishing evidence (staged publish, trusted publishing with provenance, provenance) is weaker than that of any earlier-published version of the same package, prints `High-risk trust downgrade …` and exits 1. Exempt a package with `trust-policy-exclude[]=<name>` or old releases with `trust-policy-ignore-after=<minutes>`. In Deno 2.9.8 the check runs only when a version is resolved, so a downgraded version already pinned in `deno.lock` still installs through `deno ci`.
**Use this when:** you harden a Deno project or its CI (continuous integration) against a stolen npm maintainer token, or an install fails with `High-risk trust downgrade`.
**Not this doc:** why it works this way, the docs-versus-source conflicts and every lab case → `deno/modules/supply-chain-trust-policy-deep-dive.md`; `deno.lock`, `--frozen` and minimum age formats → `deno/modules/dependency-management.md`.

## Goal & prerequisites
- **End state:** a project whose `.npmrc` turns on the trust policy, whose lockfile is created under it, and whose CI installs with `deno ci` and runs `deno audit`.
- **Versions:** Deno 2.9.0 or later for the policy ✅[^v290], 2.9.1 or later for case-insensitive excludes ✅[^v291]; `deno ci` and `.npmrc` `min-release-age` need 2.8.0 ✅[^v280]. Measured in 2.9.8 ✅[^run].
- **Access:** the npm registry (or a mirror that serves full packuments with the trust fields); the check needs the full packument ✅[^supply].

## Steps
1. In the project root `.npmrc`, add ✅[^supply] ✅[^src-npmrc]:
   ```ini
   trust-policy=no-downgrade
   ```
   Write the value exactly: any other value, such as `strict`, leaves the policy off without a message ✅[^supply] ✅[^run].
2. Optionally exempt a package you have reviewed; repeat the line per package ✅[^src-npmrc]:
   ```ini
   trust-policy-exclude[]=some-package
   ```
3. Optionally skip the check for versions published long ago, in minutes (`525600` is 365 days) ✅[^src-npmrc] ✅[^run]:
   ```ini
   trust-policy-ignore-after=525600
   ```
4. Keep or set the minimum release age; `min-release-age=3` in `.npmrc` (whole days) works ✅[^supply], but in 2.9.8 both `--minimum-dependency-age=P1D` and `deno.json` `"minimumDependencyAge": "P1D"` overrode it ✅[^run] (measured; the docs page states no order).
5. Resolve and lock with the policy on: `deno install`. Do this before committing `deno.lock`, because versions already in the lockfile are not re-checked later ✅[^run].
6. In CI, install with `deno ci` (lockfile required, `--frozen`) ✅[^ci], then run `deno audit` ✅[^audit].

## Verify
- With the policy on, a package whose newer version dropped from staged publish to a plain publish fails ✅[^run]:
  ```
  error: High-risk trust downgrade for npm package 'tp-staged@1.1.0' (possible package takeover).
  ... Earlier versions had staged publish, but this version has no trust evidence. ...
  ```
  and the exit code is 1 ✅[^run].
- The same project with `trust-policy-exclude[]=TP-STAGED` prints `+ npm:tp-staged 1.1.0` and exits 0 ✅[^run].
- `deno ci` without `deno.lock` prints ``error: The lockfile is out of date. Run `deno install --frozen=false`, or rerun with `--frozen=false` to update it.`` and exits 1 ✅[^run].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `High-risk trust downgrade for npm package '<name>@<v>'` ✅[^run] | An earlier-published version had stronger evidence, compared by publish date ✅[^src-common] ✅[^run] | Review the release; then exclude the package (step 2), or set `trust-policy-ignore-after` (step 3); both let the install through ✅[^run] |
| Error says the version "has no trust evidence" though the package uses OIDC (OpenID Connect) trusted publishing | In 2.9.8 trusted publishing counts only with a provenance attestation ✅[^src-registry] ✅[^run] | Exclude the package, or ask the maintainers to publish with provenance |
| Error on the very first install of a package ✅[^run] | 2.9.8 compares with the registry's history, not with a lockfile baseline ✅[^src-common] | As above |
| Policy seems to do nothing | Value other than `no-downgrade` ✅[^supply] ✅[^run], or the version was already locked ✅[^run] | Fix the value; re-resolve the dependency with the policy on |
| Offline install fails on the registry with no policy message ✅[^run] | The check needs the packument ✅[^supply] | Run with registry access |
| `deno audit` fails offline with a request error on `/-/npm/v1/security/advisories/bulk` ✅[^run] | No registry access ✅[^run] | Add `--ignore-registry-errors` (exits 0) only where a missing audit is acceptable ✅[^audit] ✅[^run] |

## Rollback
- Remove the `trust-policy` line or set `trust-policy=off`; the error text itself names `trust-policy=off` as the way out ✅[^run].

## Takeaways
- Turn on `trust-policy=no-downgrade` before the first `deno install` of a project, since locked versions are not re-checked. [rule-candidate]
- Spell the value exactly `no-downgrade`; there is no warning for a typo. [rule-candidate]
- Pair the policy with `deno ci` and `deno audit` in CI; the three catch different failures.

## Verification status
- Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/deno/trust-policy-2026-12-04/` — lab run on 2026-12-04 in `denoland/deno:alpine-2.9.8` (Deno 2.9.8, V8 15.0.245.2-rusty, TypeScript 6.0.3, x86_64, `--network none`), against the local fake registry `registry.ts`: scripts, raw outputs, source excerpts. [^run]
- [Supply chain management](https://docs.deno.com/runtime/packages/supply_chain/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: enabling the policy, off by default, full packument, minimum age settings. [^supply]
- [deno ci](https://docs.deno.com/runtime/reference/cli/ci/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: lockfile required, `--frozen`. [^ci]
- [deno audit](https://docs.deno.com/runtime/reference/cli/audit/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: running audit in CI, `--ignore-registry-errors`. [^audit]
- [libs/npm/registry.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/libs/npm/registry.rs) — Deno project, 2026. Rank 1. Backs: what counts as trust evidence. [^src-registry]
- [libs/npm/resolution/common.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/libs/npm/resolution/common.rs) — Deno project, 2026. Rank 1. Backs: publish-date comparison. [^src-common]
- [libs/npmrc/lib.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/libs/npmrc/lib.rs) — Deno project, 2026. Rank 1. Backs: `.npmrc` keys. [^src-npmrc]
- [Deno v2.8.0 release notes](https://github.com/denoland/deno/releases/tag/v2.8.0) — Deno project, 2026. Rank 1. Backs: `deno ci`, `min-release-age`. [^v280]
- [Deno v2.9.0 release notes](https://github.com/denoland/deno/releases/tag/v2.9.0) — Deno project, 2026. Rank 1. Backs: trust policy added. [^v290]
- [Deno v2.9.1 release notes](https://github.com/denoland/deno/releases/tag/v2.9.1) — Deno project, 2026. Rank 1. Backs: case-insensitive excludes. [^v291]
- `deno/modules/supply-chain-trust-policy-deep-dive.md` — the deep dive this how-to was synthesized from.

## Related
- `deno/modules/supply-chain-trust-policy-deep-dive.md` — ranks, conflicts with the docs page, all lab cases.
- `deno/modules/dependency-management.md` — lockfile, `--frozen`, minimum age formats.
