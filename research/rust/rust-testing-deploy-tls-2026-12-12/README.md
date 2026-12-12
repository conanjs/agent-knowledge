# Rust testing, deployment and TLS lab (2026-12-12)

Experiments behind three knowledge docs added on 2026-12-12:

| Package / script | Doc | What it measures |
|---|---|---|
| `testing-lab/`, `scripts/testing.sh` | `knowledge/rust/project-structure/test-tooling-nextest-insta-mockall.md` | `cargo test` vs `cargo nextest run` (process IDs, timing, global state, retries, fail-fast, partitions, doctests); the insta snapshot cycle; mockall failure messages |
| `deploy-lab/`, `scripts/deploy.sh` (runs `deploy_matrix.sh` twice, then `crt_static.sh`) | `knowledge/rust/project-structure/release-builds-and-deployment.md` | Clean-build time, `.exe` and `.pdb` size for six release profiles, two rounds; `+crt-static` on `x86_64-pc-windows-msvc` and the DLLs each binary imports (`dumpbin /dependents`); `scripts/strip_flags.sh`: the `-C strip` flag Cargo passes |
| `tls-lab/` (`tls_handshake`, `jwt_demo`, `crypto_demo`) | `knowledge/rust/ecosystem/tls-and-crypto-for-services.md` | rustls providers, handshakes and failures; jsonwebtoken validation failures; argon2 timings, subtle, getrandom/rand, secrecy, zeroize |

## Machine and toolchain

- Windows 11 x64 native, `x86_64-pc-windows-msvc`, Intel Core i7-10750H (6 cores, 12 threads), 32 GiB RAM; a laptop with no load control, so timings are magnitudes, not benchmarks.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, `cargo 1.100.1 (3acc79c0c 2026-11-05)`, used as `+stable`. No extra components or targets: no `llvm-tools`, no musl target (`out/toolchain.txt`).
- MSVC Build Tools 18 (MSVC 14.52.37025) for linking and `dumpbin`.
- Crate versions are pinned by `Cargo.lock` (committed); each output file lists the ones it used. `out/versions.txt` has the latest release of every crate and tool named in the docs, from `cargo info` on 2026-12-12.

## What was downloaded or installed

- Crates from crates.io into the user's Cargo registry cache, by `cargo fetch` / `cargo build`.
- `cargo install --locked --root .tools cargo-nextest` (0.9.152) and `cargo-insta` (1.49.0), into `.tools/` (gitignored); log in `out/tools_install.txt`.
- Nothing else: no rustup components or targets, no Docker images, no prebuilt binaries.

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

Always build one package at a time (`-p`): `tls-lab` enables both rustls providers on purpose, and Cargo unifies features across the packages of one build.

`scripts/capture.sh` writes every output as UTF-8 with LF line ends, with a header (command, date, toolchain, crate versions) and with the home folder, the repository folder and the user name replaced by `<HOME>`, `<REPO>` and `<USER>`.

## Notes on the code

- `testing-lab/tests/runner.rs`: the tests read `LAB_PID_LOG`, `LAB_FLAKY_FILE` and `LAB_GLOBAL`; without them every test passes. `planted_failure` and the three `fail_*` mock tests are `#[ignore]`d and fail on purpose.
- `testing-lab/src/lib.rs`: `LAB_RECEIPT_V2=1` changes `render_receipt` to stand in for a code change.
- `scripts/crt_static.sh` calls `dumpbin -nologo -dependents`: with `/nologo`, Git Bash rewrites the option into a path and dumpbin fails.
- `deploy-lab` uses `builder_with_provider`, so it builds without warnings; `tls-lab/src/bin/tls_handshake.rs` calls the deprecated `ClientConfig::builder()` once, to show the provider panic, and `ring::default_provider()`; the compiler warnings for both appear in `out/tls_handshake.txt`.
