# T-203 re-run: an unused `static` table and the address of a `static` (2026-12-04)

**What.** Three small programs built with `rustc --edition 2024` in debug and with `-O`, like `../run.sh` does, plus `../src/c06_table_const.rs` unchanged as the control:

- `d01`: `c06`'s CRC-32 (cyclic redundancy check) table in `static TABLE: [u32; 256] = make_table();`, never read;
- `d02`: the same with `#[used]` on the static (counter-case: the attribute that asks the compiler to keep it);
- `c06` (control): the table is read by `crc32()`;
- `d03`: the address of `static TABLE` taken in two functions, and of `&CTABLE` for a `const CTABLE` with the same value, in two functions.

For `c06`, `d01` and `d02`: `find_table.py` searches each linked `.exe` for the 1,024 table bytes (the table computed again in Python), every `.s` file (`--emit=asm`) is searched for the `TABLE` symbol, and `rustc --print link-args` records the linker command for `d01` and `d02`.

**Why.** Tracker item T-203: the R rows of `research/_audit/t202-markers-2026-12-04/README.md` for `knowledge/rust/traits-and-generics/`. Claims (line numbers at agent-knowledge `main` 7d42aa0):

| # | Doc:line | Claim | Programs |
|---|---|---|---|
| 5 | `const-evaluation-and-const-generics.md:81` | "The table is in the binary even if unused" (⚠️ unverified) | `c06`, `d01`, `d02` |
| 5b | same line, and `const-evaluation-deep-dive.md:243` | "heavy tables lengthen builds" | Not run: it needs build timing, which is not allowed while other labs run on this machine |
| 6 | `const-evaluation-deep-dive.md:130` | A `static` has one address (already ✅ from the Rust Reference; this run is a second source) | `d03` |

## Machine and toolchain

- Windows 11 Pro 10.0.26300, x64, native (no container), Git Bash; the same machine as the original lab.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc`, LLVM 23.1.5; `cargo 1.100.1 (3acc79c0c 2026-11-05)`: the versions of `../out/versions.txt` (the default `stable` toolchain; full output in `out/00_smoke.txt`). The linker is the MSVC `link.exe` that rustc finds (its path is in the `link-args` files).
- Python 3.13.0 (pyenv-win) for `find_table.py`, run with `-I`.
- Private `CARGO_HOME` (`build/cargo-home`, empty) and `CARGO_NET_OFFLINE=true`, as in `../t200-rerun/run.sh`; `rustc` alone does not read them. Nothing was downloaded.

## Estimate (written before the main run)

Smoke step under 5 seconds (versions; `c06` built with `-O` and the byte search must find its table once). Main stage about 30 seconds: 18 `rustc` calls on small programs (the original lab's 34 builds took about 10 seconds). Durations are not findings here.

## How to re-run

```bash
bash run.sh smoke    # versions; fails fast unless rustc is 1.100.1 and find_table.py finds c06's table
bash run.sh main     # c06, d01, d02 (builds, .s files, byte search, link args) and d03
```
