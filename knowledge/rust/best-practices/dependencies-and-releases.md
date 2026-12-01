---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Cargo 1.100.0 (lab of 2026-12-01)", "cargo-deny 0.22.2 with the RustSec advisory database of 2026-12-01", "The Cargo Book as read on 2026-12-01"]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [rust, best-practices, cargo, dependencies, lockfile, locked, rust-version, msrv, resolver, features, dep-syntax, cargo-deny, rustsec, advisories, semver, non-exhaustive, minimal-versions, cargo-install]
derived-from: [rust/best-practices/best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Rust best practices: dependencies and releases

## Summary
**TL;DR:** Seven practices for choosing, locking, auditing and publishing dependencies. Build in CI with `--locked`, which failed with exit 101 when `Cargo.toml` and `Cargo.lock` disagreed ✅[^lab]; declare `rust-version`, which gives an old toolchain one clear error instead of confusing ones ✅[^rust-version]; hide optional dependencies behind `dep:` so they do not become public features by accident ✅[^lab]; and scan `Cargo.lock` against the RustSec database, which flagged a heap overflow in `smallvec 1.6.0` ✅[^lab]. One widespread belief is outdated: `cargo install` uses the package's `Cargo.lock` by default ✅[^cargo-install].
**Use this when:** you add a dependency, set up CI for a Rust project, publish a crate, or plan what counts as a breaking change.
**Not this doc:** version requirements, workspaces, feature unification and profiles → `rust/project-structure/cargo-workspaces-features-and-profiles.md`; what `Cargo.lock` is → `rust/fundamentals/toolchain-cargo-and-editions.md`; semantic versioning in general → `versioning/`; the lab → [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.5.

## Scope
Seven practices, `RB-D1` to `RB-D7`. `RB-D1` to `RB-D4` were run with Cargo 1.100.0 and cargo-deny 0.22.2 ✅[^lab]; `RB-D5` to `RB-D7` rest on the Cargo Book only ✅[^cargo-install] ✅[^unstable] ✅[^semver].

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
| `RB-D4` | Dependencies never checked against advisories | `cargo deny check` (or `cargo audit`) in CI | CI | `RUSTSEC-2021-0003` reported for `smallvec 1.6.0`, exit 1 ✅[^lab] ✅[^cargo-deny] |
| `RB-D5` | Install instructions say `cargo install --locked` "so the lock file is used" | The lock file is used by default; `--locked` does not change resolution and only warns when no lock file exists | always | Cargo uses the package's `Cargo.lock` if it is available ✅[^cargo-install] |
| `RB-D6` | Version requirements lower than any version CI resolves (`foo = "1"` while every build picks the newest 1.x) | Check them on nightly with `-Z direct-minimal-versions` | library | Resolves direct dependencies to their minimum versions ✅[^unstable] |
| `RB-D7` | A public struct with all fields `pub`, or a public enum, that will grow | Mark it `#[non_exhaustive]` in its first release | library | Adding a field or variant without it is a major change, and so is adding the attribute later ✅[^semver] |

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
**Prefer (CI):** `cargo deny check advisories bans licenses sources`, or `cargo audit`.
**Why:** cargo-deny checks advisories (vulnerable, unmaintained or yanked crates), bans, licenses and sources ✅[^cargo-deny]; the advisories come from the RustSec database ✅[^rustsec]. **Evidence:** a crate pinned to `smallvec = "=1.6.0"` gave `error[vulnerability]: Buffer overflow in SmallVec::insert_many`, ID `RUSTSEC-2021-0003`, fixed in 1.6.1, exit 1 ✅[^lab] ✅[^advisory]. cargo-deny fetches the database with the `git` program; in an image without it, the check failed with "failed to spawn git" ✅[^lab]. **Exceptions:** an advisory that does not apply can be ignored by ID in `deny.toml`, with a comment that says why.

### `RB-D5` `cargo install` and the lock file
**Why:** the Cargo Book says `cargo install` uses the `Cargo.lock` shipped with the package when it is available, and that `--locked` does not change resolution (it warns if no lock file exists) ✅[^cargo-install]. Older advice says the opposite. Not run in the lab.

### `RB-D6` Test the lowest versions you claim
**Why:** `-Z minimal-versions` resolves every dependency to the lowest version that satisfies the requirements, and `-Z direct-minimal-versions` does it for direct dependencies only, which avoids failures deep in the tree ✅[^unstable]. Both are nightly-only. Not run in the lab.

### `RB-D7` Plan for growth before the first release
**Why:** adding a public field to a struct whose fields are all public, or a variant to an enum without `#[non_exhaustive]`, is a major change; adding `#[non_exhaustive]` to an existing item is itself a major change ✅[^semver]. Pattern matching on non-exhaustive enums across crates: `rust/data-modeling/enums-and-pattern-matching.md`. Not run in the lab.

## Takeaways
- Every CI command that resolves dependencies uses `--locked` ✅[^lab]. [rule-candidate]
- Libraries declare `rust-version` and test it ✅[^rust-version]. [rule-candidate]
- Optional dependencies appear in `[features]` only as `dep:` ✅[^features]. [rule-candidate]
- CI fails on RustSec advisories for the locked versions ✅[^lab]. [rule-candidate]

## Verification status
- Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- Lab: experiments D1 to D4 in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.5, run on 2026-12-01 in `rustlab-bp:1` (Cargo 1.100.0, cargo-deny 0.22.2 built with `cargo install --locked`); manifests, scripts and raw output there. [^lab]
- [cargo build: --locked](https://doc.rust-lang.org/cargo/commands/cargo-build.html) — The Cargo Book, living. Rank 1. Backs: Catalog `RB-D1`, Lookup notes. [^cargo-build]
- [Rust version](https://doc.rust-lang.org/cargo/reference/rust-version.html) — The Cargo Book, living. Rank 1. Backs: Catalog `RB-D2`, Lookup notes, Takeaways. [^rust-version]
- [Dependency resolution: resolver versions](https://doc.rust-lang.org/cargo/reference/resolver.html#resolver-versions) — The Cargo Book, living. Rank 1. Backs: Lookup notes `RB-D2`. [^resolver]
- [Features: optional dependencies](https://doc.rust-lang.org/cargo/reference/features.html#optional-dependencies) — The Cargo Book, living. Rank 1. Backs: Catalog `RB-D3`, Lookup notes, Takeaways. [^features]
- [cargo-deny checks](https://embarkstudios.github.io/cargo-deny/checks/index.html) — cargo-deny project, living. Rank 1. Backs: Catalog `RB-D4`, Lookup notes. [^cargo-deny]
- [RustSec Advisory Database](https://rustsec.org/) — RustSec project, living. Rank 1. Backs: Lookup notes `RB-D4`. [^rustsec]
- [RUSTSEC-2021-0003: Buffer overflow in SmallVec::insert_many](https://rustsec.org/advisories/RUSTSEC-2021-0003) — RustSec project, 2021. Rank 1. Backs: Lookup notes `RB-D4`. [^advisory]
- [cargo install: dealing with the lockfile](https://doc.rust-lang.org/cargo/commands/cargo-install.html#dealing-with-the-lockfile) — The Cargo Book, living. Rank 1. Backs: Summary, Scope, Catalog `RB-D5`, Lookup notes. [^cargo-install]
- [Unstable features: minimal-versions, direct-minimal-versions](https://doc.rust-lang.org/cargo/reference/unstable.html#minimal-versions) — The Cargo Book, living. Rank 1. Backs: Scope, Catalog `RB-D6`, Lookup notes. [^unstable]
- [SemVer compatibility](https://doc.rust-lang.org/cargo/reference/semver.html) — The Cargo Book, living. Rank 1. Backs: Scope, Catalog `RB-D7`, Lookup notes. [^semver]

## Related
- [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) — the experiments, scripts and outputs.
- [lints-formatting-and-ci.md](lints-formatting-and-ci.md) — the lint and format steps of the same pipeline.
- `rust/project-structure/cargo-workspaces-features-and-profiles.md` — resolution, feature unification, profiles and publishing.
- `versioning/` — semantic versioning across ecosystems.
