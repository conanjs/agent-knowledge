# Go crypto and TLS lab: the standard library, on Windows and Linux

Correctness checks for tracker item T-143 (`knowledge/go/standard-library/cryptography-and-tls.md`). One program,
`cryptolab`, with one subcommand per job. No check measures time.

## Versions and machine

| Item | Value |
|---|---|
| Go | 1.27.4: the official `go1.27.4.windows-amd64` toolchain at `%LOCALAPPDATA%\Programs\go-lab\1.27.4` (`go version go1.27.4 windows/amd64`), `GOTOOLCHAIN=local`; and the official image `golang:1.27.4`, index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (`go version go1.27.4 linux/amd64`) |
| Module | `cryptolab`, `go 1.27.4`, standard library only (no module downloads) |
| Machine | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, Docker Desktop 29.9.2 (linux/amd64 engine, WSL 2 kernel `6.18.58.1-microsoft-standard-WSL2`) |
| Native run | Windows 11 x64 native (Smart App Control off), PowerShell 7.6.9, 2026-12-03 01:42:36–01:42:54 UTC: `out/run-windows-native.txt` |
| Container run | `golang:1.27.4` (digest above), `--network none`, 2026-12-03 01:44:12–01:44:50 UTC: `out/run-linux-amd64.txt` |

## How to run

Native, from this folder:

```powershell
pwsh -NoProfile -File run-native.ps1 > out\run-windows-native.txt
```

`run-native.ps1` builds `cryptolab.exe` with `-trimpath` in a temporary folder, runs every subcommand (some under a
`GODEBUG` or `SSL_CERT_FILE` setting), runs the one test, lists the `ProcessPrng` symbols with `go tool nm`, deletes the
temporary folder, and replaces the local `%LOCALAPPDATA%` and `%USERPROFILE%` paths in what it prints.

In the container, from this folder:

```sh
docker run --rm --network none -v "$PWD:/lab:ro" golang:1.27.4 sh /lab/run.sh > out/run-linux-amd64.txt 2>&1
```

`run.sh` copies the folder to `/tmp/work`, runs the same subcommands, prints the image's CA bundle version and size, and
finally deletes `/dev/urandom` and `/dev/random` inside the container and runs `rand` again.

## Layout

| Path | What it checks |
|---|---|
| `primitives.go` | `rand`: `crypto/rand.Text` and `Read`, a seeded `math/rand/v2` "token", and the Go 1.26 rule that key generation ignores a caller's reader. `aead`: AES-GCM with one nonce used twice, a wrong nonce length, and `cipher.NewGCMWithRandomNonce`. `hmac`: `hmac.Equal`, `bytes.Equal` and `subtle.ConstantTimeCompare` on eight tag cases, nil versus empty, upper-case hex. `sign`: Ed25519 and ECDSA P-256. `kex`: `crypto/ecdh` (X25519, P-256, invalid keys), `crypto/hkdf`, `crypto/mlkem` (ML-KEM-768, a modified ciphertext and an AEAD message opened with the resulting key, a short ciphertext). `pbkdf2`: `crypto/pbkdf2` with 600,000 iterations |
| `pki.go` | A private CA (ECDSA P-256) with a server certificate for `localhost` and `127.0.0.1` and a client certificate `client-1`; `gen <dir>` writes `ca.pem`, `server.pem` and `server-key.pem` |
| `tlslab.go` | `tls`: 21 cases, each one TLS server and one client over loopback TCP; after the handshake the client sends `ping` and the server answers `pong`. Prints both sides' errors and the client's `ConnectionState` |
| `roots.go` | `roots <dir>`: `x509.SystemCertPool()`, then three clients (nil `RootCAs`, system pool plus the lab CA, a pool with the lab CA only) against a server using `gen`'s files |
| `determinism_test.go` | `testing/cryptotest.SetGlobalRandom` with seeds 1, 1 and 2 |
| `godoc/` | `go doc` output of go1.27.4 for every API the doc cites: the same doc comments `pkg.go.dev` shows for go1.27.4 |

## Results in short

The two platforms gave the same results for `rand`, `aead`, `hmac`, `sign`, `kex`, `pbkdf2`, all 21 `tls` cases, the
removed `tls10server` setting and the test. The only other differences are random values: the length of an ECDSA
signature (71 or 72 bytes in DER) and the salt in the `pbkdf2` line. Only the root-certificate checks differ by platform.

| Check | Windows 11 x64 native | `golang:1.27.4` linux/amd64 |
|---|---|---|
| `len(SystemCertPool().Subjects())` | 0 | 148 (`ca-certificates 20250419+deb13u1`, 148 PEM blocks) |
| nil `RootCAs`, lab CA | `x509: certificate signed by unknown authority` | same |
| system pool + lab CA; lab CA only | handshake ok | handshake ok |
| `SSL_CERT_FILE=ca.pem`: subjects, nil `RootCAs` | 1, ok | 149, ok |
| same with `GODEBUG=x509sslcertoverrideplatform=0` | 0, unknown authority | 149, ok |
| `crypto/rand` source seen | `internal/syscall/windows.ProcessPrng` and `runtime._ProcessPrng` in the binary | `rand` still worked with `/dev/urandom` and `/dev/random` deleted |
| `GODEBUG=tls10server=1` | `fatal error: removed GODEBUG "tls10server" set to old value "1" in environment (https://go.dev/doc/godebug#go-127)`, exit 2 | same |

The doc gives every other result with its case.
