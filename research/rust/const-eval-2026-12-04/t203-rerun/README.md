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
bash run.sh evaluated  # d04, added after the main stage: is an unused static's initializer evaluated?
```

## Files

| Path | What it is |
|---|---|
| `run.sh` | The stages; each build is logged as in `../run.sh`: the command, the compiler output, `[rustc exit code: N]`, then the program's output and exit code when it built |
| `find_table.py` | Computes the CRC-32 table again and counts, in each file given, the whole 1,024-byte table and its entries 1–3 (12 bytes), with offsets |
| `src/d01_static_unused.rs` … `src/d04_unused_static_evaluated.rs` | The four programs (`d04` was added after the main stage, see below) |
| `out/00_smoke.txt`, `out/00_smoke_c06_table_const.release.txt` | Versions; `c06` built with `-O` and the byte search finding its table once. The second file was first written as `out/c06_table_const.release.txt` and renamed before the main stage, which writes a file of that name; the smoke stage now writes the new name |
| `out/{c06_table_const,d01_static_unused,d02_static_unused_used_attr}.{debug,release}.txt` | Build and program output |
| `out/….{debug,release}.s`, `….emit-asm.txt` | The assembly (`--emit=asm`) of the same programs and the exit code of that call |
| `out/d_table_presence.txt` | The byte search of the six linked `.exe` files (the `.exe` files are in `build/`, not committed), and every line of the six `.s` files that names `TABLE` |
| `out/{d01,d02}_….{debug,release}.link-args.txt` | `rustc --print link-args`: the compiler's warnings, then the full `link.exe` command line |
| `out/d03_static_address.{debug,release}.txt` | Addresses printed by `d03` |
| `out/d04_unused_static_evaluated.{debug,release}.txt` | `d04`: an unused static whose initializer panics |

## Results (2026-12-04)

### Claim 5: is an unused static table in the binary?

| Program | Build | `TABLE` in the `.s` file (`out/d_table_presence.txt`) | Table bytes in the linked `.exe` (`out/d_table_presence.txt:3–8`) |
|---|---|---|---|
| `c06`, table read by `crc32()` (control) | debug | yes: symbol and data section (`:17–18`) | 1 copy (offset 0x16e18) |
| `c06` | `-O` | yes (`:25–26`) | 1 copy (offset 0x16818) |
| `d01`, unused `static TABLE` | debug | yes: its own `.rdata` section with the 1,024 bytes (`:29–30`; data at `out/d01_static_unused.debug.s:221–222`) | **0** |
| `d01` | `-O` | **no**: the only `TABLE` line is the program's message (`:31–32`) | **0** |
| `d02`, unused `#[used] static TABLE` | debug | yes (`:35–36`) | **0** |
| `d02` | `-O` | yes (`:39–40`; data at `out/d02_static_unused_used_attr.release.s:150–151`) | **0** |

`d01` warned "static `TABLE` is never used" and "function `make_table` is never used" in both modes (`out/d01_static_unused.release.txt:2–16`); `d02` gave no warning. The link commands (`out/d01_static_unused.debug.link-args.txt:15`, `….release.link-args.txt:15`, and the `d02` files' line 1) pass `/OPT:REF,NOICF` in debug and `/OPT:REF,ICF` in `-O`.

So on this target the unused table did **not** reach the `.exe` in any of the four builds, `#[used]` included; the claim "the table is in the binary even if unused" is contradicted. In the debug and `#[used]` builds rustc emitted the table into its output, and the linked file did not hold it. Not checked: why the linker dropped it. Our reading, not verified against the linker's documentation: each static is its own COMDAT section (`one_only` in the `.s` files) and `/OPT:REF` removes unreferenced COMDATs. Other targets and linkers (for example ELF with `ld` or `lld`, or a library crate whose static is `pub`) were not run.

**Is the unused table computed at all? (`d04`, added after the main stage).** An unused `static TABLE: [u32; 256] = make_table_or_panic(true);` whose `const fn` panics failed both builds with E0080 "evaluation panicked: the initializer of the unused static TABLE was evaluated" (`out/d04_unused_static_evaluated.debug.txt:2–6, 17`, `out/d04_unused_static_evaluated.release.txt:2–6, 17 (corrected on 2026-12-04, T-207: this read `release.txt:19–23, 34`; the file has 17 lines)`). So rustc 1.100.1 evaluated the unused static's initializer in debug and `-O`, even where (in `-O`) it then wrote nothing for it.

### Claim 5b: "heavy tables lengthen builds"

Not run: build time can only be measured, and timing is not allowed while other labs run on this machine. What the runs show without timing: the table's initializer is evaluated by the compiler in every build, used or not (`d04`).

### Claim 6: a static has one address (`d03`)

| Build | `&TABLE` from `static_addr_a` / `static_addr_b` | `&CTABLE` from `const_addr_a` / `const_addr_b` | Static equals a const address |
|---|---|---|---|
| debug (`out/d03_static_address.debug.txt:4–10`) | `0x7ff725d38934` / `0x7ff725d38934`, equal | `0x7ff725d383c0` / `0x7ff725d383c0`, equal | false |
| `-O` (`out/d03_static_address.release.txt:4–10`) | `0x7ff62a1d83c0` / `0x7ff62a1d83c0`, equal | `0x7ff62a1d83c0` / `0x7ff62a1d83c0`, equal | **true** |

The two `&TABLE` addresses were equal in both builds, as the Reference requires for a static. The `&CTABLE` addresses were also equal in both builds, and in the `-O` build they equal the static's address. The Reference promises neither for a constant (two uses of a constant need not share an address), so the run shows that the static's single address held, not that a constant's addresses differ. Not checked: which step merged them in `-O` (the `-O` link command has `/OPT:REF,ICF`).

## What this does not show

- No timing (claim 5b).
- One target, `x86_64-pc-windows-msvc` with MSVC `link.exe` 14.52.37025; plain `rustc`, not Cargo (Cargo's default profiles were not used).
- Addresses are from one run each; they change from run to run (ASLR), only their equality is the finding.
