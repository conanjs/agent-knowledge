# `go fix` analyzers and linker `-s`/`-w`, native Windows (tracker item T-166)

Behind two corrections in `knowledge/go/tooling/go-command-and-build-reference.md` (footnote [^12]): how many analyzers `go fix` runs and how many of them are modernizers, and whether the linker's `-s` flag also drops DWARF (debugging-information format) data.

## Versions

| Item | Value |
|---|---|
| Go | 1.27.4, official `go1.27.4.windows-amd64` build (`go version go1.27.4 windows/amd64`), `GOTOOLCHAIN=local` |
| Machine | Windows 11 Pro 10.0.26300 x64 native, Smart App Control off |
| Run | 2026-12-03 (local time), one run for correctness; nothing here is a timing |

## What `run.sh` does

1. `go help fix`, `go tool fix help` and `go tool vet help`, saved as they print; the names under "Registered analyzers:" go to `out/fix-analyzers.txt` and `out/vet-analyzers.txt`, and their counts to `out/analyzer-counts.txt`.
2. Builds `ldflags/` (a hello-world `main` package) five times, with `-ldflags` set to nothing, `-s`, `-w`, `-s -w` and `-s -w=0`, each plus `-v` so that the linker prints whether the symbol table and DWARF are on (`out/ldflags-v.txt`).
3. Builds `pesections/`, which opens each executable with `debug/pe` and prints its number of COFF symbols and its DWARF sections (names starting `.debug_` or `.zdebug_`), into `out/ldflags-sections.txt`. The executables are deleted afterwards.

```bash
bash research/go/fix-and-ldflags-windows/run.sh "$LOCALAPPDATA/Programs/go-lab/1.27.4/go/bin/go.exe"
```

## Results (2026-12-03)

| Check | Output |
|---|---|
| Analyzer counts | `fix: 26 registered analyzers`, `vet: 35 registered analyzers` |
| Default link | `symbol table: on, DWARF: on`; 2,646 COFF symbols, 8 DWARF sections |
| `-s` | `symbol table: off, DWARF: off`; 0 symbols, 0 DWARF sections |
| `-w` | `symbol table: on, DWARF: off`; 2,646 symbols, 0 DWARF sections |
| `-s -w` | `symbol table: off, DWARF: off`; 0 symbols, 0 DWARF sections |
| `-s -w=0` | `symbol table: off, DWARF: on`; 0 symbols, 8 DWARF sections |

The 26 `go fix` analyzers are the same names as the table in the knowledge doc; which 23 of them are modernizers comes from the Go source at tag `go1.27.4` (`src/cmd/vendor/golang.org/x/tools/go/analysis/suite/fix/fix.go` and `.../passes/modernize/modernize.go`), whose copies in the local distribution matched GitHub byte for byte apart from line endings.
