---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Cargo 1.100.0 (lab of 2026-12-01)", "cargo-deny 0.22.2 with the RustSec advisory database of 2026-12-01", "The Cargo Book as read on 2026-12-01 and 2026-12-02", "x86-64 runs of 2026-12-02: Cargo 1.100.0 and 1.99.0, nightly Cargo 1.102.0 (2026-11-27), cargo-deny 0.22.2 with the RustSec advisory database of 2026-12-02, cargo-semver-checks 0.52.0", "Windows 11 x64 native runs of 2026-12-02 and 2026-12-03 (Smart App Control off): the same tools and versions for x86_64-pc-windows-msvc"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [rust, best-practices, cargo, dependencies, lockfile, locked, rust-version, msrv, resolver, features, dep-syntax, cargo-deny, rustsec, advisories, semver, non-exhaustive, minimal-versions, cargo-install]
derived-from: [rust/best-practices/best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Rust best practices: dependencies and releases

## Summary
**TL;DR:** Seven practices for choosing, locking, auditing and publishing dependencies. Build in CI with `--locked`, which failed with exit 101 when `Cargo.toml` and `Cargo.lock` disagreed ✅[^lab]; declare `rust-version`, which gives an old toolchain one clear error instead of confusing ones ✅[^rust-version]; hide optional dependencies behind `dep:` so they do not become public features by accident ✅[^lab]; and scan `Cargo.lock` against the RustSec database, which flagged a heap overflow in `smallvec 1.6.0` ✅[^lab]. One widespread belief is outdated since Cargo 1.100.0: `cargo install` uses the package's `Cargo.lock` by default ✅[^cargo-install] ✅[^rel-notes].
**Use this when:** you add a dependency, set up CI for a Rust project, publish a crate, or plan what counts as a breaking change.
**Not this doc:** version requirements, workspaces, feature unification and profiles → `rust/project-structure/cargo-workspaces-features-and-profiles.md`; what `Cargo.lock` is → `rust/fundamentals/toolchain-cargo-and-editions.md`; semantic versioning in general → `versioning/`; the lab → [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.5.

## Scope
Seven practices, `RB-D1` to `RB-D7`. `RB-D1` to `RB-D4` were run with Cargo 1.100.0 and cargo-deny 0.22.2 ✅[^lab]; `RB-D5` was re-run with Cargo 1.100.0 and rests on the Cargo Book and the 1.100.0 release notes ✅[^rerun] ✅[^cargo-install] ✅[^rel-notes]; `RB-D6` and `RB-D7` rest on the Cargo Book ✅[^unstable] ✅[^semver]. On 2026-12-02 an x86-64 lab (Linux in Docker Desktop on Windows 11) added runs: `RB-D4` again with `cargo deny init` and the licenses check, `RB-D5` with a crate from crates.io on Cargo 1.100.0 and 1.99.0, `RB-D6` on nightly Cargo and `RB-D7` with cargo-semver-checks ✅[^x64]. The same four runs, repeated natively on Windows 11 x64 with Windows builds of the same tools, gave the same results, except one more platform package in each `RB-D5` count ✅[^win].

How to read **Applies**: `CI` (the pipeline), `library` (crates published for others), `always` (every project).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Lock file | `Cargo.lock`: the exact version of every crate in the build | A receipt listing exactly what was bought |
| Advisory | A published notice that a crate version has a vulnerability or is unmaintained | A product recall notice |
| Implicit feature | A feature Cargo creates for an optional dependency, named after it | A light switch installed automatically next to every new lamp |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `RB-D1` | CI runs `cargo build` and `cargo test` without lock flags | Add `--locked` to every CI command | CI | A new dependency without an updated lock: exit 101, "cannot update the lock file … because --locked was passed" ✅[^lab] ✅[^cargo-build] |
| `RB-D2` | A crate with no `rust-version`, or one CI never tests | Declare `rust-version` and run one CI job on exactly that toolchain | library | Toolchain too old: "rustc 1.100.0 is not supported by the following package: … requires rustc 1.101" ✅[^lab]; Cargo reports it as an error ✅[^rust-version] |
| `RB-D3` | `foo = { optional = true }` used only inside a named feature | Reference it as `"dep:foo"` in `[features]` | library | Without `dep:`: a public feature `itoa`; with it: `--features itoa` was rejected ✅[^lab] ✅[^features] |
| `RB-D4` | Dependencies never checked against advisories | `cargo deny init` once, then `cargo deny check` (or `cargo audit`) in CI | CI | `RUSTSEC-2021-0003` reported for `smallvec 1.6.0`, exit 1 ✅[^lab] ✅[^cargo-deny]; licenses not in `deny.toml`'s `allow` list are denied ✅[^deny-licenses]: after `cargo deny init`, whose `allow` list is empty, `check licenses` failed with exit 4 ✅[^x64]; the same natively on Windows ✅[^win] |
| `RB-D5` | Install instructions say `cargo install --locked` "so the lock file is used" | On Cargo 1.100.0 and later the lock file is used by default and `--locked` is a no-op for `cargo install` (it only warns when no lock file exists); on Cargo 1.99 and earlier keep `--locked` | always | Cargo uses the package's `Cargo.lock` if it is available ✅[^cargo-install]; changed in 1.100.0 ✅[^rel-notes]; a pinned `smallvec 1.6.0` was built without `--locked` ✅[^rerun]; `hexyl` 0.16.0 from crates.io: the packaged lock's versions with or without `--locked` on Cargo 1.100.0, newer ones without it on Cargo 1.99.0 ✅[^x64], and natively on Windows ✅[^win] |
| `RB-D6` | Version requirements lower than any version CI resolves (`foo = "1"` while every build picks the newest 1.x) | Check them on nightly with `-Z direct-minimal-versions` | library | Resolves direct dependencies to their minimum versions ✅[^unstable]; `serde_json = "1"` in a crate that needs 1.0.129 built by default and failed with `E0599` under it ✅[^x64], also natively on Windows ✅[^win] |
| `RB-D7` | A public struct with all fields `pub`, or a public enum, that will grow | Mark it `#[non_exhaustive]` in its first release | library | Adding a field or variant without it is a major change, and so is adding the attribute later ✅[^semver]; cargo-semver-checks flagged all three as major and accepted the same additions to types marked from 1.0.0 ✅[^x64], also natively on Windows ✅[^win] |

## Lookup notes
### `RB-D1` `--locked` in CI
**Why:** `--locked` asserts that the build uses exactly the versions in `Cargo.lock`, and fails if the lock file is missing or would change ✅[^cargo-build]. Without it, a build whose `Cargo.toml` and `Cargo.lock` disagree updates the lock file on the CI machine, so CI tests versions that nobody committed. **Evidence:** after adding `ryu = "1"` to `Cargo.toml` without updating the lock file, `cargo build --locked` failed with exit 101 and the hint to use `--offline` instead ✅[^lab]. **Exceptions:** a scheduled job that deliberately runs `cargo update` to test newer versions.

### `RB-D2` A declared, tested MSRV
**Why:** with `rust-version` set, an older toolchain gets one clear error instead of syntax errors, and `--ignore-rust-version` overrides it on purpose ✅[^rust-version]. Resolver `"3"`, the default for edition 2024, changes `incompatible-rust-versions` to `fallback`, which prefers dependency versions that support your `rust-version` ✅[^resolver]; resolution itself is explained in `rust/project-structure/cargo-workspaces-features-and-profiles.md`. **Evidence:** `rust-version = "1.101"` built with 1.100.0: exit 101 with the message above; `--ignore-rust-version`: exit 0 ✅[^lab]. Clippy also keeps its suggestions within the declared version: [lints-formatting-and-ci.md](lints-formatting-and-ci.md) `RB-L7`.

### `RB-D3` `dep:` keeps optional dependencies private
**Prefer:**
```toml
[dependencies]
itoa = { version = "1", optional = true }
[features]
fast-format = ["dep:itoa"]
```
**Why:** an optional dependency defines a feature of its own name unless `dep:` names it somewhere in `[features]` ✅[^features]; such a feature is part of the public interface and cannot be removed without a breaking change. **Evidence:** without `dep:`, `cargo metadata` listed the feature `itoa`; with it, only `fast-format`, and `--features itoa` failed with "does not have feature `itoa`" plus a hint naming `fast-format` ✅[^lab].

### `RB-D4` Scan the lock file for advisories
**Prefer (CI):** `cargo deny init` once to create `deny.toml` and list the licenses you accept under `[licenses] allow`, then `cargo deny check` (advisories, bans, licenses and sources) in CI; or `cargo audit` for advisories only. The arm64 lab ran only `cargo deny check advisories` ✅[^lab]; an x86-64 re-run also ran `cargo deny init`, `check licenses` and the full `check` ✅[^x64].
**Why:** cargo-deny checks advisories (vulnerable, unmaintained or yanked crates), bans, licenses and sources ✅[^cargo-deny]; the advisories come from the RustSec database ✅[^rustsec]. **Evidence:** a crate pinned to `smallvec = "=1.6.0"` gave `error[vulnerability]: Buffer overflow in SmallVec::insert_many`, ID `RUSTSEC-2021-0003`, fixed in 1.6.1, exit 1 ✅[^lab] ✅[^advisory]. Without an `allow` list the licenses check fails: cargo-deny denies every license not listed there ✅[^deny-licenses]. The x86-64 re-run (cargo-deny 0.22.2, the RustSec database of 2026-12-02) shows it on the same crate: `cargo deny init` wrote a `deny.toml` with `allow = [ ]` and `[licenses.private] ignore = false`; `check advisories` reported the same advisory with exit 1; `check licenses` exited 4 with `error[rejected]` ("license is not explicitly allowed") for both halves of `smallvec`'s `MIT/Apache-2.0` and `error[unlicensed]: vuln = 0.1.0 is unlicensed` for the root crate, which has no `license` field; `cargo deny check` reported "advisories FAILED, bans ok, licenses FAILED, sources ok" and exited 5 ✅[^x64]. The exit code is a bitset of the checks that failed (advisories 1, bans 2, licenses 4, sources 8) ✅[^deny-check], so a CI step can tell which check failed. Workspace members that are not published (for example with `publish = false`) can be left out of the licenses check with `[licenses.private] ignore = true` ✅[^deny-licenses]. cargo-deny fetches the database with the `git` program; in an image without it, the check failed with "failed to spawn git" ✅[^lab]. **Exceptions:** an advisory that does not apply can be ignored by ID in `deny.toml`, with a comment that says why.

### `RB-D5` `cargo install` and the lock file
**Why:** the Cargo Book says `cargo install` uses the `Cargo.lock` shipped with the package when it is available, and that `--locked` does not change resolution (it warns if no lock file exists) ✅[^cargo-install]. This changed in Cargo 1.100.0, whose release notes say `cargo install` now uses the lock file in the `.crate` tarball by default and `--locked` becomes a no-op ✅[^rel-notes]; on Cargo 1.99 and earlier the older advice holds: without `--locked`, `cargo install` ignores the packaged `Cargo.lock` and resolves dependencies afresh ✅[^cargo-install-199]. The Cargo Book's unstable-features page still says the old behaviour in its `publish-lockfile` entry ✅[^unstable-lockfile]. **Evidence:** with Cargo 1.100.0, offline, a package requiring `smallvec = "1"` whose `Cargo.lock` pinned 1.6.0, while 1.16.6 was in the local registry cache: `cargo install --path .` without `--locked` compiled `smallvec v1.6.0`, and so did installing the unpacked output of `cargo package` ✅[^rerun]. With a package from crates.io (x86-64): `cargo install hexyl@0.16.0`, published on 2024-12-27 with a `Cargo.lock`, compiled the same 32 packages with and without `--locked` on Cargo 1.100.0, at the lock file's versions (`clap` 4.5.20, `anyhow` 1.0.91, `libc` 0.2.161); on Cargo 1.99.0 without `--locked` it compiled 35 packages at newer versions (`clap` 4.6.10, `anyhow` 1.0.105, `libc` 0.2.191), and with `--locked` the lock file's 32 again ✅[^x64]. So `--locked` still decides what users of Cargo 1.99 and earlier get.

### `RB-D6` Test the lowest versions you claim
**Why:** `-Z minimal-versions` resolves every dependency to the lowest version that satisfies the requirements, and `-Z direct-minimal-versions` does it for direct dependencies only, which avoids failures deep in the tree ✅[^unstable]. Both are nightly-only. **Prefer (a nightly CI job for libraries):** `cargo +nightly update -Z direct-minimal-versions`, then build and test; raise each requirement that fails to the lowest version that works. **Evidence** (x86-64, nightly Cargo 1.102.0 of 2026-11-27): a crate with `serde_json = "1"` and `itoa = "1"` resolved by default to `serde_json` 1.0.154 and `itoa` 1.0.19; `-Z direct-minimal-versions` moved both to 1.0.0 and left `serde_json`'s own dependencies at the newest versions its 1.0.0 allows (`serde` 1.0.229, `itoa` 0.3.4, `dtoa` 0.4.8); `-Z minimal-versions` moved those down too (`serde` 1.0.0, `itoa` 0.3.0, `dtoa` 0.4.0); all three resolutions built. A second crate also asked for `serde_json = "1"` but called `Value::sort_all_objects`: it built by default, and failed under direct-minimal versions with `error[E0599]: no method named sort_all_objects`; serde_json 1.0.127 and 1.0.128 failed, 1.0.129 built, and with the requirement raised to `"1.0.129"` the direct-minimal build passed ✅[^x64]. The default resolution would never have shown that `"1"` was wrong.

### `RB-D7` Plan for growth before the first release
**Why:** adding a public field to a struct whose fields are all public, or a variant to an enum without `#[non_exhaustive]`, is a major change; adding `#[non_exhaustive]` later to an enum, a variant or a struct with no private fields is itself a major change ✅[^semver]. Pattern matching on non-exhaustive enums across crates: `rust/data-modeling/enums-and-pattern-matching.md`. **Check it:** run cargo-semver-checks before each release; it compares the crate with its previous version on crates.io, or with a baseline given by `--baseline-root`, `--baseline-rev` or `--baseline-version`, and exits with 100 when it finds a violation ✅[^semver-checks]. **Evidence** (x86-64, cargo-semver-checks 0.52.0 with Rust 1.100.0, each new version 1.1.0 checked against 1.0.0 with `--baseline-root`): `pub port: u16` gaining `pub host: String` gave `constructible_struct_adds_field`; an enum `Mode { Fast, Safe }` gaining `Paranoid` gave `enum_variant_added`; `#[non_exhaustive]` added in 1.1.0 to the same struct gave `struct_marked_non_exhaustive`; each ended with "semver requires new major version: 1 major and 0 minor checks failed" and exit 100. The same field and variant added to types that were `#[non_exhaustive]` from 1.0.0: "no semver update required", exit 0 ✅[^x64].

## Takeaways
- Every CI command that resolves dependencies uses `--locked` ✅[^lab]. [rule-candidate]
- Libraries declare `rust-version` and test it ✅[^rust-version]. [rule-candidate]
- Optional dependencies appear in `[features]` only as `dep:` ✅[^features]. [rule-candidate]
- CI fails on RustSec advisories for the locked versions ✅[^lab]. [rule-candidate]

## Verification status
- Verified: 69 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- Lab: experiments D1 to D4 in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.5, run on 2026-12-01 in `rustlab-bp:1` (Cargo 1.100.0, cargo-deny 0.22.2 built with `cargo install --locked`); manifests, scripts and raw output there. [^lab]
- Re-run: on 2026-12-02 in `rustlab-bp:1` (Cargo 1.100.0, `--network none`, the lab's local registry cache holding `smallvec` 1.6.0 and 1.16.6), a binary package with `smallvec = "1"`, `cargo generate-lockfile` then `cargo update -p smallvec --precise 1.6.0`, then `cargo install --offline --path .` without `--locked`: `Compiling smallvec v1.6.0`; the same for `cargo install --path` on the unpacked `cargo package` output, whose `Cargo.lock` held 1.6.0. [^rerun]
- x86-64 runs: on 2026-12-02 (UTC+7) in `rustlab-bp:1` rebuilt for linux/amd64 under Docker Desktop 29.9.2 on Windows 11 Pro (Intel Core i7-10750H, WSL 2 kernel 6.18.58.1), with network access: `run_d4.sh` (`cargo deny init`, then `check advisories`, `check licenses` and `check` in `vuln/`, cargo-deny 0.22.2 built with `cargo install --locked`), `run_d5.sh` (`cargo install hexyl@0.16.0` with and without `--locked` on Cargo 1.100.0 and 1.99.0), `run_d6.sh` (nightly Cargo 1.102.0 of 2026-11-27, `-Z direct-minimal-versions` and `-Z minimal-versions` on two sample crates) and `run_d7.sh` (cargo-semver-checks 0.52.0 on four pairs of a 1.0.0 and a 1.1.0); scripts, manifests and raw output in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.5. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^x64]
- Windows 11 x64 native (Smart App Control off): on 2026-12-02 and 2026-12-03 (UTC+7) on the same machine, copies of `run_d4.sh` to `run_d7.sh` with only the paths changed, run from Git Bash 5.3 with the Windows MSVC toolchains (Cargo 1.100.0, 1.99.0 and nightly-2026-12-02, the same nightly Cargo 1.102.0 of 2026-11-27) and Windows builds of cargo-deny 0.22.2 and cargo-semver-checks 0.52.0 (`cargo install --locked`): D4, D6 and D7 printed the same results as the x86-64 Linux runs apart from paths and check times; D5 the same versions, with one more package in each count (33 and 36) because Windows needs `windows-sys` and its two target crates where Linux needs `rustix` and `linux-raw-sys`; details in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.5. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^win]
- [cargo build: --locked](https://doc.rust-lang.org/cargo/commands/cargo-build.html) — The Cargo Book, living. Rank 1. Backs: Catalog `RB-D1`, Lookup notes. [^cargo-build]
- [Rust version](https://doc.rust-lang.org/cargo/reference/rust-version.html) — The Cargo Book, living. Rank 1. Backs: Catalog `RB-D2`, Lookup notes, Takeaways. [^rust-version]
- [Dependency resolution: resolver versions](https://doc.rust-lang.org/cargo/reference/resolver.html#resolver-versions) — The Cargo Book, living. Rank 1. Backs: Lookup notes `RB-D2`. [^resolver]
- [Features: optional dependencies](https://doc.rust-lang.org/cargo/reference/features.html#optional-dependencies) — The Cargo Book, living. Rank 1. Backs: Catalog `RB-D3`, Lookup notes, Takeaways. [^features]
- [cargo-deny checks](https://embarkstudios.github.io/cargo-deny/checks/index.html) — cargo-deny project, living. Rank 1. Backs: Catalog `RB-D4`, Lookup notes. [^cargo-deny]
- [cargo-deny licenses: configuration](https://embarkstudios.github.io/cargo-deny/checks/licenses/cfg.html) — cargo-deny project, living. Rank 1. Backs: Catalog `RB-D4`, Lookup notes, licenses not in `allow` are denied. [^deny-licenses]
- [check - cargo-deny](https://embarkstudios.github.io/cargo-deny/cli/check.html) — cargo-deny project, living. Rank 1. Backs: Lookup notes `RB-D4`, the exit code is a bitset of the failed checks. [^deny-check]
- [RustSec Advisory Database](https://rustsec.org/) — RustSec project, living. Rank 1. Backs: Lookup notes `RB-D4`. [^rustsec]
- [RUSTSEC-2021-0003: Buffer overflow in SmallVec::insert_many](https://rustsec.org/advisories/RUSTSEC-2021-0003) — RustSec project, 2021. Rank 1. Backs: Lookup notes `RB-D4`. [^advisory]
- [cargo install: dealing with the lockfile](https://doc.rust-lang.org/cargo/commands/cargo-install.html#dealing-with-the-lockfile) — The Cargo Book, living. Rank 1. Backs: Summary, Scope, Catalog `RB-D5`, Lookup notes. [^cargo-install]
- [cargo install (Cargo 1.99.0): dealing with the lockfile](https://doc.rust-lang.org/1.99.0/cargo/commands/cargo-install.html#dealing-with-the-lockfile) — The Cargo Book for Rust 1.99.0, 2026. Rank 1. Backs: Lookup notes `RB-D5`, the packaged lock file is ignored without `--locked` before Cargo 1.100. [^cargo-install-199]
- [Unstable features: publish-lockfile](https://doc.rust-lang.org/cargo/reference/unstable.html#publish-lockfile) — The Cargo Book, living. Rank 1. Backs: Lookup notes `RB-D5`, the stale sentence. [^unstable-lockfile]
- [Unstable features: minimal-versions, direct-minimal-versions](https://doc.rust-lang.org/cargo/reference/unstable.html#minimal-versions) — The Cargo Book, living. Rank 1. Backs: Scope, Catalog `RB-D6`, Lookup notes. [^unstable]
- [RELEASES.md: Version 1.100.0 (2026-11-12)](https://github.com/rust-lang/rust/blob/1.100.0/RELEASES.md) — Rust project, 2026. Rank 1. Backs: Summary, Scope, Catalog `RB-D5`, Lookup notes, `cargo install` uses the lock file and `--locked` is a no-op from 1.100.0. [^rel-notes]
- [SemVer compatibility](https://doc.rust-lang.org/cargo/reference/semver.html) — The Cargo Book, living. Rank 1. Backs: Scope, Catalog `RB-D7`, Lookup notes. [^semver]
- [cargo-semver-checks: Scan your Rust crate for semver violations](https://github.com/obi1kenobi/cargo-semver-checks) — cargo-semver-checks project, living. Rank 1. Backs: Lookup notes `RB-D7`, the baseline options and exit code 100. [^semver-checks]

## Related
- [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) — the experiments, scripts and outputs.
- [lints-formatting-and-ci.md](lints-formatting-and-ci.md) — the lint and format steps of the same pipeline.
- `rust/project-structure/cargo-workspaces-features-and-profiles.md` — resolution, feature unification, profiles and publishing.
- `versioning/` — semantic versioning across ecosystems.
