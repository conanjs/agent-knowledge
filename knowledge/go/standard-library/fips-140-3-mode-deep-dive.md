---
schema: deep-dive/v1
topic: go/standard-library
status: draft
applies-to: ["Go 1.27.4 (go line 1.27.4), lab of 2026-12-04 in the golang:1.27.4 image (index digest sha256:6c84d962…bd5, linux/amd64)", "GOFIPS140 and GODEBUG fips140: Go ≥ 1.24", "fips140.Enforced, fips140.WithoutEnforcement, module v1.26.0 selectable: Go ≥ 1.26", "final v1.26.0 module: Go 1.26.12, 1.27.5, 1.28 and later (not run: go1.27.4 was the newest release on 2026-12-04)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: go/standard-library/fips-140-3-mode.md, on: 2026-12-04 }
tags: [go, golang, fips-140-3, gofips140, godebug, crypto-fips140, go-cryptographic-module, drbg, boringcrypto, tls, compliance]
ranked-sources: true
---

# Go FIPS 140-3 mode deep dive: build-time module selection, run-time switches, and what each mode allows

## Summary
**TL;DR:** Since Go 1.24 the standard library's crypto is built on the Go Cryptographic Module, and FIPS 140-3 mode has two switches: `GOFIPS140` at build time picks the module version (`off`, `latest`, `v1.0.0`, `v1.26.0`, or the aliases `inprocess` and `certified`) and, for any value but `off`, turns the mode on by default; `GODEBUG=fips140=on|only` at run time turns it on even in an `off` build ✅[^go124] ✅[^fips-doc]. In the go1.27.4 lab, `fips140=on` left every tried call working but removed non-approved choices from TLS (a ChaCha20-only TLS 1.2 client and an X25519-only TLS 1.3 client both failed), while `fips140=only` made MD5 and SHA-1 panic and made Ed25519ctx, RSA 1024, X25519, GCM with a caller-chosen nonce and an 8-byte PBKDF2 key return errors ✅[^lab]. Go+BoringCrypto cannot be combined with either switch: the build refused `GOFIPS140`, and the binary panicked at start-up with `fips140=on` ✅[^lab] ✅[^fips-doc].
**Use this when:** you ship Go to customers who require FIPS 140-3 validated cryptography, choose a `GOFIPS140` value, test a code base under `fips140=only`, migrate away from `GOEXPERIMENT=boringcrypto`, or debug a TLS handshake that fails only in FIPS mode.
**Depth:** the two switches and how they combine (7 build values, 3 run-time values, all run offline); the self-tests, the DRBG (deterministic random bit generator) and the 32 MiB entropy buffer; 21 crypto calls and 6 TLS handshakes in each mode; platform and BoringCrypto limits; validation status; a reference table of `crypto/fips140`.

## 1. Mental model

### 1.1 Words first

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| FIPS 140-3 | US federal standard (Federal Information Processing Standard 140, revision 3) for validating cryptographic modules | A safety certificate a lab issues for one exact model of a gas boiler |
| CMVP (Cryptographic Module Validation Program) | The NIST (US National Institute of Standards and Technology) program that tests and certifies modules | The certification body that issues the boiler certificate |
| Go Cryptographic Module | The internal packages `crypto/internal/fips140/...` that implement the approved algorithms; the public `crypto/...` packages call them ✅[^go124] ✅[^fips-doc] (the package path is named on the FIPS page, not in the Go 1.24 notes, which say only "a set of internal standard library packages"; footnote added on 2026-12-04) | The certified boiler inside a house whose plumbing (the public API) you use |
| Frozen module version | A snapshot (`v1.0.0`, `v1.26.0`) of that tree that was sent to the lab, shipped as a zip in `GOROOT/lib/fips140/` ✅[^lab] | The exact boiler model number on the certificate |
| FIPS 140-3 mode | Run-time state in which the module runs its self-tests and only approved choices are negotiated ✅[^fips-doc] | Running the boiler in its certified configuration |
| DRBG | Deterministic random bit generator, the NIST SP 800-90A design behind `crypto/rand.Reader` in FIPS mode ✅[^fips-doc] | A certified dice machine, reseeded from a trusted source |

### 1.2 Artifact

```sh
GOFIPS140=v1.0.0 go build -o app .   # link the frozen v1.0.0 module; mode on by default
go version -m app | grep -E 'GOFIPS140|DefaultGODEBUG'
#   build DefaultGODEBUG=fips140=on
#   build GOFIPS140=v1.0.0-c2097c7c
GODEBUG=fips140=only ./app           # strict testing mode: non-approved calls error or panic
```

The output lines are from the lab ✅[^lab].

## 2. Concept architecture

| Layer | Set by | Decides |
|---|---|---|
| Module source | `GOFIPS140` at `go build`, `go install`, `go test` ✅[^fips-doc] | Which code implements the approved algorithms: the tree of this Go release (`off`, `latest`) or a frozen zip (`v1.0.0`, `v1.26.0`, aliases) |
| Default mode | The same `GOFIPS140`: any value but `off` writes `DefaultGODEBUG=fips140=on` into the binary ✅[^lab] | Whether the binary starts in FIPS mode with no environment set |
| Run-time mode | `GODEBUG=fips140=off|on|only` in the environment; fixed once the program starts ✅[^fips-doc] ✅[^pkg] | Self-tests and approved-only negotiation (`on`); plus errors and panics for non-approved calls (`only`) |
| Escape hatch | `fips140.WithoutEnforcement(f)` (Go 1.26) ✅[^go126] | Runs `f` without the `only` checks |

## 3. How it works

### 3.1 Build time: `GOFIPS140`

1. `off` (default) uses `crypto/internal/fips140/...` from the Go tree in use and does not enable the mode; `latest` uses the same tree and enables the mode by default ✅[^fips-doc].
2. `v1.0.0` and `v1.26.0` select frozen module versions and enable the mode ✅[^fips-doc]. go1.27.4 ships them as `v1.0.0-c2097c7c.zip` and `v1.26.0.zip` in `GOROOT/lib/fips140/`, with checksums in `fips140.sum`, so the lab built every value with `--network none` ✅[^lab].
3. `inprocess` and `certified` resolve to the newest version on the CMVP Modules In Process list and the newest version with a certificate; the docs say these aliases change only in major releases ✅[^fips-doc]. In go1.27.4, `certified.txt` held `v1.0.0-c2097c7c` and `inprocess.txt` held `v1.26.0`, and the binaries reported `Version()` `v1.0.0` and `v1.26.0` ✅[^lab].
4. Any other value fails: `go: invalid GOFIPS140: must be off, latest, inprocess, certified, or v1.Y.Z` (exit 2) ✅[^lab].
5. The choice is recorded in the binary: `go version -m` and `runtime/debug.BuildInfo` show `GOFIPS140=<resolved version>` and `DefaultGODEBUG=fips140=on` ✅[^lab]; `fips140.Version()` drops the suffix (`v1.0.0`), and the docs point to the build setting for the exact snapshot ✅[^pkg].

### 3.2 Run time: `GODEBUG=fips140`

1. `on` enables the mode even in an `off` build; `only` also makes non-approved algorithms return an error or panic ✅[^fips-doc] ✅[^lab].
2. The setting defaults to `off` unless `GOFIPS140` was set at build time, and it cannot be changed after start; since Go 1.25 changing it at run time is a no-op ✅[^fips-doc] ✅[^go125].
3. `GODEBUG=fips140=off` overrode a `latest` build: `Enabled()=false` ✅[^lab].
4. `only` is a best-effort mode for testing, assessment and debugging, "not intended to be used in production" ✅[^fips-doc].

### 3.3 What the module does in FIPS mode

1. **Integrity self-check** at `init`: the checksum of the module's object code computed at build time is compared with the symbols loaded in memory ✅[^fips-doc].
2. **Known-answer self-tests** for every algorithm, at `init` or on first use ✅[^fips-doc]. The lab did not observe them (they print nothing when they pass).
3. **Pairwise consistency tests** on generated keys, which the docs say can make some key generation up to 2x slower, notably for ephemeral keys ✅[^fips-doc]. Not measured (the lab had no timing).
4. **Randomness:** `crypto/rand.Reader` becomes a NIST SP 800-90A DRBG, and every `Read` also mixes in bytes from the platform's random source as uncredited additional data ✅[^fips-doc].
5. **Entropy:** from module v1.26.0 a CPU-jitter entropy source seeds the DRBG and uses 32 MiB of BSS (zero-initialized memory) ✅[^fips-doc]. The v1.26.0 lab binary had the symbol `crypto/internal/fips140/v1.26.0/drbg.memory` of 33,554,432 bytes in BSS; it was not among the three largest symbols of the v1.0.0 binary ✅[^lab]. In go1.27.4 the `off` and `latest` builds, which use the module source of the Go tree itself, carry the same 33,554,432-byte symbol (`crypto/internal/fips140/drbg.memory`), and the v1.0.0 build has none ✅[^g3].
6. **TLS:** `crypto/tls` does not negotiate any version, cipher suite, signature algorithm or key exchange that is not approved ✅[^fips-doc]; since Go 1.25 it requires Extended Master Secret in TLS 1.2 and allows Ed25519 and X25519MLKEM768 ✅[^go125].

### 3.4 Limits

1. Not supported on OpenBSD, Wasm (WebAssembly), AIX and 32-bit Windows ✅[^fips-doc]. The go1.27.4 `go build` did not refuse those targets: windows/386, openbsd/amd64, js/wasm, wasip1/wasm and aix/ppc64 all built with `GOFIPS140=latest` (exit 0); the binaries were not run ✅[^lab].
2. Go+BoringCrypto is incompatible with native FIPS mode and is meant to be removed ✅[^fips-doc]. `GOEXPERIMENT=boringcrypto GOFIPS140=latest go build` failed with `go: cannot use GOFIPS140 with GOEXPERIMENT=boringcrypto`, and a boringcrypto build run with `GODEBUG=fips140=on` panicked in `crypto/internal/fips140/check.init.0` with `FIPS 140-3 mode is incompatible with GOEXPERIMENT=boringcrypto` ✅[^lab].
3. Using a validated module may not by itself satisfy a regulation, and the Go team gives no guarantee about that ✅[^fips-doc].

## 4. Worked examples

All rows from `research/go/fips-140-3-mode-2026-12-04/out/run.txt` ✅[^lab].

### 4.1 Build values

| `GOFIPS140` | `Enabled()` with no `GODEBUG` | `Version()` | `GOFIPS140` build setting |
|---|---|---|---|
| `off` | false | `latest` | (none) |
| `latest` | true | `latest` | `latest` |
| `v1.0.0` | true | `v1.0.0` | `v1.0.0-c2097c7c` |
| `v1.26.0` | true | `v1.26.0` | `v1.26.0` |
| `inprocess` | true | `v1.26.0` | `v1.26.0` |
| `certified` | true | `v1.0.0` | `v1.0.0-c2097c7c` |
| `v9.9.9` | build fails | | |

Under `GOFIPS140=latest go test`, the test logged `Enabled=true Version="latest"`.

### 4.2 Crypto calls per mode

`off`, `on` and `only` on the `off` build; the `latest` build and the v1.26.0 build under `only` gave the same lines.

| Call | `off` | `on` | `only` |
|---|---|---|---|
| `md5.Sum`, `md5.New().Write` | ok | ok | PANIC `crypto/md5: use of MD5 is not allowed in FIPS 140-only mode` |
| `sha1.Sum` | ok | ok | PANIC `crypto/sha1: use of SHA-1 is not allowed …` |
| SHA-256, SHA3-256, `rand.Read`, Ed25519, ECDSA P-256, RSA 2048 sign, P-256 ECDH, ML-KEM-768, `NewGCMWithRandomNonce`, AES-CTR, HKDF, PBKDF2 32-byte key | ok | ok | ok |
| Ed25519 with `Options{Context}` (Ed25519ctx) | ok | ok | ERROR `use of Ed25519ctx is not allowed …` |
| `rsa.GenerateKey` 1024 bits | ok | ok | ERROR `use of keys smaller than 2048 bits is not allowed …` |
| X25519 `GenerateKey` | ok | ok | ERROR `crypto/ecdh: use of X25519 is not allowed …` |
| `cipher.NewGCM` (caller nonce) | ok | ok | ERROR `use of GCM with arbitrary IVs is not allowed in FIPS 140-only mode, use NewGCMWithRandomNonce` |
| PBKDF2 with an 8-byte key | ok | ok | ERROR `use of keys shorter than 112 bits is not allowed …` |
| MD5 inside `fips140.WithoutEnforcement` | ok | ok | ok |

### 4.3 TLS handshakes per mode

| Client offers | `off` | `on` and `only` |
|---|---|---|
| Defaults | TLS 1.3, `TLS_AES_128_GCM_SHA256`, `X25519MLKEM768` | same |
| TLS 1.2, only `ECDHE_ECDSA_WITH_CHACHA20_POLY1305` | ok, X25519 | client `remote error: tls: handshake failure`; server `no cipher suite supported by both client and server; client offered: []` |
| TLS 1.2, only `ECDHE_ECDSA_WITH_AES_128_GCM_SHA256` | ok, X25519 | ok, **P-256** |
| TLS 1.3, only X25519 | ok | client `tls: no supported key exchange methods (CurveIDs)` |
| TLS 1.3, only X25519MLKEM768 | ok | ok |
| TLS 1.3, only P-256 | ok | ok |

## 5. Reference & invariants

| Item | Value |
|---|---|
| `fips140.Enabled() bool` | Whether FIPS 140-3 mode is on; controlled by `GODEBUG=fips140`; cannot change after start ✅[^pkg] |
| `fips140.Enforced() bool` (Go 1.26) | True under `fips140=only` outside `WithoutEnforcement` ✅[^pkg] ✅[^go126] |
| `fips140.WithoutEnforcement(f)` (Go 1.26) | Runs `f` without strict checks; inherited by goroutines started inside `f`; no-op without `only` ✅[^pkg] ✅[^go126] |
| `fips140.Version() string` | Frozen module version, or `latest`; aliases resolved (Go 1.26) ✅[^pkg] ✅[^go126] |
| Module v1.0.0 | Frozen early 2024 from Go 1.24; CMVP certificate #5247; in Go 1.24.8, 1.25.2, 1.26 and later ✅[^fips-doc] |
| Module v1.26.0 | Frozen early 2026 from Go 1.26; CMVP certificate #5581; final form in Go 1.26.12, 1.27.5, 1.28 and later; earlier iterations before those ✅[^fips-doc] |
| CPU-jitter entropy (v1.26.0+) | ESV (Entropy Source Validation) certificate #E318; 32 MiB BSS ✅[^fips-doc] |

Invariants: a non-`off` `GOFIPS140` implies `DefaultGODEBUG=fips140=on` (go1.27.4: all five valid non-`off` values in §4.1 showed it ✅[^lab]; the docs say each of them enables the mode by default ✅[^fips-doc]); the run-time mode is fixed at start ✅[^pkg].

## 6. Trade-offs, pitfalls & misconceptions

| Belief or trap | What is true |
|---|---|
| "`fips140=on` blocks MD5" | No: under `on` every call in §4.2 worked; only `only` errors or panics ✅[^lab] |
| "`only` is a stricter production setting" | The docs call it a testing and debugging mode that crashes by design and may have false positives and negatives ✅[^fips-doc] |
| "X25519 is gone in FIPS TLS" | Alone, yes; inside the hybrid `X25519MLKEM768` it is allowed ✅[^lab] ✅[^go125] |
| "`certified` means the newest certified module" | The alias changes only in major releases: in go1.27.4 it resolved to v1.0.0 although the docs list a certificate for v1.26.0 ✅[^lab] ✅[^fips-doc] |
| "`GOFIPS140=v1.26.0` in go1.27.4 is the validated v1.26.0" | The docs say the final v1.26.0 arrives in Go 1.27.5; earlier 1.27 releases carry an earlier iteration ✅[^fips-doc] |
| "The build will reject unsupported platforms" | go1.27.4 built windows/386, OpenBSD, Wasm and AIX binaries with `GOFIPS140=latest`; the docs still say the mode is not supported there ✅[^lab] ✅[^fips-doc] |
| Memory | A v1.26.0 build reserves 32 MiB of BSS for the entropy source ✅[^fips-doc] ✅[^lab]; in go1.27.4 so do the `off` and `latest` builds ✅[^g3]. On Linux (go1.27.4, Docker Desktop's WSL 2 kernel 6.18.58.1) the pages were not resident at the start of `main`, in FIPS mode too (0 of 8,193); in FIPS mode the first 32-byte `crypto/rand.Read` made 8,189–8,191 of them resident and `VmRSS` grew by about 32 MiB (6,396 → 39,484 kB, which `/proc` counts in KiB, in one `v1.26.0` run); with the mode off they stayed non-resident through a TLS handshake ✅[^g3]. The kilobyte figures come from one run per case on a busy machine. Other operating systems were not measured: whether they defer the pages the same way is ⚠️ unverified (analysis, ours). (Updated on 2026-12-04: this row read "whether the pages are touched before use depends on the OS ⚠️ unverified (analysis, ours: resident memory was not measured)", before the Linux re-run.) |
| Key generation cost | Up to 2x slower for some key types ✅[^fips-doc]; not measured here |

## References
- `research/go/fips-140-3-mode-2026-12-04/` — lab of 2026-12-04 in `golang:1.27.4` (index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64, `--network none`): `main.go`, `tls.go`, `mode_test.go`, `run.sh`, raw output `out/run.txt`, `go doc` text `godoc/fips140.txt`. [^lab]
- `research/go/fips-140-3-mode-2026-12-04/t200-rerun/` — lab re-run of 2026-12-04 for T-200, case G3, in the same `golang:1.27.4` image (`sha256:6c84d962…`, linux/amd64, `--network none`) on Docker Desktop's WSL 2 kernel 6.18.58.1, one run per case on a machine shared with other labs: `fipsmem/main.go` (reads `/proc/self/status` and the `drbg.memory` pages in `/proc/self/pagemap`), `run.sh`, `run-g3.sh`, `README.md`, raw output `out/main.txt`: symbols per build lines 18–38; `off` build lines 39–59, `latest` 60–80, `v1.0.0` 81–101, `v1.26.0` 102–122 (for example `v1.26.0`, `GODEBUG` unset: 0 pages and `VmRSS` 6,396 kB at the start of `main` line 103, 8,191 pages and 39,484 kB after `rand.Read` line 105). [^g3]
- [FIPS 140-3 Compliance](https://go.dev/doc/security/fips140) — Go team, living. Rank 1. Backs: Summary, §1, §2, §3, §5, §6 (switch values, module versions and certificates, self-tests, DRBG, entropy, platforms, BoringCrypto, TLS). [^fips-doc]
- [Package crypto/fips140](https://pkg.go.dev/crypto/fips140) — Go team, go1.27.4 (also read as `go doc` output in the lab's `godoc/`). Rank 1. Backs: §2, §3.1, §5. [^pkg]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: Summary, §1 (Go Cryptographic Module, `GOFIPS140`, `fips140`). [^go124]
- [Go 1.25 Release Notes](https://go.dev/doc/go1.25) — Go team, 2025. Rank 1. Backs: §3.2 (changing the setting is a no-op), §3.3 (TLS changes). [^go125]
- [Go 1.26 Release Notes](https://go.dev/doc/go1.26) — Go team, 2026. Rank 1. Backs: §2, §5 (v1.26.0 selectable, `Enforced`, `WithoutEnforcement`, `Version` resolution). [^go126]

## Related
- `go/standard-library/fips-140-3-mode.md` — the reference distilled from this deep dive.
- `go/standard-library/crypto-and-tls.md` — the crypto packages by job, with a short FIPS section.
- `go/standard-library/cryptography-and-tls.md` — the exact crypto and TLS calls.
- `go/best-practices/security.md` — security review rules for Go code.
