---
schema: knowledge-doc/v1
type: reference
topic: go/standard-library
status: verified
applies-to: ["Go 1.27.4 (go line 1.27.4), lab of 2026-12-04 in the golang:1.27.4 image (index digest sha256:6c84d962…bd5, linux/amd64)", "GOFIPS140 and GODEBUG fips140: Go ≥ 1.24", "fips140.Enforced and WithoutEnforcement: Go ≥ 1.26"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [go, golang, fips-140-3, gofips140, godebug, crypto-fips140, go-cryptographic-module, tls, compliance]
derived-from: [go/standard-library/fips-140-3-mode-deep-dive.md]
ranked-sources: true
---

# Go FIPS 140-3 mode reference: GOFIPS140, GODEBUG fips140 and crypto/fips140

## Summary
**TL;DR:** `GOFIPS140` (build time) picks the Go Cryptographic Module version and, for every value but `off`, turns FIPS 140-3 mode on by default; `GODEBUG=fips140=on` turns it on at start in any build, and `fips140=only` also makes non-approved calls fail, for testing only ✅[^fips-doc] ✅[^lab]. Look up below what each value does, what `on` and `only` changed for 21 calls and 6 TLS handshakes in go1.27.4, and the module versions with their certificates.
**Use this when:** you choose a `GOFIPS140` value for a release build, check which calls break under `fips140=only`, or look up why a handshake fails only in FIPS mode.
**Not this doc:** how the module, self-tests, DRBG (deterministic random bit generator) and switches fit together, with every lab table → `go/standard-library/fips-140-3-mode-deep-dive.md`; choosing crypto primitives in general → `go/standard-library/crypto-and-tls.md`.

## Scope
Go 1.24 to 1.27 (lab: go1.27.4, linux/amd64). FIPS 140-3 is the US federal standard (Federal Information Processing Standard 140, revision 3) for validated cryptographic modules; CMVP (Cryptographic Module Validation Program) issues the certificates. Covers the `GOFIPS140` values, the `fips140` GODEBUG values, the `crypto/fips140` API, the module versions, and the behaviour of common `crypto/...` calls and `crypto/tls` per mode. The final module v1.26.0 of Go 1.27.5 and later was not run.

## Catalog

### `GOFIPS140` (environment variable for `go build`, `go install`, `go test`)

| Value | Module linked | Mode on by default | go1.27.4 lab: `Version()` / build setting |
|---|---|---|---|
| `off` (default) | This Go tree's `crypto/internal/fips140/...` ✅[^fips-doc] | no | `latest` / none ✅[^lab] |
| `latest` | Same tree ✅[^fips-doc] | yes | `latest` / `latest` ✅[^lab] |
| `v1.0.0` | Frozen v1.0.0 ✅[^fips-doc] | yes | `v1.0.0` / `v1.0.0-c2097c7c` ✅[^lab] |
| `v1.26.0` | Frozen v1.26.0 (Go 1.26+) ✅[^fips-doc] ✅[^go126] | yes | `v1.26.0` / `v1.26.0` ✅[^lab] |
| `inprocess` | Newest version on the CMVP Modules In Process list; alias updated only in major releases ✅[^fips-doc] | yes | resolved to `v1.26.0` ✅[^lab] |
| `certified` | Newest version with a CMVP certificate; alias updated only in major releases ✅[^fips-doc] | yes | resolved to `v1.0.0` ✅[^lab] |
| anything else | — | — | `go: invalid GOFIPS140: must be off, latest, inprocess, certified, or v1.Y.Z` ✅[^lab] |

### `GODEBUG=fips140` (run time, fixed at start)

| Value | Effect |
|---|---|
| unset | `off`, or `on` when the binary was built with a non-`off` `GOFIPS140` (`DefaultGODEBUG=fips140=on`) ✅[^fips-doc] ✅[^lab] |
| `off` | Mode off; overrides a `latest` build ✅[^lab] |
| `on` | Mode on, also in an `off` build; approved-only TLS negotiation ✅[^fips-doc] ✅[^lab] |
| `only` | `on`, plus non-approved algorithms return an error or panic; best effort, not for production ✅[^fips-doc] |

### `crypto/fips140`

| Function | Returns or does |
|---|---|
| `Enabled() bool` | Whether the mode is on ✅[^pkg] |
| `Enforced() bool` (Go 1.26) | Whether `only` checks apply right now ✅[^pkg] ✅[^go126] |
| `WithoutEnforcement(f func())` (Go 1.26) | Runs `f`, and goroutines it starts, without `only` checks ✅[^pkg] ✅[^go126] |
| `Version() string` | Module version without the snapshot suffix, or `latest` ✅[^pkg] ✅[^lab] |

### Calls under `fips140=only` (go1.27.4)

Under `on`, every call in this table succeeded ✅[^lab].

| Call | Under `only` ✅[^lab] |
|---|---|
| `md5.Sum`, `md5.New().Write`, `sha1.Sum` | panic `use of MD5` / `use of SHA-1 is not allowed in FIPS 140-only mode` |
| `ecdh.X25519().GenerateKey` | error |
| `rsa.GenerateKey(…, 1024)` | error `keys smaller than 2048 bits` |
| `ed25519` `Sign` with `Options{Context: …}` | error `use of Ed25519ctx` |
| `cipher.NewGCM` | error; use `NewGCMWithRandomNonce` |
| `pbkdf2.Key` with `keyLength` 8 | error `keys shorter than 112 bits` |
| SHA-256, SHA3, `crypto/rand`, Ed25519, ECDSA P-256, RSA 2048, P-256 ECDH, ML-KEM-768, `NewGCMWithRandomNonce`, AES-CTR, HKDF, PBKDF2 with a 32-byte key | ok |
| MD5 inside `WithoutEnforcement` | ok |

### TLS under `fips140=on` or `only` (go1.27.4)

| Client configuration | Result ✅[^lab] |
|---|---|
| Defaults | TLS 1.3, `X25519MLKEM768` (same as off) |
| TLS 1.2, `CipherSuites` only ChaCha20-Poly1305 | handshake failure (`no cipher suite supported by both client and server`) |
| TLS 1.2, AES-128-GCM | ok, key exchange P-256 (X25519 when off) |
| TLS 1.3, `CurvePreferences` only `X25519` | `tls: no supported key exchange methods (CurveIDs)` |
| TLS 1.3, only `X25519MLKEM768` or only `CurveP256` | ok |

### Module versions

| Version | Frozen | Certificates | Available in |
|---|---|---|---|
| v1.0.0 | early 2024, from Go 1.24 | CMVP #5247, CAVP (Cryptographic Algorithm Validation Program) A6650 | Go 1.24.8, 1.25.2, 1.26+ ✅[^fips-doc] |
| v1.26.0 | early 2026, from Go 1.26 | CMVP #5581, CAVP A8028; entropy source ESV #E318 | Go 1.26.12, 1.27.5, 1.28+; earlier releases carry an earlier iteration ✅[^fips-doc] |

### Platforms and conflicts

| Item | Status |
|---|---|
| OpenBSD, Wasm (WebAssembly), AIX, 32-bit Windows | Mode not supported ✅[^fips-doc]; go1.27.4 still built these targets with `GOFIPS140=latest` ✅[^lab] |
| `GOEXPERIMENT=boringcrypto` | Incompatible ✅[^fips-doc]; `go: cannot use GOFIPS140 with GOEXPERIMENT=boringcrypto`, and a panic at start with `fips140=on` ✅[^lab] |
| v1.26.0 memory | 32 MiB BSS (zero-initialized memory) for CPU-jitter entropy ✅[^fips-doc]; symbol `drbg.memory`, 33,554,432 bytes ✅[^lab]. go1.27.4's `off` and `latest` builds carry the same symbol; the v1.0.0 build has none. On Linux the pages were not resident at the start of `main`; in FIPS mode the first `crypto/rand.Read` made about 32 MiB of them resident, and with the mode off they stayed non-resident (go1.27.4, one run per case) ✅[^g3] |

## Lookup notes
- `fips140=on` does not block MD5 or SHA-1 in your own code; only `only` does ✅[^lab].
- `Version()` hides the snapshot suffix; read `GOFIPS140` from `go version -m` or `debug.BuildInfo` to know the exact zip ✅[^pkg] ✅[^lab].
- Pairwise key tests can make key generation up to 2x slower ✅[^fips-doc]; the lab did not time it.
- A validated module may not satisfy a regulation on its own ✅[^fips-doc].

## Takeaways
- Build release binaries with an explicit frozen `GOFIPS140` version (or `certified`) and check `go version -m` in CI (continuous integration). [rule-candidate]
- Run the test suite once under `GODEBUG=fips140=only` to find MD5, SHA-1, X25519, short RSA keys and caller-nonce GCM before a FIPS customer does; do not ship with `only`.
- Drop `GOEXPERIMENT=boringcrypto` before turning on native FIPS mode. [rule-candidate]

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/go/fips-140-3-mode-2026-12-04/` — lab of 2026-12-04 in `golang:1.27.4` (index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, `--network none`): `main.go`, `tls.go`, `run.sh`, raw output `out/run.txt`. [^lab]
- `research/go/fips-140-3-mode-2026-12-04/t200-rerun/` — lab re-run of 2026-12-04 for T-200, case G3, in the same `golang:1.27.4` image (`sha256:6c84d962…`, linux/amd64, `--network none`) on Docker Desktop's WSL 2 kernel 6.18.58.1, one run per case on a machine shared with other labs: `fipsmem/main.go` (reads `/proc/self/status` and the `drbg.memory` pages in `/proc/self/pagemap`), `run.sh`, `run-g3.sh`, `README.md`, raw output `out/main.txt`: symbols per build lines 18–38; `off` build lines 39–59, `latest` 60–80, `v1.0.0` 81–101, `v1.26.0` 102–122 (for example `v1.26.0`, `GODEBUG` unset: 0 pages and `VmRSS` 6,396 kB at the start of `main` line 103, 8,191 pages and 39,484 kB after `rand.Read` line 105). [^g3]
- [FIPS 140-3 Compliance](https://go.dev/doc/security/fips140) — Go team, living. Rank 1. Backs: Summary, Catalog, Lookup notes. [^fips-doc]
- [Package crypto/fips140](https://pkg.go.dev/crypto/fips140) — Go team, go1.27.4. Rank 1. Backs: Catalog (`crypto/fips140`), Lookup notes. [^pkg]
- [Go 1.26 Release Notes](https://go.dev/doc/go1.26) — Go team, 2026. Rank 1. Backs: Catalog (v1.26.0 selectable, `Enforced`, `WithoutEnforcement`). [^go126]
- `go/standard-library/fips-140-3-mode-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `go/standard-library/fips-140-3-mode-deep-dive.md` — mechanism, self-tests, DRBG and every lab table.
- `go/standard-library/crypto-and-tls.md` — the crypto packages by job.
- `go/standard-library/cryptography-and-tls.md` — the exact crypto and TLS calls.
