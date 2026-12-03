---
schema: knowledge-doc/v1
type: concept
topic: go/standard-library
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-12-01, linux/arm64 in the golang:1.27.4 image", "crypto/mlkem, crypto/hkdf, crypto/pbkdf2, crypto/sha3, cipher.NewGCMWithRandomNonce, GOFIPS140 and the fips140 GODEBUG: Go ≥ 1.24", "X25519MLKEM768 on by default: Go ≥ 1.24; SecP256r1MLKEM768 and SecP384r1MLKEM1024 on by default: Go ≥ 1.26; tls.MLKEM1024 (opt-in only) and crypto/mldsa: Go ≥ 1.27", "golang.org/x/crypto v0.59.0", "review re-run 2026-12-02: golang:1.27.4, linux/amd64 container on an Intel i7-10750H, shared host; ClientHello contents only", "follow-up run of 2026-12-02: Windows 11 x64 native, Go 1.27.4; ML-KEM-1024 handshakes and ML-DSA only"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [go, golang, crypto, tls, aes-gcm, aead, nonce, argon2id, password-hashing, hkdf, pbkdf2, sha3, ml-kem, post-quantum, x509, root-certificates, fips-140-3]
ranked-sources: true
---

# Cryptography and TLS in the Go standard library

## Summary
**TL;DR:** Go's `crypto/...` packages are organized by job: hashes, message authentication codes (MACs), authenticated encryption (AEAD), key derivation, key exchange and signatures, plus `crypto/tls` and `crypto/x509` for secure connections. Their defaults are safe: in Go 1.27.4 a default client and server negotiated TLS 1.3 with the post-quantum hybrid key exchange `X25519MLKEM768` ✅[^lab], and `cipher.NewGCMWithRandomNonce` (Go 1.24) removes the most damaging AES-GCM mistake, a repeated nonce ✅[^go124]. Most failures come from overriding a default (skipping certificate checks, narrowing key exchanges) or from using a fast hash where a password hash belongs.
**Use this when:** you encrypt data, store passwords, derive keys, compare secrets, configure TLS clients or servers, ship Go binaries in minimal container images, or need FIPS 140-3 mode (the US federal standard for validated cryptographic modules).
**Not this doc:** random numbers and UUIDs (`crypto/rand`) → `go/standard-library/random-numbers-and-uuids.md`; HTTP server and client settings → `go/standard-library/net-http.md`; the practices with their checks → `go/best-practices/security.md`; token storage in browsers → `security/jwt-storage-and-revocation-deep-dive.md`.

## Problem
Cryptographic code fails silently. Encrypting two messages with AES-GCM under the same key and nonce looks fine in every test, yet anyone who knows one message can read the other. A client with `InsecureSkipVerify: true` connects to the right server and to an attacker's server equally well. A SHA-256 of a password verifies correctly, yet a fast hash lets an attacker test large numbers of guesses quickly ✅[^owasp-pw]. A static binary in a `scratch` image fails every HTTPS call with `x509: certificate signed by unknown authority`, because the image has no root certificates. None of these break a unit test.

## Mental model
**Analogy:** the packages are tools in a locksmith's case, each for one job. A hash is a fingerprint (anyone can take it, nobody can rebuild the finger from it); a MAC is a wax seal only the holder of the stamp can make; AEAD is a locked envelope with a tamper seal; a password hash is a deliberately slow fingerprint machine; a key exchange is two people mixing paint colours so that an onlooker cannot unmix them; TLS is a courier service that uses all of these and checks the recipient's identity card (the certificate) against a list of trusted issuers (the root certificates).

**Artifact:** the job-to-package map in Go 1.27:

| Job | Package | Default choice |
|---|---|---|
| Fingerprint data | `crypto/sha256`, `crypto/sha3` (Go 1.24) | SHA-256 |
| Prove data came from a key holder | `crypto/hmac` with `hmac.Equal` | HMAC-SHA-256 |
| Encrypt and authenticate | `crypto/cipher` + `crypto/aes` | `cipher.NewGCMWithRandomNonce` |
| Derive keys from a key | `crypto/hkdf` (Go 1.24) | HKDF-SHA-256 |
| Store passwords | `golang.org/x/crypto/argon2` (or `bcrypt`, `scrypt`); `crypto/pbkdf2` (Go 1.24) where FIPS is required | Argon2id |
| Agree on a key | `crypto/ecdh`, `crypto/mlkem` (Go 1.24) | X25519; ML-KEM-768 for post-quantum |
| Sign | `crypto/ed25519`, `crypto/ecdsa`, `crypto/rsa`; `crypto/mldsa` (Go 1.27) | Ed25519; ML-DSA for post-quantum |
| Secure a connection | `crypto/tls`, `crypto/x509` | the zero `tls.Config` |

## How it works

### Hashes, MACs and key derivation
1. Go 1.24 added `crypto/sha3` (SHA-3 and SHAKE, FIPS 202), `crypto/hkdf` (RFC 5869) and `crypto/pbkdf2` (RFC 8018) to the standard library, all based on earlier `golang.org/x/crypto` packages ✅[^go124].
2. A MAC must be checked with a comparison whose time does not depend on where the inputs differ. `subtle.ConstantTimeCompare` takes time that depends on the length of the slices and not on their contents, and returns 0 at once for different lengths ✅[^subtle-pkg]; `hmac.Equal` is the MAC form of the same check.

### Authenticated encryption
1. AES-GCM needs a unique 96-bit nonce per message under one key. With `cipher.NewGCM`, choosing it is the caller's job, and the package's own example warns never to use more than 2^32 random nonces with one key ✅[^cipher-pkg].
2. `cipher.NewGCMWithRandomNonce` (Go 1.24) generates a random 96-bit nonce inside `Seal`, prepends it to the ciphertext, and reads it back in `Open`; its `NonceSize()` is zero ✅[^cipher-pkg] ✅[^go124]. In the lab, `Overhead()` was 28 bytes (12 nonce + 16 tag) and a 30-byte message sealed to 58 bytes ✅[^lab].
3. For more messages per key than random 96-bit nonces allow, XChaCha20-Poly1305 (`golang.org/x/crypto/chacha20poly1305.NewX`) takes a 24-byte nonce; its `NonceSize()` was 24 and `Overhead()` 16 in the lab ✅[^lab].

### Password hashing
1. A password hash is slow and salted on purpose. Argon2id, implemented by `argon2.IDKey`, combines data-independent and data-dependent memory access ✅[^argon2-pkg].
2. The OWASP Password Storage Cheat Sheet asks for Argon2id with at least 19 MiB of memory, 2 iterations and 1 degree of parallelism; scrypt (cost N at least 2^17, block size 8, parallelism 1) when Argon2id is not available; bcrypt (work factor 10 or more, 72-byte password limit) only in legacy systems; and PBKDF2 with 600,000 or more iterations of HMAC-SHA-256 when FIPS 140 compliance is required ✅[^owasp-pw].
3. The `argon2` package documentation quotes RFC 9106's options: 1 iteration with 2 GiB of memory and 4 threads, or 3 iterations with 64 MiB and 4 threads when memory is short ✅[^argon2-pkg]. Pick the strongest setting your login latency and memory allow.

### Key exchange and post-quantum TLS
1. `crypto/mlkem` (Go 1.24) implements ML-KEM-768 and ML-KEM-1024 (FIPS 203), the post-quantum key exchange formerly known as Kyber ✅[^go124].
2. `crypto/tls` enables the hybrid `X25519MLKEM768` by default when `Config.CurvePreferences` is nil since Go 1.24 (GODEBUG `tlsmlkem=0` reverts) ✅[^go124], and `SecP256r1MLKEM768` and `SecP384r1MLKEM1024` since Go 1.26 (`tlssecpmlkem=0`) ✅[^go126].
3. Go 1.26 added `crypto/hpke`, Hybrid Public Key Encryption (RFC 9180) with post-quantum hybrid KEMs ✅[^go126].
4. Go 1.27 added the pure `MLKEM1024` key exchange to `crypto/tls`, enabled only by adding it to `Config.CurvePreferences` ✅[^go127]. Natively, a client listing only `MLKEM1024` failed against a default server with `remote error: tls: handshake failure`, and so did a default client against a server listing only `MLKEM1024`; with `MLKEM1024` in both lists, the connection used TLS 1.3 and `MLKEM1024` ✅[^followup].
5. Go 1.27 also added `crypto/mldsa`, the post-quantum ML-DSA signature scheme of FIPS 204, and ML-DSA signatures in TLS 1.3 ✅[^go127]. Natively, an ML-DSA-65 key signed a message into 3,309 bytes, `mldsa.Verify` returned `nil`, and after one flipped bit in the message it returned `mldsa: invalid signature` ✅[^followup].

### TLS defaults
1. The default minimum version is TLS 1.2; TLS 1.0 is the lowest the package supports; TLS 1.3 cipher suites are not configurable, and a nil `CipherSuites` means a safe default list that may change over time ✅[^tls-pkg].
2. A default Go 1.27.4 client offered TLS 1.3 and 1.2, 13 cipher suites (10 for TLS 1.2 and the 3 TLS 1.3 suites), and the key exchanges `X25519MLKEM768`, `SecP256r1MLKEM768`, `SecP384r1MLKEM1024`, `X25519`, `CurveP256`, `CurveP384`, `CurveP521`, in that order ✅[^lab] ✅[^rerun].
3. Certificates are verified against `RootCAs`; when it is nil, TLS uses the host's root set ✅[^tls-pkg]. `InsecureSkipVerify` accepts any certificate and any host name, which leaves the connection open to a machine in the middle unless custom verification is added ✅[^tls-pkg].
4. With a `ClientSessionCache`, a second connection resumed the session; without one, neither did ✅[^lab].

### Root certificates in minimal images
On Linux, the host's root set comes from the system's CA bundle. With the bundle removed (as in a `scratch` image), `x509.SystemCertPool()` returned 0 certificates and verification failed; importing `golang.org/x/crypto/x509roots/fallback` embedded 111 roots, verification succeeded, and the binary grew from 4,799,510 to 4,934,068 bytes ✅[^lab]. That package calls `x509.SetFallbackRoots`, so the program works even when the operating system provides no roots ✅[^fallback-pkg].

### FIPS 140-3 mode
1. Go 1.24 introduced the Go Cryptographic Module, the `GOFIPS140` build setting that selects its version, and the `fips140` GODEBUG that turns on FIPS 140-3 mode at run time ✅[^go124].
2. `GODEBUG=fips140=only` makes non-compliant algorithms return an error or panic; the Go documentation describes it as a best-effort mode for testing, assessment and debugging, not for production ✅[^fips-doc].
3. In FIPS 140-3 mode, `crypto/tls` does not negotiate protocol versions, cipher suites, signature algorithms or key exchanges that are not FIPS 140-3 approved ✅[^fips-doc]. In the lab, `fips140=on` dropped `X25519` from the offered key exchanges and the offered cipher suites from 13 to 6 (4 for TLS 1.2 and 2 for TLS 1.3), and the connection still used `X25519MLKEM768` ✅[^lab] ✅[^rerun].

## Worked example
One program, Go 1.27.4, `golang.org/x/crypto` v0.59.0 ✅[^lab]:

```go
block, _ := aes.NewCipher(key)                       // 32-byte key from crypto/rand
aead, _ := cipher.NewGCMWithRandomNonce(block)
sealed := aead.Seal(nil, nil, []byte("transfer 100 EUR to account 42"), ad)
sealed[20] ^= 1                                      // one bit flipped in transit
_, err := aead.Open(nil, nil, sealed, ad)            // err: cipher: message authentication failed

hash := argon2.IDKey(pw, salt, 2, 19*1024, 1, 32)    // OWASP minimum: 19 MiB, t=2, p=1

srv := httptest.NewTLSServer(handler)
resp, _ := srv.Client().Get(srv.URL)
cs := resp.TLS                                       // *tls.ConnectionState
```

| Step | Output |
|---|---|
| Seal a 30-byte message | 58 bytes; `NonceSize()=0`, `Overhead()=28` |
| Seal the same message twice | the first 12 bytes (the nonce) differ: `true` |
| `Open` the original | `"transfer 100 EUR to account 42"`, `err=<nil>` |
| `Open` after flipping one bit | `cipher: message authentication failed` |
| `Open` with other additional data | `cipher: message authentication failed` |
| Store the password | `$argon2id$v=19$m=19456,t=2,p=1$…`, 97 characters; hashing the same password again gave another string (new salt) |
| Verify the right / wrong password | `true` / `false` |
| TLS connection state | `Version: TLS 1.3`, `CipherSuite: TLS_AES_128_GCM_SHA256`, `CurveID: X25519MLKEM768 (0x11ec)`, `DidResume: false` |

✅[^lab]. The same lab sealed two messages with `cipher.NewGCM` and one fixed nonce: XOR-ing the two ciphertexts equalled XOR-ing the two plaintexts, and knowing the first message revealed the second, `"pay 999 EUR to mallo"` ✅[^lab]. That is why the random-nonce constructor is the default choice.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The same nonce used twice with `cipher.NewGCM` | The XOR of the plaintexts leaks; knowing one message gives the other ✅[^lab] | GCM encrypts with a key stream derived from key and nonce |
| More than about 2^32 messages under one key with random 96-bit nonces | Nonce collisions become likely | The package example's own limit ✅[^cipher-pkg]; rotate keys or use XChaCha20-Poly1305 |
| `InsecureSkipVerify: true` with a wrong `ServerName` | `200 OK`: any certificate and host name accepted ✅[^lab] | Verification is off ✅[^tls-pkg] |
| Correct CA pool, wrong `ServerName` | `x509: certificate is valid for example.com, *.example.com, not api.internal.test` ✅[^lab] | Host name checking stays on |
| No CA bundle in the image | `x509: certificate signed by unknown authority` ✅[^lab] | `SystemCertPool` is empty |
| Client limited to TLS 1.0–1.1 against a default server | `tls: protocol version not supported` ✅[^lab] | Default minimum is TLS 1.2 ✅[^tls-pkg] |
| Server sets `CipherSuites` to one AES-256 suite | TLS 1.3 still negotiated `TLS_AES_128_GCM_SHA256`; only TLS 1.2 used the chosen suite ✅[^lab] | TLS 1.3 suites are not configurable ✅[^tls-pkg] |
| Client sets `CurvePreferences` to `MLKEM1024` only, default server | `tls: handshake failure` (`no key exchanges supported by both client and server`) ✅[^lab] | The default server does not offer pure ML-KEM-1024: since Go 1.27 it is used only when listed in `CurvePreferences` ✅[^go127], on both sides ✅[^followup] |
| `GODEBUG=fips140=only` | MD5 and SHA-1 panic; `NewGCM` with own nonces, RSA under 2,048 bits, X25519 and PBKDF2 salts under 128 bits return errors ✅[^lab] | Non-approved algorithms are refused ✅[^fips-doc] |
| SHA-256 of a password | Fast to brute-force | Use a password hash ✅[^owasp-pw] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `NewGCMWithRandomNonce` | No nonce bookkeeping; AES hardware speed | 28 bytes per message; about 2^32 messages per key |
| XChaCha20-Poly1305 | 24-byte random nonces, far more messages per key | `golang.org/x/crypto` dependency; not FIPS approved |
| Argon2id | Memory-hard; OWASP's first choice ✅[^owasp-pw] | Memory per login; `golang.org/x/crypto` dependency |
| PBKDF2 (`crypto/pbkdf2`) | Standard library; FIPS approved | Not memory-hard; needs many iterations |
| Default `tls.Config` | Current versions, suites and post-quantum key exchange, updated with Go | Older peers may fail |
| `x509roots/fallback` | HTTPS works in `scratch` images | +134,558 bytes in the lab binary ✅[^lab]; roots update only with the module |

## Takeaways
- Use `cipher.NewGCMWithRandomNonce` for AES-GCM; never manage GCM nonces by hand. [rule-candidate]
- Store passwords with Argon2id at OWASP's minimum (19 MiB, 2 iterations, 1 thread) or stronger. [rule-candidate]
- Leave `tls.Config` fields at their defaults unless a peer forces a change; never ship `InsecureSkipVerify`. [rule-candidate]
- Put a CA bundle (or `x509roots/fallback`) into minimal images. [rule-candidate]
- Use `GODEBUG=fips140=only` in tests to find non-approved algorithms, not in production.

## Verification status
- Verified: 55 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-11-30 and 2026-12-01, with `golang.org/x/crypto` v0.59.0 and `golang.org/x/crypto/x509roots/fallback` `v0.0.0-20261123192653-4dc4fb521066` from a local module proxy. Programs, scripts and outputs: `research/go/lab-2026-11/security/` (folders mapped in that lab's README.md). [^lab]
- Review re-run, 2026-12-02 — a new program (a TLS server recording each `ClientHelloInfo`, default client, then `GODEBUG=fips140=on`) run in `golang:1.27.4` (digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64) on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, shared machine. Result: default ClientHello 13 suites, 10 of them TLS 1.2, curves `[X25519MLKEM768 SecP256r1MLKEM768 SecP384r1MLKEM1024 X25519 CurveP256 CurveP384 CurveP521]`; with `fips140=on` 6 suites (4 TLS 1.2 ECDHE AES-GCM, `TLS_AES_128_GCM_SHA256`, `TLS_AES_256_GCM_SHA384`), no `X25519`, connection on `X25519MLKEM768`. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- Follow-up run on 2026-12-02 — Windows 11 x64 native, Go 1.27.4 (official `go1.27.4.windows-amd64.zip`, SHA-256 `178ab98950ac69ab25069307dc6ade79f3816e414cce95b4da166a115cde1e7e`, `go version go1.27.4 windows/amd64`), Intel i7-10750H, shared machine. Programs and outputs: `research/_audit/windows-review-2026-12-02/go-followup-lab/` (`n13`, `n14`). (1) `httptest` TLS server and its client, `CurvePreferences` set per case: default and default → TLS 1.3, `X25519MLKEM768`; default server, client `[MLKEM1024]` → `remote error: tls: handshake failure`; server `[MLKEM1024 X25519]`, client `[MLKEM1024]` → TLS 1.3, `MLKEM1024`; server `[MLKEM1024]`, default client → `remote error: tls: handshake failure`; `uint16(tls.MLKEM1024)` = 514. (2) `mldsa.GenerateKey(mldsa.MLDSA65())`, `Sign(nil, msg, nil)` → 3,309-byte signature, `err <nil>`; `mldsa.Verify` → `<nil>`; after flipping one bit of the message → `mldsa: invalid signature`. [^followup]
- [Package crypto/cipher](https://pkg.go.dev/crypto/cipher) — Go team, Go 1.27. Rank 1. Backs: How it works (GCM nonces, `NewGCMWithRandomNonce`); Edge cases. [^cipher-pkg]
- [Package crypto/subtle](https://pkg.go.dev/crypto/subtle) — Go team, Go 1.27. Rank 1. Backs: How it works (`ConstantTimeCompare`). [^subtle-pkg]
- [Package crypto/tls](https://pkg.go.dev/crypto/tls) — Go team, Go 1.27. Rank 1. Backs: How it works (defaults, `RootCAs`, `InsecureSkipVerify`, TLS 1.3 suites); Edge cases. [^tls-pkg]
- [Package argon2](https://pkg.go.dev/golang.org/x/crypto/argon2) — Go team, v0.59.0. Rank 1. Backs: How it works (Argon2id, RFC 9106 options). [^argon2-pkg]
- [Package fallback](https://pkg.go.dev/golang.org/x/crypto/x509roots/fallback) — Go team, living. Rank 1. Backs: How it works (`SetFallbackRoots`). [^fallback-pkg]
- [FIPS 140-3 Compliance](https://go.dev/doc/security/fips140) — Go team, living. Rank 1. Backs: How it works (FIPS mode, `fips140=only`); Edge cases. [^fips-doc]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: Summary; How it works (new crypto packages, `NewGCMWithRandomNonce`, `X25519MLKEM768`, FIPS mechanisms). [^go124]
- [Go 1.26 Release Notes](https://go.dev/doc/go1.26) — Go team, 2026. Rank 1. Backs: How it works (`crypto/hpke`, SecP hybrid key exchanges on by default). [^go126]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: How it works (`MLKEM1024` enabled by adding it to `Config.CurvePreferences`; new `crypto/mldsa` package; ML-DSA signatures in TLS 1.3); Edge cases. [^go127]
- [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) — OWASP, living. Rank 3. Backs: Problem (fast hashes allow many guesses quickly); How it works (password hashing parameters); Edge cases; Trade-offs. [^owasp-pw]

## Related
- `go/standard-library/cryptography-and-tls.md` — the step-by-step how-to: exact calls, TLS server, client and mutual-TLS setups, root sets on Windows and Linux, error messages.
- `go/best-practices/security.md` — the practices, with checks.
- `go/standard-library/random-numbers-and-uuids.md` — `crypto/rand`.
- `go/standard-library/net-http.md` — servers and clients that use TLS.
- `security/jwt-storage-and-revocation-deep-dive.md` — tokens in browser apps.
