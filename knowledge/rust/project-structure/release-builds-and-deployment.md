---
schema: knowledge-doc/v1
type: concept
topic: rust/project-structure
status: verified
applies-to: ["Rust and Cargo 1.100.1 (edition 2024), Windows 11 x64 native lab of 2026-12-12 (x86_64-pc-windows-msvc, MSVC Build Tools 14.52)", "Lab binary: tokio 1.54.2, tokio-rustls 0.26.6, rustls 0.23.49, rcgen 0.14.12, aws-lc-rs 1.20.0 (each the latest release on crates.io on 2026-12-12)", "Docker lab of 2026-12-13, same machine, Docker Desktop 4.96.3 (engine 29.9.2, Linux containers): official images rust:1.100.1 (Debian 13) and rust:1.100.1-alpine, lukemathwalker/cargo-chef:0.1.78-rust-1.100.1, gcr.io/distroless/cc-debian13:nonroot, ghcr.io/cross-rs/aarch64-unknown-linux-gnu:0.2.5 (digests in the lab README); cross 0.2.5 from crates.io", "Second lab of 2026-12-13: cross 0.2.5 inside a rust:1.100.1 container with Debian docker-cli 26.1.5 and the Docker Desktop socket; dist (cargo-dist) 0.34.0 and sccache 0.21.0 from crates.io on the Windows host; Swatinem/rust-cache v2 (commit d1527c8f) with dtolnay/rust-toolchain@stable (Rust 1.100.1) on GitHub-hosted ubuntu-latest (image ubuntu-26.04)"]
last-verified: 2026-12-13
last-updated: 2026-12-13
tags: [rust, cargo, release-profile, lto, codegen-units, strip, panic-abort, opt-level, binary-size, build-time, static-linking, crt-static, msvc, musl, docker, multi-stage, cargo-chef, distroless, scratch, cross, cargo-dist, ci-cache, rust-cache, sccache]
ranked-sources: true
---

# Release builds and deployment for Rust services

## Summary
**TL;DR:** A Rust service usually ships as one binary, so deployment work comes down to three choices: how the release profile trades build time for size and speed, which C runtime the binary links, and how a Docker or CI build avoids recompiling every dependency. On a small Tokio + rustls service the lab built six profiles from clean, twice each: `lto = "fat"`, `codegen-units = 1`, `panic = "abort"` and `strip = true` together (`deploy`) cut the `.exe` from 3,217,408 to 2,401,280 bytes (25.4% smaller), while one clean build took 71–98 s for any profile ✅[^lab]. `strip = true` alone made the `.exe` 1,536 bytes larger, not smaller: Cargo already passed `-C strip=debuginfo` for `release` (`-C strip=symbols` for `strip = true`), and on `x86_64-pc-windows-msvc` debug information goes to a separate `.pdb` file, which kept the same size ✅[^lab] ✅[^rustc-codegen]. `-C target-feature=+crt-static` removed `VCRUNTIME140.dll` and the nine `api-ms-win-crt-*` imports for 194,048 more bytes ✅[^lab]. In Docker on Linux, a musl build came out `static-pie linked` and ran on `FROM scratch`, while the glibc build failed there with `exec /app: no such file or directory` until it was rebuilt with `+crt-static` ✅[^lab]. With cargo-chef, a source-only change rebuilt the image in 3.2 s against 46.8 s from cold (one run each), because the dependency layer stayed cached ✅[^lab] ✅[^cargo-chef]. cross 0.2.5 stopped on the Windows host before building, because rustup 1.29.3 refused the Linux toolchain it asked for; its aarch64 image built and ran the binary when given a Linux toolchain by hand, and cross itself built and ran it from inside a Linux container once the project and toolchain paths were the same for the outer container and the Docker daemon (`CROSS_CONTAINER_IN_CONTAINER=true` failed on Docker Desktop's `overlayfs` storage driver) ✅[^lab]. dist 0.34.0 packaged the host build as a zip with SHA-256 files; on GitHub Actions a warm Swatinem/rust-cache cut the build from 47.2 s to 3.0 s; a warm local sccache cut a clean release build from 65.7 s (no wrapper) to 14.5 s, while filling it took 118.2 s (one run each) ✅[^lab].
**Versions:** profiles and `+crt-static` on MSVC ran with Rust and Cargo 1.100.1 natively on Windows 11 x64 on 2026-12-12; the Linux builds, images and cross on 2026-12-13 in Docker Desktop on the same machine, with Rust 1.100.1 inside the images; dist and sccache on 2026-12-13 natively on the same machine; rust-cache on 2026-12-13 on GitHub-hosted runners; images and tools are listed in `applies-to`.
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
3. **Linux.** A `*-unknown-linux-musl` build needs that target's standard library (`rustup target add`); without it the build stops at E0463, as `cargo-config-and-cross-compilation.md` shows. In the official `rust:1.100.1-alpine` image the host target already is `x86_64-unknown-linux-musl`, so a plain `cargo build --release` gave a `static-pie linked` binary for which `ldd` printed `statically linked` ✅[^lab]. The same build in `rust:1.100.1` (Debian 13) linked `libgcc_s.so.1`, `libc.so.6` and the loader `/lib64/ld-linux-x86-64.so.2` dynamically ✅[^lab].
4. **glibc static.** `RUSTFLAGS="-C target-feature=+crt-static"` with `--target x86_64-unknown-linux-gnu` printed none of the `statically linked applications` linker warnings that the aarch64 build in the Worked example did, and gave a `static-pie linked` binary, 6,769,848 bytes against 5,587,976 for the dynamic glibc build and 5,610,824 for musl (all `release`, not stripped) ✅[^lab]. The Reference lists only musl targets among the static-by-default ones ✅[^reference-linkage]. The lab binary resolves no host names, so name lookup in a static glibc binary was not tested.

### 3. Docker images: multi-stage builds, cargo-chef, runtime image
1. **Multi-stage builds.** Several `FROM` lines name stages (`AS builder`); `COPY --from=builder` copies named files from an earlier stage into the final one, and `docker build --target <stage>` stops at a stage ✅[^docker-multistage].
2. **cargo-chef.** cargo-chef 0.1.78 moves the dependency build into its own Docker layer: `cargo chef prepare` writes a `recipe.json` (every `Cargo.toml` with its path, plus `Cargo.lock`), `cargo chef cook` builds only the dependencies from it, and the recipe, so the cached layer, stays the same as long as the dependencies do not change; the README reports speed-ups of up to 5× measured on some commercial projects ✅[^cargo-chef]. Its rules: the same Rust version in all stages, `cook` and `build` from the same working directory (Cargo's `.d` files hold absolute paths), `--target` on both `cook` and `build` in its musl example, and never run it locally on an existing codebase ✅[^cargo-chef]. Its images are tagged `<cargo-chef version>-rust-<rust tag>`, so `0.1.78-rust-1.100.1` pins both ✅[^cargo-chef]. In the lab, the `cook` layer was reused after a source-only change and rebuilt after a dependency change in `Cargo.toml` (timings in the worked example), with `cook` and `build` both limited to `-p deploy-lab` ✅[^lab].
3. **Runtime images.** distroless images hold only the application and its runtime dependencies, with no shell or package manager; `:debug` tags add a busybox shell ✅[^distroless]. `gcr.io/distroless/static-debian13` has CA certificates, time-zone data and `/etc/passwd` but no glibc; `base-nossl` adds glibc; `base` adds libssl ✅[^distroless-base]. `cc-debian13` adds `libgcc1` to everything in `base` and is meant for "mostly-statically compiled" languages like Rust ✅[^distroless-cc]. The `:nonroot` image used in the lab set `User` to `65532`, the `nonroot` entry of its `/etc/passwd` ✅[^lab]. `FROM scratch` is Docker's reserved minimal starting point, and a binary runs there only if it has no runtime dependencies ✅[^docker-base].
4. **A Dockerfile from those pieces**, built in the lab on 2026-12-13 as `docker/chef.Dockerfile`: the cargo-chef README's example with pinned images, `deploy-lab` instead of `app`, and its `debian:trixie-slim` runtime stage (which copies the binary to `/usr/local/bin`) replaced by distroless `cc` with the binary at `/app` ✅[^lab] ✅[^cargo-chef]. The build context was a copy of the lab workspace (root `Cargo.toml`, `Cargo.lock` and the four member folders):
   ```dockerfile
   FROM lukemathwalker/cargo-chef:0.1.78-rust-1.100.1 AS chef
   WORKDIR /app

   FROM chef AS planner
   COPY . .
   RUN cargo chef prepare --recipe-path recipe.json

   FROM chef AS builder
   COPY --from=planner /app/recipe.json recipe.json
   RUN cargo chef cook --release -p deploy-lab --recipe-path recipe.json   # dependency layer, cached
   COPY . .
   RUN cargo build --release -p deploy-lab --bin deploy-lab

   FROM gcr.io/distroless/cc-debian13:nonroot AS runtime
   COPY --from=builder /app/target/release/deploy-lab /app
   ENTRYPOINT ["/app"]
   ```
   The musl variant, `docker/chef-musl.Dockerfile`, starts from `rust:1.100.1-alpine`, installs cargo-chef with `cargo install --locked cargo-chef --version 0.1.78` (the README's musl example runs `cargo install --locked cargo-chef`, without a version) and ends `FROM scratch`; Alpine's host target already is musl, so it needs no `--target` ✅[^lab] ✅[^cargo-chef].
   A glibc build runs on `cc`; a fully static musl build can use `static` or `scratch` ✅[^distroless-cc] ✅[^distroless-base] ✅[^docker-base]. A service whose rustls client trusts `webpki-roots` carries its roots in the binary; one that loads the system store needs CA files in the image (`rust/ecosystem/tls-and-crypto-for-services.md`).

### 4. Cross-compiling and publishing binaries
- **`cross`** does "zero setup" cross-compilation and cross-testing: it builds inside a container that provides the cross toolchain and cross-compiled libraries and reads settings from `Cross.toml` ✅[^cross]. The README on `main` asks for Docker 20.10+ or Podman 3.4+ and installs the `main` branch with `cargo install cross --git https://github.com/cross-rs/cross` ✅[^cross]; 0.2.5 is the crates.io release. `cross test` runs foreign binaries under QEMU, which needs a Linux kernel with `binfmt_misc` and runs unit tests one at a time ✅[^cross].
- **cross on a Windows host.** `cargo install --locked cross` from crates.io gave 0.2.5 ✅[^lab]. On any host other than `x86_64-unknown-linux-gnu`, for a target that needs Docker, cross 0.2.5 swaps the host triple in the toolchain path for `x86_64-unknown-linux-gnu` ✅[^cross-src], so on Windows it looked for `stable-x86_64-unknown-linux-gnu`, ran `rustup toolchain add stable-x86_64-unknown-linux-gnu --profile minimal` and stopped: rustup 1.29.3 answered `toolchain 'stable-x86_64-unknown-linux-gnu' may not be able to run on this system` and asked for `--force-non-host` ✅[^lab]. cross stopped at that step, before any Docker call, and built nothing ✅[^lab]; the aarch64 image that `out/cross_windows.txt` lists at the end was pulled by `scripts/cross_image.sh`, which ran before that capture.
- **What the cross image provides.** `ghcr.io/cross-rs/aarch64-unknown-linux-gnu:0.2.5`, the image cross 0.2.5 uses for that target, is Ubuntu 16.04 with glibc 2.23 and sets `CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_LINKER=aarch64-linux-gnu-gcc`, `CC_aarch64_unknown_linux_gnu`, `CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_RUNNER=/linux-runner aarch64` and `QEMU_LD_PREFIX` ✅[^lab]. With the Linux toolchain of `rust:1.100.1` (plus `rustup target add aarch64-unknown-linux-gnu`) mounted in, a plain `cargo build --target aarch64-unknown-linux-gnu` built `deploy-lab`, and `cargo run` ran it through the QEMU runner ✅[^lab].
- **cross from inside a Linux container.** The 0.2.5 README's "Docker in Docker" section: cross then needs the host's Docker daemon, normally through the mounted socket `/var/run/docker.sock`; it must find and mount the right host paths, including the project directory and the parent container's root; `CROSS_CONTAINER_IN_CONTAINER=true` tells it that it runs in a container; and finding the container's root works only with the overlay2 storage driver ✅[^cross-025]. In the lab, cross 0.2.5 ran inside a `rust:1.100.1` (Debian 13) container with Docker Desktop's socket mounted and Debian's `docker-cli` 26.1.5 package installed ✅[^lab]:
  1. With `CROSS_CONTAINER_IN_CONTAINER=true` and the project in the container's own filesystem, cross stopped with `want driver overlay2, got overlayfs`, exit 1: Docker Desktop 4.96.3 reported the storage driver `overlayfs` ✅[^lab], and cross 0.2.5 reads the container's root from `GraphDriver.Data.MergedDir` only when the driver is `overlay2` ✅[^cross-src-docker].
  2. Without that variable, with the project, `CARGO_HOME` and `RUSTUP_HOME` in a folder of the Docker VM mounted at the same path in the outer container, `cross build --release -p deploy-lab --target aarch64-unknown-linux-gnu` worked: cross started `ghcr.io/cross-rs/aarch64-unknown-linux-gnu:0.2.5` with those paths as `-v` sources (`/project`, `/cargo`, `/rust` read-only, `/target`), and built `ELF 64-bit LSB pie executable, ARM aarch64 … dynamically linked, interpreter /lib/ld-linux-aarch64.so.1`, 4,558,112 bytes ✅[^lab]. Before that it added `rust-src`, and in step 1 the aarch64 `rust-std`, to the toolchain itself ✅[^lab].
  3. `cross run` ran the binary through `/linux-runner aarch64` and printed `reply=pong version=TLSv1_3 …`; `cross test` built and ran the binary's test harness (`running 0 tests`, `test result: ok`), exit 0 ✅[^lab]. No cross container was left running ✅[^lab].
- **dist** (the cargo-dist project, 0.34.0 on crates.io) "distributes your binaries": `dist init` generates a GitHub Actions `release.yml` that runs plan, build, host, publish and announce when a version tag is pushed, and it can produce shell, PowerShell, npm, Homebrew and MSI installers ✅[^cargo-dist]. `dist = true` under `[package.metadata.dist]` overrides signals like `publish = false`, and `repository` is "essentially required" ✅[^cargo-dist-config].
- **dist in the lab** (dist 0.34.0 on a scratch copy of the lab workspace, Windows host; the GitHub release itself was not run) ✅[^lab]:
  1. `dist init --yes` added `[profile.dist]` (`inherits = "release"`, `lto = "thin"`) to the root `Cargo.toml` and wrote `dist-workspace.toml` (after step 3 it held `cargo-dist-version = "0.34.0"`, `ci = "github"`, `installers = []`, targets `aarch64-apple-darwin`, `aarch64-unknown-linux-gnu`, `x86_64-apple-darwin`, `x86_64-unknown-linux-gnu`, `x86_64-pc-windows-msvc`), then stopped with `This workspace doesn't have anything for dist to Release!`, because the workspace sets `publish = false`.
  2. With `[package.metadata.dist] dist = true` in `deploy-lab/Cargo.toml` it stopped at `Github CI support requires you to specify the URL of your repository`. Both errors exited with code 127.
  3. With a `repository` URL (a placeholder) it generated `.github/workflows/release.yml`, 296 lines: triggers `pull_request` and pushed tags matching `**[0-9]+.[0-9]+.[0-9]+*`; `contents: write`; jobs `plan`, `build-local-artifacts`, `build-global-artifacts`, `host` (`dist host --steps=upload --steps=release`, then `gh release create`) and `announce`; dist installed in CI by `curl … cargo-dist/releases/download/v0.34.0/cargo-dist-installer.sh | sh`. With no installers configured there was no publish job.
  4. `dist plan` listed `source.tar.gz`, `sha256.sum`, a `.tar.xz` for each macOS and Linux target, a `.zip` for Windows, and a `.sha256` file for each archive. `dist build` built only the host target, `x86_64-pc-windows-msvc`, with the `dist` profile and `--workspace`, into `target/distrib` (sizes in the worked example).

### 5. Caching Rust builds in CI
- **Swatinem/rust-cache v2** (a GitHub Action) caches `~/.cargo` and the dependency artifacts in `target/`, not the workspace's own crates, and sets `CARGO_INCREMENTAL=0`; its cache key includes the rustc version and hashes of `Cargo.lock` and `Cargo.toml`, and before saving it removes build artifacts older than a week; inputs include `shared-key`, `key`, `workspaces`, `cache-on-failure` and `save-if` ✅[^rust-cache].
- **rust-cache in a lab workflow** (`ci/rust-cache-lab.yml`: GitHub-hosted `ubuntu-latest`, which ran image `ubuntu-26.04`; Rust 1.100.1 from `dtolnay/rust-toolchain@stable`; `Swatinem/rust-cache@v2` with `workspaces` set to the lab folder; `cargo build --locked --release -p deploy-lab`; one run each, on a temporary branch on 2026-12-13) ✅[^lab]:

  | Run | rust-cache step | Build | Post step |
  |---|---|---|---|
  | Cold | `No cache found.` | 39 crates compiled, 47.2 s | cleaned `target/` and the registry, saved 107,297,959 bytes |
  | Warm, the next push | `Cache hit for: v0-rust-build-Linux-x64-0c0b627b-91434bb5`, `full match: true`, `target/` restored with 889 files; the step took 2 s | 1 crate compiled (`deploy-lab`), 3.0 s | `Cache up-to-date.` |
  | An earlier run whose build step failed (a `grep` in the workflow's own script, under `pipefail`; not a compile error) | `No cache found.` | failed | skipped, so nothing was saved and the next run was the cold one above |

  The log listed the key's Rust input as the rustc version, host and commit hash (`1.100.1 x86_64-unknown-linux-gnu 20ddd017…`) ✅[^lab]; the README adds the hashes of `Cargo.lock` and of every member's `Cargo.toml`, and environment variables with prefixes such as `CARGO` and `RUST` ✅[^rust-cache]. `dtolnay/rust-toolchain` had already written `CARGO_INCREMENTAL=0` to the job environment before rust-cache ran ✅[^lab]. Saving only after a successful job matches `cache-on-failure` defaulting to `false` ✅[^rust-cache].
- **sccache** 0.21.0 caches compiler outputs, locally or in cloud storage; Cargo calls it through `RUSTC_WRAPPER=sccache` or `build.rustc-wrapper`, and `sccache --show-stats` shows hits and misses ✅[^sccache]. It cannot cache crates that invoke the linker (`bin`, `dylib`, `cdylib`, `proc-macro`) or incrementally compiled crates, and `CARGO_INCREMENTAL=1` is an error unless `SCCACHE_ALLOW_INCREMENTAL` is set ✅[^sccache-rust]. The local cache defaults to `%LOCALAPPDATA%\Mozilla\sccache` on Windows, moves with `SCCACHE_DIR`, and holds 10 GB by default ✅[^sccache-local].
- **sccache in the lab** (`scripts/sccache.sh`: sccache 0.21.0 on the Windows host, `RUSTC_WRAPPER` set to it, `SCCACHE_DIR` in a gitignored folder, `cargo build --locked --release -p deploy-lab` from an empty target folder each time, 41 crates; one run each, nothing else running) ✅[^lab]:

  | Build | Wall time | `sccache --show-stats` |
  |---|---|---|
  | No wrapper | 65.7 s | — |
  | sccache, empty cache | 118.2 s | 298 misses: 41 Rust, 257 C/C++; cache 38 MiB |
  | sccache, warm cache | 14.5 s | 297 hits (40 Rust, 257 C/C++), 1 Rust miss, hit rate 99.66% |
  | sccache, `cargo build` (dev profile) after the two | — | 0 hits, 298 misses: the release entries did not serve it |

  Every run counted 13 non-cacheable calls: 7 `crate-type (bin)`, 4 `missing input`, 1 `crate-type (proc-macro)` and 1 `-` ✅[^lab]; `bin` and `proc-macro` are the linker-invoking types the docs name ✅[^sccache-rust]. With `CARGO_INCREMENTAL=1` the build stopped: `sccache: incremental compilation is prohibited: Unset CARGO_INCREMENTAL to continue, or set SCCACHE_ALLOW_INCREMENTAL=1 …`, cargo exit code 101 ✅[^lab].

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

**Linux builds in Docker** (2026-12-13, same laptop, Docker Desktop 4.96.3; `scripts/musl_static.sh`, `release` profile, one build each) ✅[^lab]:

| Build | Image | `file` | `ldd` | Bytes | On `FROM scratch` |
|---|---|---|---|---|---|
| `x86_64-unknown-linux-musl` (host target) | `rust:1.100.1-alpine` | `static-pie linked` | `statically linked` | 5,610,824 | `reply=pong …`, exit 0 |
| `x86_64-unknown-linux-gnu` | `rust:1.100.1` | `dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2` | `libgcc_s.so.1`, `libc.so.6`, `ld-linux-x86-64.so.2` | 5,587,976 | `exec /app: no such file or directory`, exit 255 |
| gnu with `+crt-static`, `--target x86_64-unknown-linux-gnu` | `rust:1.100.1` | `static-pie linked` | `statically linked` | 6,769,848 | `reply=pong …`, exit 0 |

The three clean builds took 93.3 s (musl, crates downloaded into an empty registry volume first), 42.0 s (gnu) and 37.6 s (gnu static) of wall time.

**cargo-chef images** (`scripts/chef.sh`, the Dockerfile in How it works §3 and its musl variant; one run each; the context copy got a unique `[package.metadata]` value per run, so no layer from an earlier run could be reused) ✅[^lab]:

| Build | distroless `cc` (glibc) | `scratch` (musl) |
|---|---|---|
| 1. Cold, `--no-cache` | 46.8 s; `cook` 43.2 s, `cargo build` 1.8 s | 182.4 s; `cargo install cargo-chef` 81.0 s, `cook` 92.7 s, `cargo build` 6.8 s |
| 2. A comment appended to `src/main.rs` | 3.2 s; `cook` `CACHED`, `cargo build` 1.7 s | 8.4 s; `cook` `CACHED`, `cargo build` 6.9 s |
| 3. Feature `"time"` added to the tokio dependency in `deploy-lab/Cargo.toml` | 47.3 s; `cook` 43.8 s | 97.9 s; `cook` 89.4 s |
| Image size (`docker image inspect`) | 50,636,773 bytes (the base image alone: 42,968,376, `out/docker_images_2.txt`) | 7,788,689 bytes |
| Files in `docker export` of a container | 1,642 | 7: `/app`, `.dockerenv`, `dev/console` and four files in `etc/` |
| `User` | `65532` (`nonroot` in `/etc/passwd`) | empty: the Dockerfile sets no `USER` |
| `docker run` | `reply=pong version=TLSv1_3 …` | the same |

Like the Windows times, these are single runs on one laptop: magnitudes, not benchmarks.

**aarch64** (`scripts/cross_windows.sh`, then `scripts/cross_image.sh`; the image pull took 38.7 s) ✅[^lab]:

| Step | Result |
|---|---|
| `cross build -p deploy-lab --target aarch64-unknown-linux-gnu` on the Windows host | ``couldn't install toolchain `stable-x86_64-unknown-linux-gnu` ``, exit 1; toolchain list unchanged |
| `cargo build --locked --release --target aarch64-unknown-linux-gnu` in the cross image | 42.5 s; `ELF 64-bit LSB shared object, ARM aarch64 … dynamically linked, interpreter /lib/ld-linux-aarch64.so.1`, 4,558,072 bytes |
| The same with `+crt-static` | 40.4 s; linker warnings that `getaddrinfo` and `getpwuid_r` in a static binary need the build's glibc shared libraries at run time; `statically linked`, 5,086,992 bytes |
| Both binaries under `/linux-runner aarch64` (QEMU), and `cargo run` | `reply=pong version=TLSv1_3 suite=TLS13_AES_256_GCM_SHA384` |
| Static binary in `FROM --platform=linux/arm64 scratch`, `docker run --platform linux/arm64` | image architecture `arm64`; the same reply, exit 0 (Docker Desktop emulated arm64 with no setup) |
| `scripts/cross_linux.sh`: `cross build` inside a `rust:1.100.1` container, socket mounted, `CROSS_CONTAINER_IN_CONTAINER=true` | `want driver overlay2, got overlayfs`, exit 1 |
| The same without the variable, paths identical inside and outside (How it works §4) | 54.2 s (one run), cargo-reported 49.15 s; `pie executable, ARM aarch64 … dynamically linked`, 4,558,112 bytes; `cross run` and `cross test` exit 0 |

**dist** (`scripts/dist.sh`, dist 0.34.0, `dist build` on the Windows host; files in `target/distrib`) ✅[^lab]:

| File | Bytes | Content |
|---|---|---|
| `deploy-lab-x86_64-pc-windows-msvc.zip` | 1,636,738 | `deploy-lab.exe`, 3,431,424 bytes, built with `[profile.dist]`; extracted, it printed `reply=pong …` |
| `deploy-lab-x86_64-pc-windows-msvc.zip.sha256` | 105 | `104d1964…0f7125 *deploy-lab-x86_64-pc-windows-msvc.zip`, equal to `sha256sum` of the zip |
| `source.tar.gz` and `source.tar.gz.sha256` | 31,036 and 81 | the source archive and its hash |
| `sha256.sum` | 185 | both hashes in one file |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `strip = true` on `x86_64-pc-windows-msvc` | `.exe` 1,536 bytes larger than `release`; `.pdb` unchanged ✅[^lab] | `release` already got `-C strip=debuginfo` ✅[^lab], and debug information is in the `.pdb` on MSVC ✅[^rustc-codegen] |
| The same profile built twice from clean | Identical sizes; build times up to 12.9 s apart ✅[^lab] | Compare sizes once, times only over several runs |
| `codegen-units = 1` without `lto` | Also turns off the default thin local LTO ✅[^rustc-codegen] | Still smaller here: 2,949,120 vs 3,217,408 bytes ✅[^lab] |
| `panic = "abort"` with `cargo test` | Ignored: tests still unwind ✅[^cargo-profiles] | Cargo ignores `panic` for tests and benches ✅[^cargo-profiles] |
| `+crt-static` in `RUSTFLAGS` | C code linked into the binary must be compiled to match (`/MT` rather than `/MD` on MSVC) ✅[^reference-linkage] | It is a target feature, set with `-C target-feature` ✅[^reference-linkage] |
| glibc binary in `distroless/static` or `scratch` | On `scratch`: `exec /app: no such file or directory`, exit 255 ✅[^lab] | No glibc in either image ✅[^distroless-base] ✅[^docker-base], and the binary needs the loader `/lib64/ld-linux-x86-64.so.2` ✅[^lab]; use `cc`, build for musl, or add `+crt-static` ✅[^distroless-cc] ✅[^lab] |
| `+crt-static` on `x86_64-unknown-linux-gnu` | No linker warning in the Debian 13 image, `static-pie linked`, ran on `scratch`; 21% larger than the dynamic build ✅[^lab] | The Reference lists only musl targets as static by default and advises checking the result ✅[^reference-linkage]; `file` and `ldd` did ✅[^lab] |
| cargo-chef, source-only change | `cook` layer `CACHED`; 3.2 s instead of 46.8 s ✅[^lab] | The recipe did not change ✅[^cargo-chef] |
| cargo-chef, dependency change in `Cargo.toml` | `cook` ran again: 47.3 s ✅[^lab] | The recipe holds every manifest, so the layer key changed ✅[^cargo-chef] |
| cargo-chef stages on different Rust versions | "caching will not work as expected" ✅[^cargo-chef] | The README requires one Rust version in all stages ✅[^cargo-chef] |
| cross 0.2.5 on native Windows, rustup 1.29.3 | Stops before building: rustup refuses the non-host toolchain `stable-x86_64-unknown-linux-gnu` without `--force-non-host` ✅[^lab] | cross 0.2.5 uses the `x86_64-unknown-linux-gnu` toolchain on every other host for targets built in Docker ✅[^cross-src]; installing one with `--force-non-host` was not tried |
| cross 0.2.5 in a container on Docker Desktop 4.96.3, `CROSS_CONTAINER_IN_CONTAINER=true` | `want driver overlay2, got overlayfs` ✅[^lab] | It locates the container's root only on overlay2 ✅[^cross-025] ✅[^cross-src-docker]; mounting the paths at the same location on both sides worked ✅[^lab] |
| dist on a workspace with `publish = false` | `dist init --yes` writes its config, then finds nothing to release, exit 127 ✅[^lab] | `dist = true` in `[package.metadata.dist]` overrides `publish = false` ✅[^cargo-dist-config] ✅[^lab] |
| `dist init` without `repository` | Stops: GitHub CI needs the repository URL ✅[^lab] | Most dist features need to know where the project is hosted ✅[^cargo-dist-config] |
| `+crt-static` for `aarch64-unknown-linux-gnu` | Linker warnings for `getaddrinfo` and `getpwuid_r`; the binary still ran ✅[^lab] | Those glibc functions load shared libraries at run time, as the warning says ✅[^lab] |
| sccache with `CARGO_INCREMENTAL=1` | Error unless `SCCACHE_ALLOW_INCREMENTAL` ✅[^sccache-rust]; in the lab `incremental compilation is prohibited`, exit 101 ✅[^lab] | Incremental crates are not cached ✅[^sccache-rust] |
| rust-cache restored, workspace crates still rebuild | Only `deploy-lab` compiled, 1 of 39 crates, 3.0 s against 47.2 s cold ✅[^lab] | Only dependencies are cached ✅[^rust-cache] |
| rust-cache, a job that fails | Post step skipped, nothing saved; the next run found no cache ✅[^lab] | `cache-on-failure` defaults to `false` ✅[^rust-cache] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `lto = "fat"` | 3,016,192 vs 3,217,408 bytes ✅[^lab] | Longer link ✅[^rustc-codegen] |
| `codegen-units = 1` | 2,949,120 bytes ✅[^lab]; may run faster ✅[^rustc-codegen] | Less parallel compilation ✅[^rustc-codegen] |
| `panic = "abort"` | 2,695,680 bytes, the largest single cut ✅[^lab] | No unwinding and no `Drop` on panic (`RB-E8`) |
| `strip = true` | No smaller `.exe` on MSVC (+1,536 bytes) ✅[^lab] | Unreadable backtraces and profiles ✅[^rustc-codegen] |
| `+crt-static` (Windows) | No Visual C++ runtime DLLs imported ✅[^lab] | Larger `.exe` (3,411,456 vs 3,217,408 bytes) ✅[^lab] |
| cargo-chef layer | Dependencies rebuilt only when they change: 3.2 s vs 46.8 s after a source-only change ✅[^cargo-chef] ✅[^lab] | Extra stages; one Rust version everywhere ✅[^cargo-chef] |
| distroless `cc` vs `scratch` | `cc` runs glibc builds and sets a non-root user ✅[^distroless-cc] ✅[^lab] | `scratch` needs a binary with no runtime dependencies ✅[^docker-base]; images of 50,636,773 vs 7,788,689 bytes, and `scratch` has no user set ✅[^lab] |
| musl vs glibc `+crt-static` | Both static; the musl binary was 5,610,824 bytes ✅[^lab] | The static glibc binary was 6,769,848 bytes ✅[^lab] |
| rust-cache vs sccache | rust-cache: one action, no cache server ✅[^rust-cache]; 47.2 s to 3.0 s in the lab ✅[^lab] | sccache: shared across machines, but not for linker-invoking crates ✅[^sccache-rust]; its first, cache-filling build was slower than no wrapper in the lab (118.2 s vs 65.7 s) ✅[^lab] |

## Takeaways
- Measure profiles on your own binary: on this service `panic = "abort"` cut more than `lto` or `codegen-units` alone ✅[^lab]. [rule-candidate]
- On MSVC, keep the `.pdb` out of the shipped package rather than relying on `strip` ✅[^rustc-codegen] ✅[^lab].
- After enabling `+crt-static`, check the imports with `dumpbin /dependents` ✅[^reference-linkage] ✅[^lab].
- In Docker, cook dependencies with cargo-chef in their own layer and run on distroless `cc` (glibc) or `static`/`scratch` (musl) ✅[^cargo-chef] ✅[^distroless-cc] ✅[^lab]. [rule-candidate]
- Pin the cargo-chef image to `<cargo-chef version>-rust-<Rust version>`, so every stage uses one Rust version ✅[^cargo-chef].
- Before shipping on `scratch`, check the binary with `file` or `ldd`: a dynamic glibc binary only fails when it starts ✅[^lab].
- In CI, start with Swatinem/rust-cache; add sccache when several machines or pipelines should share compiled crates ✅[^rust-cache] ✅[^sccache].

## Verification status
- Verified: 165 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-13

## References
- Lab: `deploy-lab/`, the profiles in the workspace `Cargo.toml`, `scripts/deploy.sh`, `scripts/deploy_matrix.sh` and `scripts/strip_flags.sh`, with `out/deploy_profiles.txt`, `out/deploy_crt_static.txt`, `out/deploy_strip_flags.txt`, `out/toolchain.txt` and `out/versions.txt`, run on 2026-12-12 natively on Windows 11 x64 with Rust 1.100.1; `docker/chef.Dockerfile`, `docker/chef-musl.Dockerfile`, `scripts/musl_static.sh`, `scripts/chef.sh`, `scripts/cross_windows.sh` and `scripts/cross_image.sh`, with `out/deploy_musl_static.txt`, `out/deploy_chef_cc.txt`, `out/deploy_chef_musl.txt`, `out/cross_windows.txt`, `out/cross_image.txt`, `out/docker_images_2.txt`, `out/tools_install_2.txt` and `out/versions_2.txt`, run on 2026-12-13 on the same machine with Docker Desktop 4.96.3; `scripts/cross_linux.sh` with `scripts/cross_linux_inner.sh`, `scripts/dist.sh`, `scripts/sccache.sh` and `ci/rust-cache-lab.yml`, with `out/cross_linux.txt`, `out/dist.txt`, `out/sccache.txt`, `out/rust_cache_actions.txt` and `out/tools_install_3.txt`, run later on 2026-12-13 (rust-cache on GitHub-hosted runners). Programs, lock file and outputs: [`research/rust/rust-testing-deploy-tls-2026-12-12/`](../../../research/rust/rust-testing-deploy-tls-2026-12-12/README.md). [^lab]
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
- [cross README at v0.2.5](https://github.com/cross-rs/cross/blob/v0.2.5/README.md) — cross-rs, the README of the 0.2.5 release. Rank 1. Backs: How it works §4, Edge cases ("Docker in Docker", `CROSS_CONTAINER_IN_CONTAINER`, overlay2). [^cross-025]
- [cross `src/docker/shared.rs` at v0.2.5](https://github.com/cross-rs/cross/blob/v0.2.5/src/docker/shared.rs) — cross-rs, 0.2.5 source. Rank 1. Backs: How it works §4, Edge cases (`want driver overlay2`). [^cross-src-docker]
- [cross `src/rustc.rs` at v0.2.5](https://github.com/cross-rs/cross/blob/v0.2.5/src/rustc.rs) — cross-rs, 0.2.5 source. Rank 1. Backs: How it works §4 (the Linux toolchain path on other hosts). [^cross-src]
- [dist](https://axodotdev.github.io/cargo-dist/book/) — axo, the dist (cargo-dist) book, living (0.34.0 on crates.io on 2026-12-12). Rank 1. Backs: How it works §4. [^cargo-dist]
- [Config](https://axodotdev.github.io/cargo-dist/book/reference/config.html) — axo, the dist book's config reference, living. Rank 1. Backs: How it works §4, Edge cases (`dist = true`, `repository`). [^cargo-dist-config]
- [rust-cache](https://github.com/Swatinem/rust-cache) — Arpad Borsos, project README (v2), living. Rank 1. Backs: How it works §5, Edge cases, Trade-offs, Takeaways. [^rust-cache]
- [sccache](https://github.com/mozilla/sccache) — Mozilla, project README, living (0.21.0 on crates.io on 2026-12-12). Rank 1. Backs: How it works §5, Takeaways. [^sccache]
- [sccache: Local](https://github.com/mozilla/sccache/blob/main/docs/Local.md) — Mozilla, living. Rank 1. Backs: How it works §5 (default location, `SCCACHE_DIR`, size). [^sccache-local]
- [sccache: Rust](https://github.com/mozilla/sccache/blob/main/docs/Rust.md) — Mozilla, living. Rank 1. Backs: How it works §5, Edge cases, Trade-offs. [^sccache-rust]

## Related
- [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md) — profile keys, defaults and a nine-profile table measured on Linux.
- [cargo-config-and-cross-compilation.md](cargo-config-and-cross-compilation.md) — `[target.<triple>]`, `rustflags` sources and musl targets.
- [test-tooling-nextest-insta-mockall.md](test-tooling-nextest-insta-mockall.md) — the test runs a pipeline does before the release build.
- `rust/performance/compiler-pipeline-and-compile-times.md` — why builds take the time they do.
- `rust/ecosystem/tls-and-crypto-for-services.md` — the TLS stack inside the lab binary and root certificates in containers.
