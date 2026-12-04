---
schema: deep-dive/v1
topic: deno/modules
status: draft
applies-to: ["Deno 2.9.8 (trust policy since 2.9.0, min-release-age and deno ci since 2.8.0)"]
last-updated: 2026-12-04
synthesized-into:
  - { path: deno/modules/supply-chain-trust-policy.md, on: 2026-12-04 }
tags: [deno, npm, supply-chain, trust-policy, no-downgrade, provenance, trusted-publishing, oidc, staged-publishing, npmrc, min-release-age, minimum-dependency-age, deno-ci, deno-audit, lockfile]
ranked-sources: true
---

# Deno's npm publishing-trust policy, end to end

## Summary
**TL;DR:** Since Deno 2.9.0, `trust-policy=no-downgrade` in `.npmrc` makes the npm resolver refuse a version whose publishing-trust evidence is weaker than that of any earlier-published version of the same package. Deno 2.9.8 ranks three signals from npm's package metadata: staged publish (3), trusted publishing backed by provenance (2), provenance alone (1); anything else is "no trust evidence" (0). Run against a local fake registry with no network, 2.9.8 blocked a plain release after a staged one, and a release carrying only a trusted-publisher flag (which counts as no evidence) after a provenance one, even on the very first install (corrected on 2026-12-04: this read "blocked a plain release after a staged one and after a provenance one"; in case r5 the later release was not plain, it had a trusted-publisher flag without provenance), accepted an excluded package and a release older than `trust-policy-ignore-after`, wrote no `trust` field to `deno.lock`, and let `deno ci` install a downgraded version that was already locked. The supply-chain docs page describes a lockfile-based baseline with a `trust` field and counts trusted publishing on its own; the 2.9.8 source and the lab do not.
**Use this when:** you review a Deno project's defences against a stolen npm maintainer token, configure `.npmrc` for CI, or need to know what the trust policy, the minimum release age and `deno ci` each catch.
**Depth:** the three signals and their ranking in the source; every `.npmrc` key the policy reads; the exact error; the publish-date comparison; nine trust cases, six age cases and three `deno ci` cases run in 2.9.8 against a local registry; offline behaviour; `deno audit`; the docs-versus-source disagreements; a failure matrix.

## 1. Mental model

**Analogy:** a building's front desk keeps a visitor log for each company. Some deliveries come with a signed courier slip (provenance), some arrive in the company's own van with a signed slip (trusted publishing with provenance), and some are personally signed for by a manager on the phone (staged publish). If a company's earlier deliveries all came with a manager's signature, and today a parcel turns up with no paperwork at all, the guard refuses it: someone may have stolen the company's letterhead. The guard compares with the log of earlier deliveries by date, not by parcel number.

| Term | Plain-English analogy | Concrete artifact |
|---|---|---|
| Packument | The company's full visitor log | `GET http://127.0.0.1:4873/tp-staged` in the lab registry log |
| Provenance attestation | A signed courier slip: SLSA (Supply-chain Levels for Software Artifacts) provenance published with `--provenance` | `dist.attestations.provenance` |
| Trusted publishing | Delivered in the company's own van: CI (continuous integration) publishes through OIDC (OpenID Connect), no long-lived token | `_npmUser.trustedPublisher` |
| Staged publish | A manager signs by phone: a maintainer approves with a live 2FA (two-factor authentication) challenge | `_npmUser.approver` |
| Downgrade | Paperwork weaker than earlier deliveries had | `Earlier versions had staged publish, but this version has no trust evidence.` |

## 2. Concept architecture

Four actors take part when `deno install` picks an npm version with the policy on:

- **`.npmrc`** — its job: switch the policy on and tune it, via `trust-policy`, `trust-policy-ignore-after` and `trust-policy-exclude[]`.
- **The npm registry** — its job: serve the full packument with publish times and trust signals, via `GET /<package>`.
- **Deno's npm resolver** — its job: choose the highest matching version that passes the minimum age (or the `latest` dist-tag directly when it satisfies the range ✅[^src-common]), then check its trust rank against every earlier-published version, via `check_trust_policy`.
- **`deno.lock`** — its job: pin the chosen version and integrity hash, via its `npm` section; it holds no trust data in 2.9.8.

```
[.npmrc]            [deno install]                    [registry]                [deno.lock]
trust-policy ─────▶ read config
                    resolve range ─── GET /pkg ─────▶ versions, time, signals
                    pick highest ≥ min age
                    rank(candidate) vs max rank of
                    versions published earlier
                      ├─ lower → error, exit 1 (nothing written)
                      └─ ok    → GET tarball ───────▶ .tgz
                                 write entry ───────────────────────────────▶ integrity, tarball
                                                                             (no trust field)
```

## 3. How it works

### 3.1 The signals and their ranks
1. Deno reads three signals from npm metadata: trusted publishing (OIDC), a provenance attestation, and staged publishing approved with a live 2FA challenge ✅[^supply].
2. In the 2.9.8 source, an `_npmUser.approver` makes a version `StagedPublish` (rank 3); `_npmUser.trustedPublisher` together with `dist.attestations.provenance` makes it `TrustedPublisher` (rank 2); provenance alone makes it `Provenance` (rank 1); anything else has no evidence (rank 0) ✅[^src-registry]. A trusted-publisher flag without provenance therefore counts as nothing ✅[^src-registry].
3. The lab confirmed it: `tp-prov` 1.0.0 had provenance, 1.1.0 had a trusted-publisher flag and no provenance, and installing `^1.0.0` failed with `Earlier versions had provenance attestation, but this version has no trust evidence.` ✅[^run].
4. The docs page's table instead lists five levels, with "Trusted publishing" (OIDC only) above "Provenance" ✅[^supply]; see §6 for the conflict.

### 3.2 The check
1. The policy is off by default, `trust-policy=no-downgrade` turns it on, and any other value leaves it off ✅[^supply] ✅[^src-npmrc]. The lab's `trust-policy=strict` installed the downgraded version without a word ✅[^run].
2. In 2.9.8 the resolver compares the chosen version's rank with the strongest evidence on versions published before it, by publish date, not by semver ✅[^src-common]. The error says so: "The 'no-downgrade' trust policy is based solely on publish date, not semver" ✅[^run].
3. The check fires on the first install, with no lockfile: case r2 had no `deno.lock` and failed ✅[^run]. An exact pin (`npm:tp-staged@1.1.0`, case r7) failed the same way ✅[^run].
4. A failing check prints `error: High-risk trust downgrade for npm package '<name>@<version>' (possible package takeover).`, names the earlier and the current evidence, suggests `trust-policy=off` or `trust-policy-ignore-after`, and exits 1 ✅[^run].
5. The check runs during resolution only. A version already pinned in `deno.lock` installed through `deno ci` with the policy on, exit 0 (case r9) ✅[^run].
6. `deno.lock` gained no `trust` field: after installing `tp-up` 1.1.0 (trusted publishing with provenance), the entry held only `integrity` and `tarball` ✅[^run]. The 2.9.8 and `main` lockfile code contains no `trust` key ✅[^src-lockfile].

### 3.3 The tuning keys
| `.npmrc` key | Effect | Lab |
|---|---|---|
| `trust-policy=no-downgrade` | Turns the check on ✅[^supply] ✅[^src-npmrc] | r2, r5, r7 failed ✅[^run] |
| `trust-policy-ignore-after=<minutes>` | Skips the check for versions published more than that many minutes ago ✅[^src-common] | `1440` let a 200-day-old plain release in (r4) ✅[^run] |
| `trust-policy-exclude[]=<package>` | Exempts a package; repeat the line per package ✅[^src-npmrc]; matching ignores case since 2.9.1 ✅[^v291] | `TP-STAGED` exempted `tp-staged` (r3) ✅[^run] |

The docs page does not mention `trust-policy-ignore-after` or `trust-policy-exclude[]` ✅[^supply]; they come from the source and the release notes.

### 3.4 Neighbouring controls
1. **Minimum release age.** On by default since 2.9 with 24 hours; `deno.json` `minimumDependencyAge`, `--minimum-dependency-age` and `.npmrc` `min-release-age` (whole days, 2.8+) set it ✅[^supply]. Value formats and the `exclude` form are in `deno/modules/dependency-management.md`. In the lab, versions were 10 days, 2 days and about an hour old: the default chose 1.1.0, `min-release-age=3` chose 1.0.0, and `--minimum-dependency-age=0` chose 1.2.0 ✅[^run]. With `min-release-age=3` in `.npmrc`, both `--minimum-dependency-age=P1D` and `"minimumDependencyAge": "P1D"` in `deno.json` chose 1.1.0, so both overrode `.npmrc` ✅[^run]; the docs page does not state an order ✅[^supply].
2. **`deno ci`.** Added in 2.8.0 ✅[^v280]; it requires a lockfile, removes `node_modules` and installs with `--frozen` ✅[^ci]. Without `deno.lock`, 2.9.8 printed `error: The lockfile is out of date.` with a diff and exit 1 (case c1); after adding a dependency to `deno.json` without refreshing the lockfile, the same error showed the missing entries (c2); with an up-to-date lockfile it exited 0 ✅[^run].
3. **`deno audit`.** Reads the lockfile and reports advisories; `--level`, `--socket`, `--ignore=<CVE>` (CVE: Common Vulnerabilities and Exposures), `--ignore-unfixable`, `--ignore-registry-errors`; `--fix` since 2.8 upgrades direct dependencies within semver ✅[^audit]. Offline it failed on `https://registry.npmjs.org/-/npm/v1/security/advisories/bulk`, exit 1, and with `--ignore-registry-errors` printed the failure and exited 0 ✅[^run].

### 3.5 Version history
| Version | Change | Source |
|---|---|---|
| 2.6.0 | `deno audit` socket.dev integration (listed as `feat(unstable)`) | ✅[^v260] |
| 2.8.0 | `.npmrc` `min-release-age`; `deno ci`; `deno audit --fix` | ✅[^v280] |
| 2.9.0 | Publishing-trust ranking and the `no-downgrade` policy; minimum dependency age on by default | ✅[^v290] |
| 2.9.1 | `trust-policy-exclude` matches case-insensitively | ✅[^v291] |

## 4. Worked examples

Every case ran on 2026-12-04 in `denoland/deno:alpine-2.9.8` (`deno 2.9.8 (stable, release, x86_64-unknown-linux-gnu)`, V8 15.0.245.2-rusty, TypeScript 6.0.3) with `--network none`. `registry.ts`, a small Deno server on `127.0.0.1:4873`, played the npm registry: it serves full packuments with `time` entries and the three signals, and builds tarballs on the fly. Scripts and raw output are in `research/deno/trust-policy-2026-12-04/` ✅[^run]. The real npm registry was never contacted.

### 4.1 A stolen-token pattern blocked (case r2)
`tp-staged` 1.0.0 was a staged publish 300 days ago; 1.1.0 was a plain publish 200 days ago.

```console
$ cat .npmrc
registry=http://127.0.0.1:4873/
trust-policy=no-downgrade
$ deno install
Download http://127.0.0.1:4873/tp-staged
error: High-risk trust downgrade for npm package 'tp-staged@1.1.0' (possible package takeover).

The 'no-downgrade' trust policy is based solely on publish date, not semver: a version cannot be installed if an earlier-published version of the same package had stronger publishing-trust evidence. Earlier versions had staged publish, but this version has no trust evidence. A trust downgrade may indicate a supply chain incident.

Review the release, then set 'trust-policy=off' in .npmrc once you trust it (or use 'trust-policy-ignore-after').
[exit 1]
```
✅[^run]. The tarball was never requested ✅[^run].

### 4.2 The same project, policy off (case r1), and the lockfile it wrote
```console
$ deno install
+ npm:tp-staged 1.1.0
[exit 0]
$ grep -A6 '"npm"' deno.lock
  "npm": {
    "tp-staged@1.1.0": {
      "integrity": "sha512-FkaapdwG2/...",
      "tarball": "http://127.0.0.1:4873/tp-staged/-/tp-staged-1.1.0.tgz"
    }
```
✅[^run]

### 4.3 Locked first, policy turned on later (case r9)
`deno install` with the policy off locked `tp-staged` 1.1.0; then `trust-policy=no-downgrade` was added, the cache and `node_modules` removed, and `deno ci` run: it downloaded the tarball and the packument, printed `+ npm:tp-staged 1.1.0` and exited 0 ✅[^run].

### 4.4 Age settings side by side (cases a1 to a5)
| Setting | Chosen `tp-age` version |
|---|---|
| none (24-hour default) | 1.1.0 ✅[^run] |
| `.npmrc` `min-release-age=3` | 1.0.0 ✅[^run] |
| `.npmrc` 3 plus `--minimum-dependency-age=P1D` | 1.1.0 ✅[^run] |
| `.npmrc` 3 plus `deno.json` `"P1D"` | 1.1.0 ✅[^run] |
| `--minimum-dependency-age=0` | 1.2.0 ✅[^run] |

## 5. Reference & invariants

| Item | 2.9.8 behaviour | Source |
|---|---|---|
| Turn on | `.npmrc`: `trust-policy=no-downgrade` | ✅[^supply] ✅[^src-npmrc] |
| Default | Off | ✅[^supply] ✅[^src-npmrc] |
| Ranks | staged 3 > trusted publishing with provenance 2 > provenance 1 > none 0 | ✅[^src-registry] |
| Compared against | Strongest evidence on any earlier-published version, by publish date | ✅[^src-common] ✅[^run] |
| Prereleases | Skipped when looking for earlier evidence, unless the version being checked is itself a prerelease (corrected on 2026-12-04: the condition was missing; the row read only "Skipped when looking for earlier evidence, per the resolver") | ✅[^src-common] |
| Version with no publish time in the packument | Accepted: the check fails open, and an earlier version without a publish time is left out of the comparison | ✅[^src-common] |
| Exemptions | `trust-policy-exclude[]=<name>` (case-insensitive), `trust-policy-ignore-after=<minutes>` | ✅[^src-npmrc] ✅[^v291] ✅[^run] |
| Lockfile | No trust data written | ✅[^run] ✅[^src-lockfile] |
| Locked versions | Not re-checked by `deno ci` | ✅[^run] |
| Exit code on downgrade | 1 | ✅[^run] |

**Invariants:**
- The policy can only reject a version during resolution; it never changes which version a lockfile pins ✅[^run], and it does not fall back to an older version that would pass: the resolver returns the error ✅[^src-common].
- The minimum age filter runs first, then the trust check on the version it picked ✅[^src-common].

## 6. Trade-offs, pitfalls & misconceptions

**Open conflicts between the docs page and the 2.9.8 source (both Rank 1):**
- ⚖️ open conflict — Baseline. The docs page says Deno records a `trust` field in `deno.lock` and uses the highest recorded level as the baseline, so the first lock of a package has none ✅[^supply]. The 2.9.8 source compares with the package's own publish history and has no lockfile field ✅[^src-common] ✅[^src-lockfile]; the pull request that added the feature says the trust level "is not persisted to the lockfile" ✅[^pr]. The lab, run on 2.9.8, matched the source: no `trust` field, and a block on the first install ✅[^run].
- ⚖️ open conflict — Trusted publishing alone. The docs table ranks "Trusted publishing" (OIDC only) above "Provenance" ✅[^supply]; the source gives it no rank without provenance ✅[^src-registry], and the pull request says that is deliberate ✅[^pr]. The lab, run on 2.9.8, matched the source (case r5) ✅[^run].

| Case | What happens | Why |
|---|---|---|
| A downgraded version already in `deno.lock` | Installs, exit 0 ✅[^run] | The check runs only when a version is resolved ✅[^run] |
| Any `trust-policy` value other than `no-downgrade` | Silently off ✅[^supply] ✅[^run] | Unknown values fall back to off ✅[^src-npmrc] |
| Old packages published before provenance existed | Pass only if no earlier version had evidence; otherwise use `trust-policy-ignore-after` ✅[^src-common] | The comparison is per package history |
| A package whose maintainers moved back to token publishing | Blocked until excluded ✅[^run], or until the new release is older than `trust-policy-ignore-after` ✅[^src-common] ✅[^run] | Indistinguishable from a stolen token |
| `--minimum-dependency-age=3days` | Exit 0, resolved as with the 24-hour default ✅[^run] | An invalid flag value was not rejected; the same kind of bad value in `deno.json` (`"soon"`) failed with `Unsupported "minimumDependencyAge" value.` ✅[^run] |
| Offline `deno ci` with a lockfile missing a `jsr:` entry | Printed `Download https://jsr.io/@std/assert/meta.json`, exit 0, lockfile unchanged ✅[^run]; `deno install --frozen` and `deno install --frozen=false` the same, nothing cached, and `deno run main.ts` then failed with `JSR package manifest for '@std/assert' failed to load` ✅[^rerun] | Resolution failed quietly offline: the `-L debug` log of `deno ci` ends with the failed `meta.json` fetch (`dns error … Retrying...`) and `deno::jsr:74 - no package info found for jsr:@std/assert`, with no error and no lockfile check logged after it ✅[^rerun]. Why that ends in exit 0 is not in the log; the 2.9.8 source shows it: `deno ci` always turns on the frozen check, which fails only when the lockfile's content changed; the `jsr:` entry becomes a root only if a version is found, so after the failed `meta.json` fetch it is skipped and nothing is resolved or locked; and copying `deno.json`'s dependency into a lockfile that was empty (`{"version": "5"}`, as in the lab) does not count as a change ✅[^src-ci]. With a non-empty lockfile the frozen check would likely fail on that new dependency ⚠️ unverified (analysis of the source, ours; not run). (Updated on 2026-12-04 from the T-200 source reading: this sentence read "Why that ends in exit 0 is not in the log; that a frozen check needs a resolved entry stays ⚠️ unverified (analysis, ours).") (Updated on 2026-12-04 from the T-200 re-run, case D4: this cell read "A frozen check needs a resolved entry, and resolution failed quietly offline ⚠️ unverified (analysis, ours)".) |
| Offline `deno install` with the policy on | Fails on the registry download, nothing about the policy printed; the debug log, filtered for `.npmrc`, trust and age, shows only two `.npmrc` lines (`.npmrc found at: '/w/t1/.npmrc'` and `Only project .npmrc file found`) and nothing about trust or age (corrected on 2026-12-04: this read "debug log shows only `.npmrc found at`"; the raw output has a second `.npmrc` line) ✅[^run] | The check needs the full packument ✅[^supply] |
| `deno ci` in a `deno.json`-only project | Exit 0, no `node_modules` ✅[^run] | Packages stay in the global cache unless `node_modules` mode is on (see `deno/modules/dependency-management.md`) |

**Misconceptions:**
- "Locking a high-trust version protects later updates through the lockfile." In 2.9.8 the protection comes from the registry's history, not the lockfile ✅[^run].
- "OIDC trusted publishing alone raises the bar." Not in 2.9.8 without provenance ✅[^src-registry] ✅[^run].
- "`deno ci` re-validates trust." It installs what the lockfile pins ✅[^run].

**Trade-offs:**

| Option | Gains | Costs |
|---|---|---|
| `no-downgrade` on | Turns a stolen-token release into a hard error ✅[^supply] | Legitimate moves back to token publishing break installs until excluded ✅[^run] |
| Longer minimum age | More time for bad releases to be pulled ✅[^supply] | Fixes arrive later |
| `deno ci` in CI | Fails on lockfile drift ✅[^ci] ✅[^run] | Does not re-check trust of pinned versions ✅[^run] |

**Not run:** a resolution against the real npm registry (a package with real provenance, such as one published from GitHub Actions) needs `registry.npmjs.org`; `deno audit` with real advisory data and `--socket` need `registry.npmjs.org` and `socket.dev`. Whether npm's live packuments carry the three fields exactly as the fake registry served them rests on the source ✅[^src-registry], not on a run.

## References
- `research/deno/trust-policy-2026-12-04/` — lab run on 2026-12-04 in `denoland/deno:alpine-2.9.8` (Deno 2.9.8, V8 15.0.245.2-rusty, TypeScript 6.0.3, x86_64, `--network none`): `run.sh` (offline cases t1 to t6) with `output-2026-12-04.txt`; `registry.ts` and `run2.sh` (local fake registry, cases r1 to r9, a1 to a6, c1 to c3) with `output-registry-2026-12-04.txt`; `sources-v2.9.8.txt`, the source excerpts read. [^run]
- [Supply chain management](https://docs.deno.com/runtime/packages/supply_chain/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: the three signals, the five-level table, `trust-policy=no-downgrade`, off by default, lockfile baseline as documented, minimum age settings. [^supply]
- [deno ci](https://docs.deno.com/runtime/reference/cli/ci/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: lockfile required, `node_modules` wiped, `--frozen`. [^ci]
- [deno audit](https://docs.deno.com/runtime/reference/cli/audit/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: flags, `--fix`. [^audit]
- [libs/npm/registry.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/libs/npm/registry.rs) — Deno project, 2026. Rank 1. Backs: `TrustEvidence`, ranks, `get_trust_evidence`. [^src-registry]
- [libs/npm/resolution/common.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/libs/npm/resolution/common.rs) — Deno project, 2026. Rank 1. Backs: publish-date comparison, prerelease skip and its exception, ignore-after cutoff, error text, fail-open without a publish time, the `latest` dist-tag shortcut, no fallback to an older version; re-read on 2026-12-04. [^src-common]
- [libs/npmrc/lib.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/libs/npmrc/lib.rs) — Deno project, 2026. Rank 1. Backs: `.npmrc` keys and fallback to off. [^src-npmrc]
- [libs/lockfile at v2.9.8](https://github.com/denoland/deno/tree/v2.9.8/libs/lockfile) — Deno project, 2026. Rank 1. Backs: no `trust` key in the lockfile code. [^src-lockfile]
- [cli/tools/pm/cache_deps.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/cli/tools/pm/cache_deps.rs) with `cli/jsr.rs`, `libs/resolver/lockfile.rs`, `libs/lockfile/lib.rs` and `libs/cli_parser/src/convert.rs` at the same tag — Deno project, 2026, read 2026-12-04. Rank 1. Backs: §6, why offline `deno ci` exits 0 with an unresolved `jsr:` import; excerpts and line numbers in `research/_audit/t201-sources-2026-12-04/deno/t200-10-deno-ci-jsr-exit-0.txt`. [^src-ci]
- [Deno v2.6.0 release notes](https://github.com/denoland/deno/releases/tag/v2.6.0) — Deno project, 2025. Rank 1. Backs: audit socket.dev integration. [^v260]
- [Deno v2.8.0 release notes](https://github.com/denoland/deno/releases/tag/v2.8.0) — Deno project, 2026. Rank 1. Backs: `min-release-age`, `deno ci`, `deno audit --fix`. [^v280]
- [Deno v2.9.0 release notes](https://github.com/denoland/deno/releases/tag/v2.9.0) — Deno project, 2026. Rank 1. Backs: trust policy added, default minimum age. [^v290]
- [Deno v2.9.1 release notes](https://github.com/denoland/deno/releases/tag/v2.9.1) — Deno project, 2026. Rank 1. Backs: case-insensitive `trust-policy-exclude`. [^v291]
- [feat(npm): publishing-trust ranking and no-downgrade trust policy (#34927)](https://github.com/denoland/deno/pull/34927) — Deno project, 2026. Rank 6. Backs: §6, not persisted to the lockfile; trusted publisher without provenance not counted on purpose. [^pr]
- `research/deno/trust-policy-2026-12-04/t200-rerun/` — lab re-run of 2026-12-04 for T-200, case D4, on the same `denoland/deno:alpine-2.9.8` image (`sha256:75749604…`, linux/amd64, `--network none`; Deno 2.9.8), one run per case on a copy of the lab's `t4` project: `run.sh`, `d4-steps.sh`, `README.md`; raw output `out/d4.txt` (`deno ci` exit 0 and empty lockfile diff lines 22–27, `-L debug` lines 43–48, `deno install --frozen -L debug` lines 64–69, `deno run main.ts` failing after `deno ci` lines 85–93, `--frozen=false` lines 96–101; only the two analysis-cache databases in `DENO_DIR`, for example lines 34–40), debug logs `out/d4b-deno-ci-debug.txt` (failed `meta.json` fetch line 22, `no package info found for jsr:@std/assert` line 23, the last line) and `out/d4c-install-frozen-debug.txt` (the same, lines 17–18). [^rerun]

## Related
- `deno/modules/supply-chain-trust-policy.md` — the how-to synthesized from this dive.
- `deno/modules/dependency-management.md` — `deno.lock`, `--frozen`, minimum age formats and `exclude`, `.npmrc` registries and tokens.
- `deno/std-and-jsr/jsr-and-publishing.md` — provenance on the JSR side.
- `deno/deno-lab-setup.md` — the lab container.
