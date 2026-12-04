# Lab folder `round-1203\b2-t121`: the files not already in `..` (T-121, T-173)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\b2-t121\`, the Windows lab folder of tracker items T-121 (async HTTP service with tokio, axum and sqlx) and T-173 (its sqlx pool load matrix), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full. The parent folder holds the program, the scripts and the outputs the doc cites.

Backs: `knowledge/rust/async/building-an-async-http-service.md` (T-121; T-173 in Verify 7).

| File | What it is |
|---|---|
| `quiet-wave-correctness.txt` | The one correctness run of `../quiet-wave.ps1` before the quiet wave (2026-12-03 03:22 UTC, while other agents used the machine, so its counts and latencies are not the measurement; the quiet-wave results are in `../out/`) |
| `rust-pull.log` | `docker pull` of the Rust image |
| `sqlx-cli-install.log` | `cargo install sqlx-cli` log |
| `tools/.crates.toml`, `tools/.crates2.json` | Cargo's install records of the tools folder (which `sqlx-cli` version was installed) |

How to re-run: see `../README.md`.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `target-win/` (1,987 files, 931 MB), `tools-target/` (1,614 files, 450 MB) | Build output | `cargo build` in the lab and `cargo install sqlx-cli` with `CARGO_TARGET_DIR=tools-target` |
| `tools/bin/` (2 files, 9.2 MB) | Built tool binaries (`sqlx`, `cargo-sqlx`) | `cargo install sqlx-cli --root tools` |
| `lab/` | Same files as `../` (already in the repository) | — |
