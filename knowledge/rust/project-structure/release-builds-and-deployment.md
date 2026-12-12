---
schema: knowledge-doc/v1
type: concept
topic: rust/project-structure
status: verified
applies-to: ["Rust and Cargo 1.100.1 (edition 2024), Windows 11 x64 native lab of 2026-12-12 (x86_64-pc-windows-msvc, MSVC Build Tools 14.52)", "Lab binary: tokio 1.54.2, tokio-rustls 0.26.6, rustls 0.23.49, rcgen 0.14.12, aws-lc-rs 1.20.0 (each the latest release on crates.io on 2026-12-12)", "Docs only, latest on 2026-12-12: cargo-chef 0.1.78, cross 0.2.5, dist (cargo-dist) 0.34.0, sccache 0.21.0, Swatinem/rust-cache v2, distroless Debian 13 images; no musl target was installed"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, cargo, release-profile, lto, codegen-units, strip, panic-abort, opt-level, binary-size, build-time, static-linking, crt-static, msvc, musl, docker, multi-stage, cargo-chef, distroless, scratch, cross, cargo-dist, ci-cache, rust-cache, sccache]
ranked-sources: true
---

# Release builds and deployment for Rust services

## Summary
**TL;DR:** A Rust service usually ships as one binary, so deployment work comes down to three choices: how the release profile trades build time for size and speed, which C runtime the binary links, and how a Docker or CI build avoids recompiling every dependency. On a small Tokio + rustls service the lab built six profiles from clean, twice each: `lto = "fat"`, `codegen-units = 1`, `panic = "abort"` and `strip = true` together (`deploy`) cut the `.exe` from 3,217,408 to 2,401,280 bytes (25.4% smaller), while one clean build took 71–98 s for any profile ✅[^lab]. `strip = true` alone made the `.exe` 1,536 bytes larger, not smaller: Cargo already passed `-C strip=debuginfo` for `release` (`-C strip=symbols` for `strip = true`), and on `x86_64-pc-windows-msvc` debug information goes to a separate `.pdb` file, which kept the same size ✅[^lab] ✅[^rustc-codegen]. `-C target-feature=+crt-static` removed `VCRUNTIME140.dll` and the nine `api-ms-win-crt-*` imports for 194,048 more bytes ✅[^lab]. musl builds, cargo-chef images, distroless or scratch images, `cross`, `dist` and CI caches are described from their docs: the lab had no musl target and pulled no Docker images.
**Versions:** profiles and `+crt-static` ran with Rust and Cargo 1.100.1 natively on Windows 11 x64 on 2026-12-12; the tools only read about are listed with their versions in `applies-to`.
**Use this when:** you set `[profile.release]` for a service, need a binary that runs without a C runtime installed, write a Dockerfile for a Rust service, cross-compile for Linux, publish release binaries, or speed up Rust builds in CI.
**Not this doc:** what each profile key means, the profile defaults and a nine-profile size and speed table on Linux → [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md); `[target.<triple>]` linkers, `rustflags` precedence and the musl build stopping at a missing `std` → [cargo-config-and-cross-compilation.md](cargo-config-and-cross-compilation.md); `panic = "abort"` and `Drop` (`RB-E8`) → `rust/best-practices/error-handling-and-panics.md`; where compile time goes → `rust/performance/compiler-pipeline-and-compile-times.md`.

## Problem
`cargo build --release` is tuned for fast code with a reasonable build, not for the smallest artifact or the quickest rebuild. In production that shows up as: a CI build that recompiles hundreds of dependencies on every pipeline; Docker images that rebuild every dependency after any source change; a Linux binary that fails in a minimal image because glibc or `libgcc` is missing; a Windows binary that fails on a server without the Visual C++ runtime; and profile settings copied from a blog with no measurement behind them.

## Mental model
**Analogy:** building a release is packing a moving truck. `codegen-units` is how many packers work in parallel (faster, looser packing); `lto` is a final repack across all boxes (slow, tighter); `strip` and `panic = "abort"` leave the manuals and the emergency kit behind. Static linking takes along the furniture the new house would otherwise have to provide (the C runtime). cargo-chef and CI caches keep the boxes that did not change, so only new ones are packed again.

**Artifact:** the lab's profiles in the workspace `Cargo.toml` of `research/rust/rust-testing-deploy-tls-2026-12-12/`, each built with `cargo +stable build -p deploy-lab --profile <name>` ✅[^lab]:
```toml
[profile.rel-strip]
inherits = "release"
strip = true

[profile.rel-lto]
inherits = "release"
lto = "fat"

[profile.rel-cu1]
inherits = "release"
codegen-units = 1

[profile.rel-abort]
inherits = "release"
panic = "abort"

[profile.deploy]            # all four together
inherits = "release"
lto = "fat"
codegen-units = 1
panic = "abort"
strip = true
```

## How it works

### 1. Release profile settings
1. **Defaults.** The table of profile keys and their `dev`/`release` defaults is in [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md); a custom profile starts from another with `inherits` ✅[^cargo-profiles]. The Cargo Book lists `strip = "none"` for `release` ✅[^cargo-profiles], but Cargo passed `-C strip=debuginfo` for the lab's `release` build ✅[^lab]: since Rust 1.77, profiles without debug information default to `"debuginfo"`, as that doc explains.
2. **`codegen-units` and `lto`, in short.** More codegen units let LLVM work in parallel but may produce slower code; 1 may produce faster code and compiles slower ✅[^rustc-codegen]. Without an `lto` setting rustc runs "thin local LTO" (link-time optimization within the crate, across its codegen units) and skips even that when `codegen-units = 1`; `lto = "fat"` optimizes across every crate in the dependency graph at the cost of a longer link ✅[^rustc-codegen].
3. **`panic = "abort"`.** The process ends at the first panic instead of unwinding; Cargo ignores the setting for tests, benchmarks, build scripts and proc macros ✅[^cargo-profiles]. What that does to `Drop` and `catch_unwind`: `RB-E8`.
4. **`strip`.** `strip = true` means `"symbols"`: debug information and the symbol table are removed; `"debuginfo"` removes only debug information ✅[^cargo-profiles] ✅[^rustc-codegen]. rustc's docs say stripping symbols can make backtraces and profiler traces incomprehensible, and that it is no security or obfuscation measure ✅[^rustc-codegen]. On Windows MSVC, debug information goes to a separate `.pdb` file (`split-debuginfo = "packed"`, the only value supported there) ✅[^rustc-codegen].

### 2. Static linking of the C runtime
1. **Which targets.** Targets that offer both a static and a dynamic C runtime, such as MSVC and musl, choose with the `crt-static` target feature; the Reference lists musl targets such as `x86_64-unknown-linux-musl` as static by default ✅[^reference-linkage].
2. **How.** `RUSTFLAGS='-C target-feature=+crt-static' cargo build --release`; C code linked into the binary has to be compiled to match (on MSVC, `/MT` or `/MD`), and Rust code can test `cfg(target_feature = "crt-static")` ✅[^reference-linkage]. The Reference advises inspecting the resulting binary to confirm the linkage ✅[^reference-linkage]; the lab used `dumpbin /dependents` ✅[^lab].
3. **Linux.** A `*-unknown-linux-musl` build needs that target's standard library (`rustup target add`); without it the build stops at E0463, as `cargo-config-and-cross-compilation.md` shows. Not run here.

### 3. Docker images: multi-stage builds, cargo-chef, runtime image
1. **Multi-stage builds.** Several `FROM` lines name stages (`AS builder`); `COPY --from=builder` copies named files from an earlier stage into the final one, and `docker build --target <stage>` stops at a stage ✅[^docker-multistage].
2. **cargo-chef.** cargo-chef 0.1.78 moves the dependency build into its own Docker layer: `cargo chef prepare` writes a `recipe.json` (every `Cargo.toml` with its path, plus `Cargo.lock`), `cargo chef cook` builds only the dependencies from it, and the recipe, so the cached layer, stays the same as long as the dependencies do not change; the README reports speed-ups of up to 5× measured on some commercial projects ✅[^cargo-chef]. Its rules: the same Rust version in all stages, `cook` and `build` from the same working directory (Cargo's `.d` files hold absolute paths), `--target` on both `cook` and `build` in its musl example, and never run it locally on an existing codebase ✅[^cargo-chef].
3. **Runtime images.** distroless images hold only the application and its runtime dependencies, with no shell or package manager; `:debug` tags add a busybox shell ✅[^distroless]. `gcr.io/distroless/static-debian13` has CA certificates, time-zone data and `/etc/passwd` but no glibc; `base-nossl` adds glibc; `base` adds libssl ✅[^distroless-base]. `cc-debian13` adds `libgcc1` to that glibc image and is meant for "mostly-statically compiled" languages like Rust ✅[^distroless-cc]. `FROM scratch` is Docker's reserved minimal starting point, and a binary runs there only if it has no runtime dependencies ✅[^docker-base].
4. **A Dockerfile from those pieces** (the cargo-chef README's example, with its `debian:trixie-slim` runtime stage replaced by distroless `cc`; not built in the lab, because no Rust, cargo-chef or distroless image was available offline):
   ```dockerfile
   FROM lukemathwalker/cargo-chef:latest-rust-1 AS chef
   WORKDIR /app

   FROM chef AS planner
   COPY . .
   RUN cargo chef prepare --recipe-path recipe.json

   FROM chef AS builder
   COPY --from=planner /app/recipe.json recipe.json
   RUN cargo chef cook --release --recipe-path recipe.json   # dependency layer, cached
   COPY . .
   RUN cargo build --release --bin app

   FROM gcr.io/distroless/cc-debian13:nonroot AS runtime
   COPY --from=builder /app/target/release/app /app
   ENTRYPOINT ["/app"]
   ```
   A glibc build runs on `cc`; a fully static musl build can use `static` or `scratch` ✅[^distroless-cc] ✅[^distroless-base] ✅[^docker-base]. A service whose rustls client trusts `webpki-roots` carries its roots in the binary; one that loads the system store needs CA files in the image (`rust/ecosystem/tls-and-crypto-for-services.md`).

### 4. Cross-compiling and publishing binaries
- **`cross`** 0.2.5 does "zero setup" cross-compilation and cross-testing: it builds inside a container that provides the cross toolchain and cross-compiled libraries, needs Docker 20.10+ or Podman 3.4+, installs with `cargo install cross --git https://github.com/cross-rs/cross`, and reads settings from `Cross.toml` ✅[^cross]. `cross test` runs foreign binaries under QEMU, which needs a Linux kernel with `binfmt_misc` and runs unit tests one at a time ✅[^cross].
- **dist** (the cargo-dist project, 0.34.0 on crates.io) "distributes your binaries": `dist init` generates a GitHub Actions `release.yml` that runs plan, build, host, publish and announce when a version tag is pushed, and it can produce shell, PowerShell, npm, Homebrew and MSI installers ✅[^cargo-dist].

### 5. Caching Rust builds in CI
- **Swatinem/rust-cache v2** (a GitHub Action) caches `~/.cargo` and the dependency artifacts in `target/`, not the workspace's own crates, and sets `CARGO_INCREMENTAL=0`; its cache key includes the rustc version and hashes of `Cargo.lock` and `Cargo.toml`, and before saving it removes build artifacts older than a week; inputs include `shared-key`, `key`, `workspaces`, `cache-on-failure` and `save-if` ✅[^rust-cache].
- **sccache** 0.21.0 caches compiler outputs, locally or in cloud storage; Cargo calls it through `RUSTC_WRAPPER=sccache` or `build.rustc-wrapper`, and `sccache --show-stats` shows hits and misses ✅[^sccache]. It cannot cache crates that invoke the linker (`bin`, `dylib`, `cdylib`, `proc-macro`) or incrementally compiled crates, and `CARGO_INCREMENTAL=1` is an error unless `SCCACHE_ALLOW_INCREMENTAL` is set ✅[^sccache-rust].

## Worked example
`scripts/deploy.sh` on Windows 11 x64 (Rust 1.100.1, MSVC 14.52), 2026-12-12. `deploy-lab` is a 58-line program: it generates a self-signed certificate with rcgen, starts a `tokio-rustls` server on 127.0.0.1, connects to it with the aws-lc-rs provider and prints the negotiated protocol. Each profile was built from an empty profile folder, dependencies included, twice; every binary printed `reply=pong version=TLSv1_3 suite=TLS13_AES_256_GCM_SHA384` ✅[^lab]:

| Profile | Build, round 1 / round 2 | `.exe` bytes (both rounds) | vs `release` | `.pdb` bytes |
|---|---|---|---|---|
| `release` | 86.2 s / 73.3 s | 3,217,408 | — | 2,895,872 |
| `rel-strip` (`strip = true`) | 78.2 s / 74.9 s | 3,218,944 | +1,536 bytes | 2,895,872 |
| `rel-lto` (`lto = "fat"`) | 89.8 s / 91.7 s | 3,016,192 | −6.3% | 1,929,216 |
| `rel-cu1` (`codegen-units = 1`) | 87.3 s / 91.4 s | 2,949,120 | −8.3% | 2,527,232 |
| `rel-abort` (`panic = "abort"`) | 81.1 s / 71.3 s | 2,695,680 | −16.2% | 2,805,760 |
| `deploy` (all four) | 97.7 s / 91.7 s | 2,401,280 | −25.4% | 1,896,448 |

`scripts/strip_flags.sh` rebuilt `release` and `rel-strip` once more with `cargo build -v`: Cargo passed `-C strip=debuginfo` and `-C strip=symbols` to rustc for `deploy-lab`, the sizes repeated (3,217,408 and 3,218,944 bytes), and both wrote a 2,895,872-byte `.pdb` ✅[^lab].

Then `scripts/crt_static.sh` rebuilt `release` and `deploy` with `RUSTFLAGS="-C target-feature=+crt-static"` and listed each binary's imports with `dumpbin -dependents` ✅[^lab]:

| Binary | `.exe` bytes | Imported DLLs |
|---|---|---|
| `release` | 3,217,408 | `ws2_32`, `kernel32`, `ntdll`, `bcryptprimitives`, `api-ms-win-core-synch-l1-2-0`, **`VCRUNTIME140.dll`** and nine **`api-ms-win-crt-*`** (string, runtime, convert, environment, stdio, heap, utility, math, locale) |
| `release` + `+crt-static` (built in 75.2 s) | 3,411,456 | `ws2_32`, `kernel32`, `ntdll`, `bcryptprimitives`, `api-ms-win-core-synch-l1-2-0` |
| `deploy` | 2,401,280 | the same list as `release` |
| `deploy` + `+crt-static` (built in 93.2 s) | 2,595,328 | the same list as `release` + `+crt-static` |

Read the build times as magnitudes: the laptop had no load control, and one profile varied by up to 12.9 s between rounds; the sizes were identical in both rounds.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `strip = true` on `x86_64-pc-windows-msvc` | `.exe` 1,536 bytes larger than `release`; `.pdb` unchanged ✅[^lab] | `release` already got `-C strip=debuginfo` ✅[^lab], and debug information is in the `.pdb` on MSVC ✅[^rustc-codegen] |
| The same profile built twice from clean | Identical sizes; build times up to 12.9 s apart ✅[^lab] | Compare sizes once, times only over several runs |
| `codegen-units = 1` without `lto` | Also turns off the default thin local LTO ✅[^rustc-codegen] | Still smaller here: 2,949,120 vs 3,217,408 bytes ✅[^lab] |
| `panic = "abort"` with `cargo test` | Ignored: tests still unwind ✅[^cargo-profiles] | Cargo ignores `panic` for tests and benches ✅[^cargo-profiles] |
| `+crt-static` in `RUSTFLAGS` | C code linked into the binary must be compiled to match (`/MT` rather than `/MD` on MSVC) ✅[^reference-linkage] | It is a target feature, set with `-C target-feature` ✅[^reference-linkage] |
| glibc binary in `distroless/static` or `scratch` | No glibc in either image ✅[^distroless-base] ✅[^docker-base] | Use `cc` for glibc builds, or build for musl ✅[^distroless-cc] |
| cargo-chef stages on different Rust versions | "caching will not work as expected" ✅[^cargo-chef] | The README requires one Rust version in all stages ✅[^cargo-chef] |
| sccache with `CARGO_INCREMENTAL=1` | Error unless `SCCACHE_ALLOW_INCREMENTAL` ✅[^sccache-rust] | Incremental crates are not cached ✅[^sccache-rust] |
| rust-cache restored, workspace crates still rebuild | Expected ✅[^rust-cache] | Only dependencies are cached ✅[^rust-cache] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `lto = "fat"` | 3,016,192 vs 3,217,408 bytes ✅[^lab] | Longer link ✅[^rustc-codegen] |
| `codegen-units = 1` | 2,949,120 bytes ✅[^lab]; may run faster ✅[^rustc-codegen] | Less parallel compilation ✅[^rustc-codegen] |
| `panic = "abort"` | 2,695,680 bytes, the largest single cut ✅[^lab] | No unwinding and no `Drop` on panic (`RB-E8`) |
| `strip = true` | No smaller `.exe` on MSVC (+1,536 bytes) ✅[^lab] | Unreadable backtraces and profiles ✅[^rustc-codegen] |
| `+crt-static` (Windows) | No Visual C++ runtime DLLs imported ✅[^lab] | Larger `.exe` (3,411,456 vs 3,217,408 bytes) ✅[^lab] |
| cargo-chef layer | Dependencies rebuilt only when they change ✅[^cargo-chef] | Extra stages; one Rust version everywhere ✅[^cargo-chef] |
| distroless `cc` vs `scratch` | `cc` runs glibc builds ✅[^distroless-cc] | `scratch` needs a binary with no runtime dependencies ✅[^docker-base] |
| rust-cache vs sccache | rust-cache: one action, no cache server ✅[^rust-cache] | sccache: shared across machines, but not for linker-invoking crates ✅[^sccache-rust] |

## Takeaways
- Measure profiles on your own binary: on this service `panic = "abort"` cut more than `lto` or `codegen-units` alone ✅[^lab]. [rule-candidate]
- On MSVC, keep the `.pdb` out of the shipped package rather than relying on `strip` ✅[^rustc-codegen] ✅[^lab].
- After enabling `+crt-static`, check the imports with `dumpbin /dependents` ✅[^reference-linkage] ✅[^lab].
- In Docker, cook dependencies with cargo-chef in their own layer and run on distroless `cc` (glibc) or `static`/`scratch` (musl) ✅[^cargo-chef] ✅[^distroless-cc]. [rule-candidate]
- In CI, start with Swatinem/rust-cache; add sccache when several machines or pipelines should share compiled crates ✅[^rust-cache] ✅[^sccache].

## Verification status
- Verified: 82 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `deploy-lab/`, the profiles in the workspace `Cargo.toml`, `scripts/deploy.sh`, `scripts/deploy_matrix.sh` and `scripts/strip_flags.sh`, with `out/deploy_profiles.txt`, `out/deploy_crt_static.txt`, `out/deploy_strip_flags.txt`, `out/toolchain.txt` and `out/versions.txt`, run on 2026-12-12 natively on Windows 11 x64 with Rust 1.100.1. Programs, lock file and outputs: [`research/rust/rust-testing-deploy-tls-2026-12-12/`](../../../research/rust/rust-testing-deploy-tls-2026-12-12/README.md). [^lab]
- [Profiles](https://doc.rust-lang.org/cargo/reference/profiles.html) — The Cargo Book, living. Rank 1. Backs: How it works §1, Edge cases. [^cargo-profiles]
- [Codegen options](https://doc.rust-lang.org/rustc/codegen-options/index.html) — The rustc book, living. Rank 1. Backs: Summary, How it works §1, Edge cases, Trade-offs, Takeaways. [^rustc-codegen]
- [Linkage](https://doc.rust-lang.org/reference/linkage.html) — The Rust Reference, living. Rank 1. Backs: How it works §2, Edge cases, Takeaways (static and dynamic C runtimes). [^reference-linkage]
- [Multi-stage builds](https://docs.docker.com/build/building/multi-stage/) — Docker docs, living. Rank 1. Backs: How it works §3. [^docker-multistage]
- [Base images](https://docs.docker.com/build/building/base-images/) — Docker docs, living. Rank 1. Backs: How it works §3, Edge cases, Trade-offs (`scratch`). [^docker-base]
- [cargo-chef](https://github.com/LukeMathWalker/cargo-chef) — Luca Palmieri, project README, living (0.1.78 on crates.io on 2026-12-12). Rank 1. Backs: How it works §3, Edge cases, Trade-offs, Takeaways. [^cargo-chef]
- [distroless](https://github.com/GoogleContainerTools/distroless) — GoogleContainerTools, project README, living. Rank 1. Backs: How it works §3 (contents, `:debug`). [^distroless]
- [distroless base image](https://github.com/GoogleContainerTools/distroless/blob/main/base/README.md) — GoogleContainerTools, living. Rank 1. Backs: How it works §3, Edge cases (`static`, `base-nossl`, `base`). [^distroless-base]
- [distroless cc image](https://github.com/GoogleContainerTools/distroless/blob/main/cc/README.md) — GoogleContainerTools, living. Rank 1. Backs: How it works §3, Edge cases, Trade-offs, Takeaways. [^distroless-cc]
- [cross](https://github.com/cross-rs/cross) — cross-rs, project README, living (0.2.5 on crates.io on 2026-12-12). Rank 1. Backs: How it works §4. [^cross]
- [dist](https://axodotdev.github.io/cargo-dist/book/) — axo, the dist (cargo-dist) book, living (0.34.0 on crates.io on 2026-12-12). Rank 1. Backs: How it works §4. [^cargo-dist]
- [rust-cache](https://github.com/Swatinem/rust-cache) — Arpad Borsos, project README (v2), living. Rank 1. Backs: How it works §5, Edge cases, Trade-offs, Takeaways. [^rust-cache]
- [sccache](https://github.com/mozilla/sccache) — Mozilla, project README, living (0.21.0 on crates.io on 2026-12-12). Rank 1. Backs: How it works §5, Takeaways. [^sccache]
- [sccache: Rust](https://github.com/mozilla/sccache/blob/main/docs/Rust.md) — Mozilla, living. Rank 1. Backs: How it works §5, Edge cases, Trade-offs. [^sccache-rust]

## Related
- [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md) — profile keys, defaults and a nine-profile table measured on Linux.
- [cargo-config-and-cross-compilation.md](cargo-config-and-cross-compilation.md) — `[target.<triple>]`, `rustflags` sources and musl targets.
- [test-tooling-nextest-insta-mockall.md](test-tooling-nextest-insta-mockall.md) — the test runs a pipeline does before the release build.
- `rust/performance/compiler-pipeline-and-compile-times.md` — why builds take the time they do.
- `rust/ecosystem/tls-and-crypto-for-services.md` — the TLS stack inside the lab binary and root certificates in containers.
