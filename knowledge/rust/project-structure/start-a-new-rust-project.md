---
schema: knowledge-doc/v1
type: how-to
topic: rust/project-structure
status: verified
applies-to: ["Cargo and rustc 1.100.1 (stable) and the 1.100.0 toolchain with Clippy 0.1.100 and rustfmt 1.11.0, which the example pins; rustup 1.29.3; Windows 11 x64 native lab of 2026-12-15", "Edition 2024, resolver 3; serde 1.0.230, serde_json 1.0.157, thiserror 2.0.21 in the example", "The Cargo Book, the rustup book, rustfmt's Configurations.md and the Rust Blog as read on 2026-12-15"]
last-verified: 2026-12-15
last-updated: 2026-12-15
tags: [rust, cargo, cargo-new, project-setup, day-one, virtual-workspace, resolver, workspace-package, workspace-dependencies, workspace-lints, members-glob, rust-toolchain-toml, rustfmt-toml, style-edition, cargo-lock, gitignore, cargo-deny, ci, locked]
ranked-sources: true
---

# Start a new Rust project: a day-1 checklist

## Summary
**TL;DR:** On Cargo 1.100.1, `cargo new` writes `Cargo.toml` with `edition = "2024"`, one source file and, outside an existing repository, a git repository with a `/target` `.gitignore`; it sets no `rust-version`, lints, toolchain pin or CI ✅[^lab]. This checklist adds them, in order, for a repository that is or will become a virtual workspace: a root manifest with `resolver = "3"`, a `crates/*` glob, `[workspace.package]`, `[workspace.dependencies]` and `[workspace.lints]`; members created with `cargo new`, which then inherit those tables on their own; `rust-toolchain.toml`; `rustfmt.toml` with `style_edition`; a lock-file decision; and five CI gates, the four that resolve dependencies with `--locked`. The manifests and CI commands below ran in the lab ✅[^lab]. Two results there contradict common advice: a virtual workspace without `resolver` still builds, with resolver 1 and a warning that `cargo build -q` hides, and a `crates/*` glob that matches one folder without `Cargo.toml` makes `cargo build` fail with exit 101 ✅[^lab].
**Use this when:** you create a Rust repository, turn a single package into a workspace, or review a repository's first commit.
**Not this doc:** splitting one service into modules or crates → [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md); what each workspace table and resolver version does → [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md); choosing lints and the warning policy → `rust/best-practices/lints-formatting-and-ci.md`; `--locked`, `rust-version` and advisories → `rust/best-practices/dependencies-and-releases.md`; the release profile → [release-builds-and-deployment.md](release-builds-and-deployment.md); rustup channels and editions → `rust/fundamentals/toolchain-cargo-and-editions.md`.

## Goal & prerequisites
**End state** (the lab's `init/` folder, a library `tally-core` and a binary `tally-cli`):

| File | What it holds | Step |
|---|---|---|
| `Cargo.toml` | Virtual workspace: resolver, members, shared package keys, dependencies and lints | 2 |
| `crates/tally-core/`, `crates/tally-cli/` | One library with the logic, one thin binary; each manifest inherits from the root | 3, 4 |
| `rust-toolchain.toml` | The pinned toolchain and its `rustfmt` and `clippy` components | 5 |
| `rustfmt.toml` | `style_edition = "2024"` | 6 |
| `Cargo.lock` | Committed | 7 |
| `.gitignore` | `/target` | 8 |
| CI job | `fmt`, `clippy`, `test`, per-member `build` and `doc`, all but `fmt` with `--locked` | 9, 10 |

**Needs:** rustup with a toolchain that has the `rustfmt` and `clippy` components (the snippet pins 1.100.0, which had both on the lab machine, while its stable 1.100.1 had neither) ✅[^lab]; access to crates.io for the first `cargo generate-lockfile`. **Terms:** a *virtual workspace* is a root `Cargo.toml` with `[workspace]` and no `[package]`, like a folder of projects with one shared settings file; *MSRV* (minimum supported Rust version) is the oldest compiler a project promises to build with, declared as `rust-version`.

## Steps
1. **Choose one package or a workspace.**
   - One package: `cargo new <name>` (binary, the default) or `cargo new --lib <name>` ✅[^cargo-new]. Add `src/lib.rs` next to `src/main.rs` from the start, so tests and other binaries can call the logic: [build-a-command-line-tool.md](build-a-command-line-tool.md) step 1.
   - A virtual workspace: when two or more binaries share code, when one crate will be published on its own, or when you want crate boundaries between domains. The trade-offs, with compile times measured on both shapes, are in [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md).
   - What `cargo new` wrote on 1.100.1 ✅[^lab]: `Cargo.toml` (`name`, `version = "0.1.0"`, `edition = "2024"`, an empty `[dependencies]`) and `src/main.rs`; with `--lib`, `src/lib.rs` with an `add` function and one unit test. Outside any repository it also created a git repository and a `.gitignore` holding `/target`. Inside an existing repository it wrote neither, as the Cargo Book says for `--vcs` ✅[^cargo-new]. In a folder that the enclosing repository's `.gitignore` ignores, it created a nested repository and a `.gitignore` anyway ✅[^lab].

2. **Write the root `Cargo.toml`** (exactly the lab's, which built and passed every gate in step 10 ✅[^lab]):
   ```toml
   [workspace]
   resolver = "3"
   members = ["crates/*"]

   [workspace.package]
   version = "0.1.0"
   edition = "2024"
   rust-version = "1.85"
   license = "MIT OR Apache-2.0"
   publish = false

   [workspace.dependencies]
   tally-core = { path = "crates/tally-core" }
   serde = { version = "1.0.230", features = ["derive"] }
   serde_json = "1.0.157"
   thiserror = "2.0.21"

   [workspace.lints.rust]
   unsafe_code = "forbid"

   [workspace.lints.clippy]
   pedantic = { level = "warn", priority = -1 }
   allow_attributes_without_reason = "warn"
   ```
   - **`resolver = "3"`.** The Cargo Book says a virtual workspace has no `package.edition` to infer the resolver from, so `resolver` must be set there ✅[^ws]; `"3"` is the edition 2024 default and needs Rust 1.84 or later ✅[^resolver]. Without the key Cargo did not stop: it built with resolver 1 and printed "virtual workspace defaulting to `resolver = "1"` despite one or more workspace members being on edition 2024 which implies `resolver = "3"`", and `cargo build -q` printed nothing at all ✅[^lab]. The difference showed at run time: a feature that only a build dependency asked for was also on in the program's copy of that crate under resolver 1, and off under resolver 3 ✅[^lab]. An `edition` under `[workspace.package]` did not change the default, and drew a second warning because no member inherited it ✅[^lab]. Mechanism: [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md) Edge cases.
   - **`members = ["crates/*"]`.** Globs are allowed ✅[^ws]; every folder the glob matches must hold a `Cargo.toml`. A `crates/notes/` folder with only a `README.md` made `cargo build` fail with "failed to load manifest for workspace member", exit 101; `exclude = ["crates/notes"]` fixed it ✅[^lab].
   - **`[workspace.package]`.** Sixteen keys can be inherited, among them `version`, `edition`, `rust-version`, `license`, `publish` and `repository`; `name` is not one of them ✅[^ws], and `name.workspace = true` was rejected with "invalid type: map, expected a string" ✅[^lab]. `rust-version = "1.85"` is the lowest that edition 2024 accepts ✅[^lab-msrv], and with resolver 3 `cargo generate-lockfile` printed "Locking 13 packages to highest Rust 1.85 compatible versions" ✅[^lab].
   - **`[workspace.dependencies]`.** One version per dependency for every member. The workspace table cannot declare a dependency `optional`; a member adds `features` on top of the workspace's, and in edition 2024 on Rust 1.99 or later may set `default-features` ✅[^ws]. Listing the local crates there too (`tally-core = { path = … }`) lets members write `tally-core.workspace = true`.
   - **`[workspace.lints]`.** Applies only to members that say `[lints] workspace = true`; groups need `priority = -1`: `RB-L1` and `RB-L2` in `rust/best-practices/lints-formatting-and-ci.md`. The two lints here are examples, not a recommendation of this doc.
   - Profiles: `[profile.*]` is read only from this root manifest ✅[^ws]; which release settings pay off was measured in [release-builds-and-deployment.md](release-builds-and-deployment.md).

3. **Create each member with `cargo new` from the workspace root.**
   ```console
   $ cargo new --lib crates/tally-core
   $ cargo new crates/tally-cli
   ```
   The Cargo Book's `cargo new` page does not describe what happens inside a workspace ✅[^cargo-new]; in the lab, Cargo 1.100.1 did two things ✅[^lab]:
   - It wrote the new manifest with `version.workspace = true`, `edition.workspace = true`, `rust-version.workspace = true` and `license.workspace = true` (one line per key present in `[workspace.package]`) and `[lints] workspace = true`.
   - With an explicit list (`members = []`) it printed "Adding `billing` as member of workspace" and rewrote the list to `["crates/billing"]`; with the `crates/*` glob it left the root unchanged.

   The lab ran these with `--vcs none`, in a folder the repository ignores; from a workspace root that git does not ignore, `cargo new` creates no `.git` and no `.gitignore` anyway (step 1) ✅[^lab].

   Then declare dependencies by name only, for example `serde.workspace = true` under `[dependencies]` of `tally-core`, and `tally-core.workspace = true` in `tally-cli`.

4. **Keep the binary thin.** `tally-cli/src/main.rs` reads stdin, calls `tally_core::summarize`, prints JSON and maps the outcome to exit codes 0, 1 or 2; the counting logic, its error type and its tests live in `tally-core` ✅[^lab]. Integration tests can only use a library's public API, never `main.rs` ([testing.md](testing.md) Edge cases).

5. **Pin the toolchain** with `rust-toolchain.toml` at the root:
   ```toml
   [toolchain]
   channel = "1.100.0"
   components = ["rustfmt", "clippy"]
   ```
   - rustup uses this file unless `cargo +<toolchain>`, `RUSTUP_TOOLCHAIN` or a directory override says otherwise (the full precedence, with a lab run: `rust/fundamentals/toolchain-cargo-and-editions.md`); `components` lists extra components to install ✅[^rustup-overrides]. In `init/`, `rustup show active-toolchain` printed `1.100.0-x86_64-pc-windows-msvc (overridden by '…\init\rust-toolchain.toml')` and `cargo -V` printed `cargo 1.100.0`; `cargo +stable build --locked` still used 1.100.1 and passed ✅[^lab].
   - A toolchain named in the file that is not installed is installed on first use, unless `RUSTUP_AUTO_INSTALL=0` ✅[^rustup-env]. The lab set that variable in every script and pinned a version that was already installed, so it never tested the download path.
   - An exact version makes every machine and CI run the same compiler, Clippy and rustfmt, at the cost of a commit for each upgrade. Toolchains differ in the components they offer ✅[^rustup-overrides], and in what each machine has installed: the lab machine's stable 1.100.1 had no Clippy component, and `cargo +stable clippy` failed there ✅[^lab].

6. **Set the formatter's style edition** with a one-line `rustfmt.toml`:
   ```toml
   style_edition = "2024"
   ```
   `rustfmt` run by itself defaults to style edition 2015, while `cargo fmt` infers it from the package's `edition`; rustfmt's docs say that this can make the two disagree unless the style edition is set ✅[^rustfmt-config]. What the difference looked like (import sorting) is in `RB-L8` of `rust/best-practices/lints-formatting-and-ci.md`. In `init/`, `cargo fmt --all --check` exited 0 with this file ✅[^lab].

7. **Decide the `Cargo.lock` policy, and write it down.**
   - The Cargo team's 2023 guidance replaced "commit it for binaries, not for libraries" with "do what is best for their project", still suggesting committing it as the starting point; from nightly-2023-08-24, `cargo new` stopped ignoring `Cargo.lock` for libraries ✅[^blog-lock]. On 1.100.1, `cargo new --lib` wrote a `.gitignore` with only `/target`, and `git check-ignore Cargo.lock` exited 1 (not ignored) ✅[^lab].
   - Committing it gives deterministic builds: `git bisect`, CI that fails only because of new commits, and a fixed set of versions for checking an MSRV; it does not affect users of a library, whose builds resolve from `Cargo.toml` ✅[^faq-lock]. The same FAQ answer says `cargo install` picks the latest dependencies unless `--locked` is passed ✅[^faq-lock]; that is outdated since Cargo 1.100.0, where `cargo install` uses the packaged lock file by default (`RB-D5` in `rust/best-practices/dependencies-and-releases.md`).
   - With the lock file committed, test newer versions on purpose: the Cargo Book's example job runs `cargo update`, then build and test, with `continue-on-error: true` and `CARGO_RESOLVER_INCOMPATIBLE_RUST_VERSIONS: allow`; a scheduled job, or Dependabot or Renovate pull requests, are its other options ✅[^ci-guide].

8. **Ignore build output at the root.** Put `/target` in the repository's `.gitignore`: `cargo new` writes one only when it creates the repository (step 1) ✅[^lab].

9. **Add the dependency audit on day 1.** `cargo deny init`, list the licenses you accept under `[licenses] allow`, then `cargo deny check` in CI: `RB-D4` in `rust/best-practices/dependencies-and-releases.md` (the lab there showed the empty `allow` list failing the licenses check). The same `deny.toml` covers two more day-1 concerns: in `[bans]`, `multiple-versions` decides what happens when one crate appears in several versions (default `warn`), and `[bans.build]` configures checks on crates that run code at compile time, with `allow-build-scripts` listing the crates allowed to have a build script ✅[^deny-bans]. These settings flag crates and files; they do not inspect what a build script does. This lab did not run cargo-deny, because its advisories check fetches the RustSec database from GitHub.

10. **Add the CI gates.** All five passed in `init/`, each with exit 0 ✅[^lab]:
    ```sh
    cargo fmt --all --check
    cargo clippy --workspace --all-targets --locked -- -D warnings
    cargo test --workspace --locked
    cargo build -p tally-core --locked          # each member alone, one line per member
    cargo build -p tally-cli --locked
    RUSTDOCFLAGS="-D warnings" cargo doc --workspace --no-deps --locked
    ```
    Why each flag: `--locked` (`RB-D1`), `--all-targets` (`RB-L5`), warnings denied in CI and not in source, and `build.warnings` as the alternative on Cargo 1.97 and later (`RB-L6`), broken doc links (`RB-L9`), all in `rust/best-practices/`; one `-p` build per member catches features that only workspace-wide unification provided ([cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md) Takeaways).

## Verify
Run from the workspace root; the expected results are the lab's ✅[^lab].

| # | Command | Expected |
|---|---|---|
| 1 | `rustup show active-toolchain` | The pinned version, followed by `(overridden by '…rust-toolchain.toml')` |
| 2 | `cargo build` (without `-q`) | No line containing `virtual workspace defaulting to` |
| 3 | `git check-ignore Cargo.lock; echo $?` | `1`: the lock file is not ignored |
| 4 | The six commands of step 10 | Exit 0 each |
| 5 | `echo "a project structure" \| cargo run -q -p tally-cli` | `{"words":3,"longest":"structure"}`, exit 0 |
| 6 | `printf '   \n' \| cargo run -q -p tally-cli` | `tally: the text has no words` on stderr, exit 1 |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| ``warning: virtual workspace defaulting to `resolver = "1"` `` (not shown with `-q`) | No `resolver` in `[workspace]` ✅[^lab] | Add `resolver = "3"`; an `edition` under `[workspace.package]` does not count ✅[^lab] |
| `error: failed to load manifest for workspace member …\crates\notes`, exit 101 | The `crates/*` glob matched a folder without `Cargo.toml` ✅[^lab] | Move the folder, or add it to `exclude` ✅[^ws] |
| `error: invalid type: map, expected a string` at `name.workspace = true` | `name` cannot be inherited ✅[^lab] ✅[^ws] | Write the name in each member |
| ``warning: unused field `edition` in `workspace.package` `` (`cargo::unused_workspace_package_fields`) | No member inherits that key ✅[^lab] | Add `edition.workspace = true` to the members, or remove the key |
| A member folder got its own `.git` | `cargo new` ran in a folder the repository ignores ✅[^lab] | Delete the nested `.git`, or pass `--vcs none` ✅[^cargo-new] |
| `cargo clippy` or `cargo fmt` says the tool is not installed for the toolchain | The active toolchain lacks the component (the lab's stable 1.100.1 had neither) ✅[^lab] | List them in `components` of `rust-toolchain.toml` ✅[^rustup-overrides], or `rustup component add` |
| `Locking … to highest Rust 1.85 compatible versions` picks older versions than expected | Resolver 3 prefers versions whose `rust-version` fits yours ✅[^resolver] ✅[^lab] | Intended; raise `rust-version` (`RB-D10`) or test newer versions in a separate job (step 7) |

## Takeaways
- Every virtual workspace sets `resolver` explicitly; a missing one builds with resolver 1 and warns only without `-q` ✅[^lab]. [rule-candidate]
- Create members with `cargo new` from the workspace root, so each one inherits `[workspace.package]` and the workspace lints from its first commit ✅[^lab].
- A `crates/*` glob is safe only while every folder in `crates/` is a package; anything else goes into `exclude` ✅[^lab].
- Commit `Cargo.lock`, binaries and libraries alike, and run a separate job against the newest dependency versions ✅[^blog-lock] ✅[^ci-guide]. [rule-candidate]
- Pin the toolchain with its `rustfmt` and `clippy` components, and set `style_edition` in `rustfmt.toml`, so every machine formats and lints the same way ✅[^rustup-overrides] ✅[^rustfmt-config].

## Verification status
- Verified: 62 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-15

## References
- Lab: experiments E1 to E4 of [`research/rust/rust-project-init-2026-12-15/`](../../../research/rust/rust-project-init-2026-12-15/README.md) on 2026-12-15, Windows 11 x64 native, Cargo and rustc 1.100.1 and, inside `init/`, the 1.100.0 toolchain the example pins (Clippy 0.1.100, rustfmt 1.11.0), with `RUSTUP_AUTO_INSTALL=0`: `scripts/new_defaults.sh` (`out/e1_cargo_new_defaults.txt`), `scripts/init_workspace.sh` (`out/e2_init_workspace.txt`), `scripts/workspace_new_and_globs.sh` (`out/e3_workspace_new_and_globs.txt`) and `scripts/resolver.sh` (`out/e4_resolver_missing.txt`). [^lab]
- `RB-L7` in `rust/best-practices/lints-formatting-and-ci.md`: edition 2024 with `rust-version = "1.70"` was a manifest error naming 1.85 as the edition's minimum (lab of 2026-12-01). [^lab-msrv]
- [cargo new](https://doc.rust-lang.org/cargo/commands/cargo-new.html) — The Cargo Book, living (read 2026-12-15). Rank 1. Backs: Steps 1 and 3 (`--bin` default, `--lib`, edition default 2024, `--vcs` default and `none` inside a repository; nothing on workspaces). [^cargo-new]
- [Workspaces](https://doc.rust-lang.org/cargo/reference/workspaces.html) — The Cargo Book, living (read 2026-12-15). Rank 1. Backs: Step 2 (`resolver` in virtual workspaces, member globs and `exclude`, the inheritable `[workspace.package]` keys, `[workspace.dependencies]` rules, root-only profiles), Troubleshooting. [^ws]
- [Dependency Resolution: resolver versions](https://doc.rust-lang.org/cargo/reference/resolver.html#resolver-versions) — The Cargo Book, living (read 2026-12-15). Rank 1. Backs: Step 2 (`"3"` is the edition 2024 default, Rust 1.84+), Troubleshooting. [^resolver]
- [Overrides](https://rust-lang.github.io/rustup/overrides.html) — The rustup book, living (read 2026-12-15). Rank 1. Backs: Step 5 (precedence, the toolchain file's `channel` and `components`), Troubleshooting, Takeaways. [^rustup-overrides]
- [Environment variables](https://rust-lang.github.io/rustup/environment-variables.html) — The rustup book, living (read 2026-12-15). Rank 1. Backs: Step 5 (`RUSTUP_AUTO_INSTALL`, default 1, `0` disables automatic installation). [^rustup-env]
- [rustfmt Configurations.md: style_edition](https://github.com/rust-lang/rustfmt/blob/master/Configurations.md) — rustfmt project, living (read 2026-12-15). Rank 1. Backs: Step 6 (default 2015 for `rustfmt`, inferred from `edition` by `cargo fmt`, the inconsistency), Takeaways. [^rustfmt-config]
- [cargo-deny bans: configuration](https://embarkstudios.github.io/cargo-deny/checks/bans/cfg.html) — cargo-deny project, living (read 2026-12-15). Rank 1. Backs: Step 9 (`multiple-versions` and its default, the `[bans.build]` table and `allow-build-scripts`). [^deny-bans]
- [Change in Guidance on Committing Lockfiles](https://blog.rust-lang.org/2023/08/29/committing-lockfiles/) — Ed Page for the Cargo team, Rust Blog, 2023. Rank 1. Backs: Step 7 (old and new guidance, `cargo new` no longer ignoring `Cargo.lock` for libraries), Takeaways. [^blog-lock]
- [FAQ: Why have Cargo.lock in version control?](https://doc.rust-lang.org/cargo/faq.html#why-have-cargolock-in-version-control) — The Cargo Book, living (read 2026-12-15). Rank 1. Backs: Step 7 (what determinism gives, no effect on consumers, the `cargo install` sentence). [^faq-lock]
- [Continuous Integration: Verifying Latest Dependencies](https://doc.rust-lang.org/cargo/guide/continuous-integration.html#verifying-latest-dependencies) — The Cargo Book, living (read 2026-12-15). Rank 1. Backs: Step 7 (the `latest_deps` job, the options), Takeaways. [^ci-guide]

## Related
- [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md) — the next decision: modules or crates for the domains of one service.
- [service-structure-deep-dive.md](service-structure-deep-dive.md) — that decision worked through option by option, with one request followed through the folders.
- [service-configuration.md](service-configuration.md), [service-transports-and-integrations.md](service-transports-and-integrations.md), [service-messaging-and-outbox.md](service-messaging-and-outbox.md) — what comes after the first endpoint: environment variables, the other edges of the service, and events.
- [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md) — resolution, feature unification and profiles behind these tables.
- `rust/best-practices/lints-formatting-and-ci.md` and `rust/best-practices/dependencies-and-releases.md` — the CI policies this checklist links to.
- [build-a-command-line-tool.md](build-a-command-line-tool.md) — a thin `main` over a library, end to end.
- `rust/fundamentals/toolchain-cargo-and-editions.md` — rustup, `cargo new` basics and editions.
