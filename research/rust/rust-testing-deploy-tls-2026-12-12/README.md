# Rust testing, deployment and TLS lab (2026-12-12, follow-ups 2026-12-13)

Experiments behind three knowledge docs added on 2026-12-12, and two follow-ups on 2026-12-13 that ran what the earlier rounds only read about (coverage, testcontainers, Linux builds in Docker, cargo-chef images, cross; then cross on Linux, doctest coverage on nightly, dist, sccache and rust-cache):

| Package / script | Doc | What it measures |
|---|---|---|
| `testing-lab/`, `scripts/testing.sh` | `knowledge/rust/project-structure/test-tooling-nextest-insta-mockall.md` | `cargo test` vs `cargo nextest run` (process IDs, timing, global state, retries, fail-fast, partitions, doctests); the insta snapshot cycle; mockall failure messages |
| `deploy-lab/`, `scripts/deploy.sh` (runs `deploy_matrix.sh` twice, then `crt_static.sh`) | `knowledge/rust/project-structure/release-builds-and-deployment.md` | Clean-build time, `.exe` and `.pdb` size for six release profiles, two rounds; `+crt-static` on `x86_64-pc-windows-msvc` and the DLLs each binary imports (`dumpbin /dependents`); `scripts/strip_flags.sh`: the `-C strip` flag Cargo passes |
| `scripts/coverage.sh` (2026-12-13) | test tooling | cargo-llvm-cov on `testing-lab`: the missing-component prompt, summary table, lcov, HTML, `cargo llvm-cov nextest`, doctests |
| `containers-lab/`, `scripts/containers.sh` (2026-12-13) | test tooling | testcontainers with the Redis module: cold and warm start, removal on drop, `TESTCONTAINERS_COMMAND=keep`, unreachable `DOCKER_HOST` |
| `scripts/musl_static.sh` (2026-12-13) | release builds | `deploy-lab` for `x86_64-unknown-linux-musl` (Alpine image), `x86_64-unknown-linux-gnu` (Debian image) and gnu with `+crt-static`: `file`, `ldd`, size, runs on `FROM scratch` |
| `docker/chef.Dockerfile`, `docker/chef-musl.Dockerfile`, `scripts/chef.sh` (2026-12-13) | release builds | cargo-chef multi-stage builds to distroless `cc` and to `scratch`: cold build, source-only change, dependency change, image size and user |
| `scripts/cross_windows.sh`, `scripts/cross_image.sh` (2026-12-13) | release builds | cross 0.2.5 on the Windows host, then its aarch64 image used by hand: build, `file`, QEMU run, arm64 `scratch` image |
| `scripts/cross_linux.sh` with `scripts/cross_linux_inner.sh` (2026-12-13, second follow-up) | release builds | cross 0.2.5 on Linux, run inside a `rust:1.100.1` container with the host Docker socket: `CROSS_CONTAINER_IN_CONTAINER=true`, then same-path mounts; `cross build`, `file`, `cross run`, `cross test` |
| `scripts/dist.sh` (second follow-up) | release builds | dist 0.34.0 on a scratch copy of the workspace: `dist init --yes` errors and output files, `release.yml` key lines, `dist plan`, `dist build` archives and checksums |
| `scripts/sccache.sh` (second follow-up) | release builds | sccache 0.21.0 as `RUSTC_WRAPPER` with a local cache in `cache/sccache`: baseline, cold and warm release builds, a dev build, `CARGO_INCREMENTAL=1` |
| `ci/rust-cache-lab.yml`, `out/rust_cache_actions.txt` (second follow-up) | release builds | Swatinem/rust-cache v2 on GitHub-hosted `ubuntu-latest`: a failed run, a cold run, a warm run |
| `scripts/coverage_nightly.sh` (second follow-up) | test tooling | cargo-llvm-cov `--doctests` on the `nightly-2026-12-02` toolchain |
| `tls-lab/` (`tls_handshake`, `jwt_demo`, `crypto_demo`) | `knowledge/rust/ecosystem/tls-and-crypto-for-services.md` | rustls providers, handshakes and failures; jsonwebtoken validation failures; argon2 timings, subtle, getrandom/rand, secrecy, zeroize |

## Machine and toolchain

- Windows 11 x64 native, `x86_64-pc-windows-msvc`, Intel Core i7-10750H (6 cores, 12 threads), 32 GiB RAM; a laptop with no load control, so timings are magnitudes, not benchmarks.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, `cargo 1.100.1 (3acc79c0c 2026-11-05)`, used as `+stable`. On 2026-12-12 no extra components or targets: no `llvm-tools`, no musl target (`out/toolchain.txt`).
- MSVC Build Tools 18 (MSVC 14.52.37025) for linking and `dumpbin`.
- Second follow-up of 2026-12-13: the existing `nightly-2026-12-02` toolchain (`rustc 1.102.0-nightly (852931e6d 2026-12-01)`) for doctest coverage only; GitHub-hosted `ubuntu-latest` (image `ubuntu-26.04`, Rust 1.100.1) for the rust-cache runs.
- Follow-up of 2026-12-13: Docker Desktop 4.96.3 (engine 29.9.2, Linux containers on the WSL 2 backend). Rust 1.100.1 inside the images too.
- Crate versions are pinned by `Cargo.lock` (committed); each output file lists the ones it used. `out/versions.txt` has the latest release of every crate and tool named in the docs, from `cargo info` on 2026-12-12.

## What was downloaded or installed

- Crates from crates.io into the user's Cargo registry cache, by `cargo fetch` / `cargo build`.
- `cargo install --locked --root .tools cargo-nextest` (0.9.152) and `cargo-insta` (1.49.0), into `.tools/` (gitignored); log in `out/tools_install.txt`.
- Nothing else on 2026-12-12: no rustup components or targets, no Docker images, no prebuilt binaries.

Follow-up of 2026-12-13 (approved by V the same day):

- `cargo install --locked --root .tools` of cargo-llvm-cov 0.9.4, cargo-nextest 0.9.152 (reinstalled in the fresh worktree) and cross 0.2.5, all from crates.io (`out/tools_install_2.txt`).
- rustup component `llvm-tools` on the `stable` (1.100.1) toolchain, installed by cargo-llvm-cov's own prompt (`out/coverage_0_setup_prompt.txt`).
- Crates for `containers-lab` (testcontainers-modules 0.15.0, testcontainers 0.27.3 and their dependencies; `Cargo.lock` updated).
- Docker images, pulled once and kept (size as `docker image inspect` reports it, linux/amd64):

| Image | Digest | Size |
|---|---|---|
| `rust:1.100.1` (Debian 13) | `sha256:df62ac7989cb1de3fe91497ed50fdb5148534baafcb75bdabef0a5f7b965f7a2` | 2,370,301,633 bytes |
| `rust:1.100.1-alpine` | `sha256:5c7584b1eeb97b488e5124358520a0d1b00925a0a54c53b00d1175b1947430ef` | 1,401,058,469 bytes |
| `lukemathwalker/cargo-chef:0.1.78-rust-1.100.1` (Debian 13) | `sha256:1bebc79cf26788bd85a5c38e202cd116427ef486257a2d1000c910bec777bcdd` | 2,378,441,766 bytes |
| `gcr.io/distroless/cc-debian13:nonroot` | `sha256:147226966a55b5d45e282d5c504872f2b0abcc2ef2a3a7eba44f8e175f872bdd` | 42,968,376 bytes |
| `gcr.io/distroless/static-debian13:nonroot` (pulled, not used in the end) | `sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5` | 6,653,928 bytes |
| `redis:5.0` (the testcontainers-modules default) | `sha256:fc5ecd863862f89f04334b7cbb57e93c9790478ea8188a49f6e57b0967d38c75` | 161,792,472 bytes |
| `ghcr.io/cross-rs/aarch64-unknown-linux-gnu:0.2.5` (the image cross 0.2.5 uses; pulled by `scripts/cross_image.sh`, as cross itself never got that far) | `sha256:7f8308a8734d9fcd2ebbe9a3e4bdea74af293f0799d80c3cc341e340cda49a4c` | 1,738,991,446 bytes |

  The same list, from the engine: `out/docker_images_2.txt` (`scripts/docker_images_2.sh`). `scripts/musl_static.sh` and `scripts/cross_image.sh` also run `alpine:3` (`sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc`, already on the machine) only to copy binaries out of the Docker volumes.
- Inside the containers: crates from crates.io into the Docker volume `rlab-registry`, and `rustup target add aarch64-unknown-linux-gnu` on the image's 1.100.1 toolchain, copied into the volume `rlab-rustup` (`scripts/cross_image.sh`).
- Not installed: the Linux toolchain `stable-x86_64-unknown-linux-gnu` that cross wants on a Windows host (`out/cross_windows.txt`).
- Built images (`rlab-*`), Docker volumes (`rlab-*`) and test containers were removed after the runs (`scripts/docker_cleanup.sh`).

Second follow-up of 2026-12-13 (approved by V the same day):

- `cargo install --locked --root .tools` of cargo-llvm-cov 0.9.4 (again, in a fresh worktree), cargo-dist 0.34.0 (binary `dist`) and sccache 0.21.0, from crates.io (`out/tools_install_3.txt`).
- rustup component `llvm-tools` on the existing `nightly-2026-12-02` toolchain only (`out/coverage_5_nightly_doctests.txt`).
- Inside a throwaway `rust:1.100.1` container (removed with `--rm`): Debian's `docker-cli` 26.1.5 package by `apt-get`, cross 0.2.5 by `cargo install --locked cross`, and, by cross itself, the aarch64 `rust-std` and `rust-src` for that container's toolchain, plus crates from crates.io (`out/cross_linux.txt`). No new image was pulled: `ghcr.io/cross-rs/aarch64-unknown-linux-gnu:0.2.5` was already local (digest above). The folder `/var/lib/rlab-cross` in the Docker VM was emptied and removed at the end.
- GitHub Actions: the workflow `ci/rust-cache-lab.yml` ran on a temporary branch `lab/rust-cache-2026-12-13` of this repository (three runs, `out/rust_cache_actions.txt`); the branch, its local worktree and its Actions cache entry were deleted afterwards. The runner downloaded `dtolnay/rust-toolchain@stable` and `Swatinem/rust-cache@v2`.
- dist, sccache and the dist scratch copy wrote only outside the repository or into gitignored folders (`target/`, `cache/sccache/`).

## Reproduce

From this folder, in Git Bash:

```sh
cargo +stable install --locked --root .tools cargo-nextest
cargo +stable install --locked --root .tools cargo-insta
scripts/toolchain.sh                      # out/toolchain.txt
scripts/testing.sh                        # out/test_*.txt, out/insta_*.txt (deletes and rebuilds testing-lab/tests/snapshots)
scripts/deploy.sh                         # out/deploy_profiles.txt, out/deploy_crt_static.txt (about 20 minutes of clean builds; run nothing else meanwhile)
scripts/strip_flags.sh                    # out/deploy_strip_flags.txt: the -C strip flag Cargo passes for release and rel-strip (about 3 minutes)
export CRATES="rustls tokio-rustls rcgen webpki-roots rustls-native-certs aws-lc-rs ring tokio"
scripts/capture.sh tls_handshake.txt cargo +stable run -p tls-lab --bin tls_handshake
CRATES="jsonwebtoken aws-lc-rs rcgen getrandom base64 serde_json" scripts/capture.sh jwt_demo.txt cargo +stable run -p tls-lab --bin jwt_demo
export CRATES="argon2 password-hash subtle getrandom rand rand_core secrecy zeroize"
scripts/capture.sh crypto_demo_release.txt cargo +stable run --release -p tls-lab --bin crypto_demo
scripts/capture.sh crypto_demo_dev_argon2_opt3.txt cargo +stable run -p tls-lab --bin crypto_demo --config 'profile.dev.package.argon2.opt-level=3'
scripts/capture.sh crypto_demo_dev.txt cargo +stable run -p tls-lab --bin crypto_demo
```

Follow-up of 2026-12-13, in Git Bash with Docker Desktop running (`CTX` is an empty folder outside the repository, used as Docker build context so that the edits of `chef.sh` never touch the lab):

```sh
scripts/tools_install_2.sh                # out/tools_install_2.txt
scripts/versions_2.sh                     # out/versions_2.txt: latest crates.io release of each crate or tool used
scripts/coverage.sh                       # out/coverage_1..4_*.txt (out/coverage_0*.txt: see below)
scripts/containers.sh                     # out/containers_testcontainers.txt (pulls redis:5.0 on first use)
CTX=/path/outside/repo/scratch scripts/musl_static.sh   # out/deploy_musl_static.txt
CTX=/path/outside/repo/chef scripts/chef.sh             # out/deploy_chef_cc.txt, out/deploy_chef_musl.txt
scripts/cross_windows.sh                  # out/cross_windows.txt (rustup downloads blocked on purpose)
CTX=/path/outside/repo/arm64 scripts/cross_image.sh     # out/cross_image.txt
scripts/docker_images_2.sh                # out/docker_images_2.txt: digests and sizes of the pulled images
scripts/docker_cleanup.sh                 # removes the rlab-* images and volumes
```

Second follow-up of 2026-12-13, in Git Bash (Docker Desktop running for `cross_linux.sh`; `gh` signed in for the Actions runs):

```sh
scripts/tools_install_3.sh                # out/tools_install_3.txt: cargo-llvm-cov, cargo-dist, sccache into .tools/
scripts/coverage_nightly.sh               # out/coverage_5_nightly_doctests.txt (adds llvm-tools to nightly-2026-12-02)
scripts/cross_linux.sh                    # out/cross_linux.txt (about 4 minutes; installs docker-cli and cross in a throwaway container)
CTX=/path/outside/repo/dist scripts/dist.sh   # out/dist.txt (the generated release.yml stays in $CTX)
scripts/sccache.sh                        # out/sccache.txt (about 6 minutes of clean builds; run nothing else meanwhile)
```

The rust-cache runs need a branch on GitHub: copy `ci/rust-cache-lab.yml` to `.github/workflows/` on a temporary branch named in its `on.push.branches`, push, push an empty commit for the warm run, then `gh run view <id> --log` for each run. `out/rust_cache_actions.txt` keeps the step list and the cache, build and version lines of each run (filtered by hand-written Python, ANSI colour codes removed; the repository owner replaced by `<OWNER>` where it appeared).

`out/coverage_0_setup_prompt.txt` and `out/coverage_0b_setup_refused.txt` come from no script; each file's header holds the command that wrote it (through `scripts/capture.sh`). `out/coverage_0_setup_prompt.txt` is the first `cargo llvm-cov` run, with stdin at end of file, before `llvm-tools` was installed: the empty answer to its `[Y/n]` prompt installed the component. `out/coverage_0b_setup_refused.txt` repeats the missing-component case on the installed `1.100.0` toolchain (no `llvm-tools`) with `CARGO_LLVM_COV_SETUP=no` and with the answer `n`; neither installs anything. The headers of the Docker outputs name the Windows host; the builds themselves ran in the Linux containers named in each file. `out/cross_windows.txt` was captured after `scripts/cross_image.sh` had run, so its last line lists the image that script pulled; cross itself stops before any Docker call.

Always build one package at a time (`-p`): `tls-lab` enables both rustls providers on purpose, and Cargo unifies features across the packages of one build.

`scripts/capture.sh` writes every output as UTF-8 with LF line ends, with a header (command, date, toolchain, crate versions) and with the home folder, the repository folder and the user name replaced by `<HOME>`, `<REPO>` and `<USER>`, and the Docker build-context folder `$CTX` of the 2026-12-13 scripts by `<CTX>`.

## Notes on the code

- `testing-lab/tests/runner.rs`: the tests read `LAB_PID_LOG`, `LAB_FLAKY_FILE` and `LAB_GLOBAL`; without them every test passes. `planted_failure` and the three `fail_*` mock tests are `#[ignore]`d and fail on purpose.
- `testing-lab/src/lib.rs`: `LAB_RECEIPT_V2=1` changes `render_receipt` to stand in for a code change.
- `scripts/crt_static.sh` calls `dumpbin -nologo -dependents`: with `/nologo`, Git Bash rewrites the option into a path and dumpbin fails.
- `deploy-lab` uses `builder_with_provider`, so it builds without warnings; `tls-lab/src/bin/tls_handshake.rs` calls the deprecated `ClientConfig::builder()` once, to show the provider panic, and `ring::default_provider()`; the compiler warnings for both appear in `out/tls_handshake.txt`.
- `containers-lab/tests/redis.rs` (2026-12-13) speaks RESP over a plain `TcpStream`, so the only extra dependency is testcontainers-modules (features `redis` and `blocking`); it imports the core crate through `testcontainers_modules::testcontainers`, because testcontainers-modules 0.15.0 depends on testcontainers 0.27.3.
- `scripts/chef.sh` copies the workspace into `$CTX` and appends a `[package.metadata.lab] run = "<unix time>"` table to the copy's `deploy-lab/Cargo.toml`. Without it, a second run of the script found steps 2 and 3 in BuildKit's cache from the first run and reported about 1 s for each (`--no-cache` applies to step 1 only). The output shows the value in `recipe.json`.
- `scripts/musl_static.sh` and `scripts/cross_image.sh` mount the lab read-only and build into Docker volumes, with `--locked`, so they never touch `target/` or `Cargo.lock`.
- `scripts/cross_linux_inner.sh` copies the lab into the container instead of building in the read-only mount. cross starts its build container on the host daemon with `-v <path>:/project` and similar, using the paths it sees inside the outer container; the daemon resolves them in the Docker VM, so they must exist at the same path there. The script keeps project, `CARGO_HOME` and `RUSTUP_HOME` under `/var/lib/rlab-cross`, a folder of the Docker VM mounted at that same path; a first attempt under `/tmp` of the VM (output not kept) failed with `'rustc': Permission denied (os error 13)`, as that folder is a `noexec` tmpfs there.
- `scripts/dist.sh` needs a `repository` URL for `dist init`; it adds the placeholder `https://github.com/example/deploy-lab` to the scratch copy only. dist exits with code 127 on its configuration errors.
- `scripts/sccache.sh` uses `.tools/bin/sccache.exe` by absolute path in `RUSTC_WRAPPER`, `SCCACHE_DIR` under `cache/` (ignored by the repository's `/research/**/cache/` rule) and its own `target/sccache-*` folders, and stops the sccache server at the end.
- The Docker scripts set `MSYS_NO_PATHCONV=1`: otherwise Git Bash rewrites container paths such as `/src` or `/etc/os-release` into Windows paths.
