# Lab folder `round-1203\r1-t143`: the first runs, before `../out/` (T-143)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\r1-t143\`, the lab folder of tracker item T-143 (Go cryptography and TLS), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `knowledge/go/standard-library/cryptography-and-tls.md`, as history only: the doc quotes `../out/`, the runs of 01:42 to 01:44 UTC.

| Path in `out.tar.gz` (2 files, 44 KB unpacked) | What it is |
|---|---|
| `cryptolab/out/run-windows-native.txt` | The first native run, 2026-12-03 01:31 UTC, Go 1.27.4 windows/amd64 |
| `cryptolab/out/run-linux-amd64.txt` | The first container run in `golang:1.27.4`, 01:32 UTC |

The program changed between these runs and the ones in `../out/`: the later runs print one more ML-KEM line (`mlkem after the flipped bit, receiver Opens the sender's AEAD message`); the other differences are random values and addresses.

Already in the repository, byte for byte: the program (`cryptolab/*.go`, `go.mod`, `run.sh`, `run-native.ps1`) in `..`, and `docs/` (54 `go doc` outputs) as `../godoc/`.

How to re-run: `../README.md`.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `cryptolab.exe` (8.1 MB) | Build output | `go build` in `..` with Go 1.27.4 |
