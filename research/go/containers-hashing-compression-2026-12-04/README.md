# Go standard library lab: containers, non-cryptographic hashes, math/big, math/bits, gzip and archive paths

Correctness checks for tracker item T-81 (`knowledge/go/standard-library/containers-hashing-and-compression.md` and
`knowledge/go/standard-library/containers-hashing-and-compression-deep-dive.md`). One program, `stdlab`, prints one
line per case. No case is timed.

## Versions and machine

| Item | Value |
|---|---|
| Go | 1.27.4, official image `golang:1.27.4`, index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (`go version go1.27.4 linux/amd64`) |
| Module | `stdlab`, `go 1.27.4`, standard library only: no module downloads, so no `go.sum` is created |
| Machine | Windows 11 Pro 10.0.26300 x64, Docker 29.9.2 (linux/amd64 engine) |
| Run | 2026-12-04, `--network none` |

## Downloads

| Name | Version | Size |
|---|---|---|
| `golang` image (Docker Hub, official) | `1.27.4`, digest above | already pulled for the T-145 lab on 2026-12-04 (1,301,271,807 bytes unpacked); nothing new |

Module cache volume: `c2-gomodcache` (this lab needs no modules).

## How to run

From this folder, in Git Bash on Windows (PowerShell: drop `MSYS_NO_PATHCONV=1`):

```sh
MSYS_NO_PATHCONV=1 docker run --rm --name c2-stdlab --network none -v "$PWD:/lab:ro" golang:1.27.4 sh /lab/run.sh > out/run.txt 2>&1
```

`godoc/packages.txt` came from a second run (`c2-stdlab-doc`, `--network none`): `go doc` of `container/heap`,
`list`, `ring`, `hash/maphash`, `compress/gzip` and selected symbols, the footer lines of
`compress/gzip/gunzip.go`, and the `insecurepath` entries of `internal/godebugs/table.go`, all from go1.27.4.

## Layout

| Path | What it holds |
|---|---|
| `main.go` | Sections `container/heap`, `container/list`, `container/ring`, `hash/maphash`, `hash/fnv, hash/crc32, hash/crc64`, `math/big`, `math/bits`, `compress/gzip`, `archive/zip and archive/tar` |
| `run.sh` | `go vet`, build, run 1 with `GODEBUG` unset, run 2 (archive section) with `zipinsecurepath=0,tarinsecurepath=0`, run 3 for a second per-process `maphash` value, full `go env` |
| `out/run.txt` | Raw output |
| `godoc/packages.txt` | Doc and source excerpts listed above |

## Results in short

| Check | Result |
|---|---|
| `heap.Pop` order after Init, Push, Fix, Remove | `[2 3 8]`; the method `h.Pop()` on `{5,2,8}` returns 8 |
| `list.Remove` with a foreign element | returns the value, lengths unchanged |
| two zero `maphash.Hash` values on `"go"` | differ; `String(s1,"go")` differs between processes |
| CRC-32 IEEE of `hello` | `0x3610a686` |
| gzip `Flush` without `Close` | reader: `unexpected EOF`; footer CRC matches `crc32.ChecksumIEEE(data)`, size 1100 |
| two gzip members | `first|second`; `Multistream(false)`: `first|` |
| `../evil.txt` in zip and tar | accepted by default; `ErrInsecurePath` with the two GODEBUG settings |
