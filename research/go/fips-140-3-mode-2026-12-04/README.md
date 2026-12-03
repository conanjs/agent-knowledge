# Go FIPS 140-3 mode lab: GOFIPS140 and GODEBUG fips140

Correctness checks for tracker item T-144 (`knowledge/go/standard-library/fips-140-3-mode.md` and
`knowledge/go/standard-library/fips-140-3-mode-deep-dive.md`). One program, `fipslab`, prints the FIPS state of the
binary and tries 21 crypto calls and 6 TLS handshakes, printing `ok`, `ERROR` or `PANIC` for each. No check measures
time: the "up to 2x slower key generation" of the Go docs was not measured.

## Versions and machine

| Item | Value |
|---|---|
| Go | 1.27.4, official image `golang:1.27.4`, index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (`go version go1.27.4 linux/amd64`) |
| Go Cryptographic Module snapshots in the image | `GOROOT/lib/fips140/v1.0.0-c2097c7c.zip` (658,130 bytes) and `v1.26.0.zip` (676,132 bytes); `certified.txt` = `v1.0.0-c2097c7c`, `inprocess.txt` = `v1.26.0` |
| Module | `fipslab`, `go 1.27.4`, standard library only: no module downloads, so no `go.sum` is created |
| Machine | Windows 11 Pro 10.0.26300 x64, Docker 29.9.2 (linux/amd64 engine) |
| Run | 2026-12-04, `--network none`: every `GOFIPS140` value built offline from the zips in `GOROOT` |

Go 1.27.5, which the Go docs name as the first 1.27 release with the final v1.26.0 module, did not exist on
2026-12-04 (`https://go.dev/dl/?mode=json&include=all` listed go1.27.4 as the newest), so `GOFIPS140=v1.26.0` here is
the "earlier iteration" that go1.27.4 ships.

## Downloads

| Name | Version | Size |
|---|---|---|
| `golang` image (Docker Hub, official) | `1.27.4`, digest above | already pulled for the T-145 lab on 2026-12-04 (1,301,271,807 bytes unpacked); nothing new |

Module cache volume: `c2-gomodcache` (this lab needs no modules).

## How to run

From this folder, in Git Bash on Windows (PowerShell: drop `MSYS_NO_PATHCONV=1`):

```sh
MSYS_NO_PATHCONV=1 docker run --rm --name c2-fips --network none -v "$PWD:/lab:ro" golang:1.27.4 sh /lab/run.sh > out/run.txt 2>&1
MSYS_NO_PATHCONV=1 docker run --rm --name c2-fips-doc --network none golang:1.27.4 sh -c 'go doc -all crypto/fips140; echo; echo "== lib/fips140/README.md"; cat /usr/local/go/lib/fips140/README.md; echo "== go help environment (GOFIPS140)"; go help environment | grep -A8 GOFIPS140' > godoc/fips140.txt 2>&1
```

## Layout

| Path | What it holds |
|---|---|
| `main.go` | Prints `fips140.Enabled()`, `Enforced()`, `Version()`, `GODEBUG` and the `GOFIPS140` and `DefaultGODEBUG` build settings; `short` stops there. Otherwise tries MD5, SHA-1, SHA-256, SHA3, `crypto/rand`, Ed25519 and Ed25519ctx, ECDSA P-256, RSA 1024 and 2048, X25519 and P-256 ECDH, ML-KEM-768, AES-GCM with a caller nonce and with `NewGCMWithRandomNonce`, AES-CTR, HKDF, PBKDF2 with a 32-byte and an 8-byte key, and MD5 inside `fips140.WithoutEnforcement` |
| `tls.go` | Six in-process TLS handshakes over loopback with a self-signed P-256 certificate: defaults; TLS 1.2 with only ChaCha20-Poly1305 or only AES-128-GCM offered; TLS 1.3 with only X25519, only X25519MLKEM768 or only P-256 offered |
| `mode_test.go` | Logs `Enabled` and `Version` under `go test` |
| `run.sh` | The exact commands: builds with `GOFIPS140` = `off`, `latest`, `v1.0.0`, `v1.26.0`, `inprocess`, `certified`, `v9.9.9`; `go version -m`; the three largest symbols (`go tool nm -size -sort size`) of the v1.0.0 and v1.26.0 binaries; runs the `off` and `latest` builds with `GODEBUG` unset, `fips140=on` and `fips140=only`, the v1.26.0 build with `only`, the `latest` build with `fips140=off`; `go test`; cross-builds for six `GOOS/GOARCH` pairs; `GOEXPERIMENT=boringcrypto` with and without `GOFIPS140` |
| `out/run.txt` | Raw output of `run.sh`, ending with the full `go env` |
| `godoc/fips140.txt` | `go doc -all crypto/fips140` of go1.27.4, `lib/fips140/README.md`, and the `GOFIPS140` entry of `go help environment` |

## Results in short

| Check | Result |
|---|---|
| `GOFIPS140=latest`, `v1.0.0`, `v1.26.0`, `inprocess`, `certified` | build ok, `DefaultGODEBUG=fips140=on`, `Enabled()=true`; `Version()` = `latest`, `v1.0.0`, `v1.26.0`, `v1.26.0`, `v1.0.0` |
| `GOFIPS140=v9.9.9` | `go: invalid GOFIPS140: must be off, latest, inprocess, certified, or v1.Y.Z` (exit 2) |
| v1.26.0 binary | `crypto/internal/fips140/v1.26.0/drbg.memory`, 33,554,432 bytes in BSS (32 MiB); not among the v1.0.0 binary's largest symbols |
| `fips140=on` | every call ok; TLS 1.2 ChaCha20-only and TLS 1.3 X25519-only handshakes fail; TLS 1.2 AES-GCM uses P-256 instead of X25519 |
| `fips140=only` | MD5 and SHA-1 panic; Ed25519ctx, RSA 1024, X25519 ECDH, GCM with a caller nonce and an 8-byte PBKDF2 key return errors; MD5 inside `WithoutEnforcement` ok |
| Cross-builds for windows/386, openbsd/amd64, js/wasm, wasip1/wasm, aix/ppc64 with `GOFIPS140=latest` | build ok (exit 0); the binaries were not run |
| `GOEXPERIMENT=boringcrypto` | with `GOFIPS140`: `go: cannot use GOFIPS140 with GOEXPERIMENT=boringcrypto`; without it, running with `fips140=on` panics `FIPS 140-3 mode is incompatible with GOEXPERIMENT=boringcrypto` |
