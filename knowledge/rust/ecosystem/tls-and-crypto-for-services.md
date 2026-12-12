---
schema: knowledge-doc/v1
type: concept
topic: rust/ecosystem
status: verified
applies-to: ["Rust 1.100.1 (edition 2024), Windows 11 x64 native lab of 2026-12-12 (x86_64-pc-windows-msvc)", "Lab versions, each the latest release on crates.io on 2026-12-12: rustls 0.23.49 (latest stable; 0.24.0-dev.3 is a pre-release), tokio-rustls 0.26.6, rcgen 0.14.12, webpki-roots 1.0.12, rustls-native-certs 0.8.5, aws-lc-rs 1.20.0, ring 0.17.14, argon2 0.6.0, password-hash 0.6.1, subtle 2.6.1, getrandom 0.4.4, rand 0.10.5, jsonwebtoken 12.0.0, secrecy 0.10.3, zeroize 1.9.2, tokio 1.54.2", "Docs only, latest on docs.rs on 2026-12-12: rustls-platform-verifier 0.7.1, reqwest 0.13.5, axum-server 0.9.2"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, ecosystem, security, tls, rustls, tokio-rustls, aws-lc-rs, ring, crypto-provider, alpn, webpki-roots, rustls-native-certs, rustls-platform-verifier, rcgen, argon2, password-hashing, subtle, constant-time, getrandom, rand, jsonwebtoken, jwt, secrecy, zeroize]
ranked-sources: true
---

# TLS, password hashing, tokens and secrets in Rust services

## Summary
**TL;DR:** A Rust service gets TLS from `rustls`, which does the protocol but neither the sockets (`tokio-rustls` adds those) nor the trust roots (you pick a root store or a verifier) ✅[^rustls]. In rustls 0.23.49 `ClientConfig::builder()` is deprecated in favour of `builder_with_provider(...)` ✅[^rustls-client] ✅[^lab]; with both the `aws_lc_rs` and `ring` features on, `builder()` panicked because rustls could not choose a provider ✅[^lab] ✅[^rustls-provider-src]. In the lab a default client and server negotiated TLS 1.3 with `TLS13_AES_256_GCM_SHA384` and the post-quantum hybrid key exchange `X25519MLKEM768`, while the same certificate checked against the Mozilla roots in `webpki-roots` failed with `UnknownIssuer` ✅[^lab]. Around TLS sit four smaller jobs: hash passwords with Argon2id (the `argon2` default, 19 MiB, t=2, p=1, took 52 ms in a release build and 679 ms in a dev build on the lab laptop) ✅[^lab], compare secrets with `subtle`, draw keys from the operating system (`getrandom`, `rand::rngs::SysRng`), and validate JWTs with an allow-list of algorithms plus `aud` and `iss` checks; a server that let the token header choose the algorithm accepted a forged HS256 token signed with its own public key ✅[^lab].
**Versions:** everything in the lab ran with Rust 1.100.1 natively on Windows 11 x64 on 2026-12-12 (`rustls 0.23.49` and the other lab crates in `applies-to`); `rustls-platform-verifier 0.7.1`, `reqwest 0.13.5` and `axum-server 0.9.2` are described from their docs only.
**Use this when:** you add TLS to a Tokio service or client, pick a crypto provider or root store, store passwords, compare tokens, generate keys, validate JWTs, or keep secrets out of logs and memory dumps.
**Not this doc:** keeping passwords out of `Debug` output (`RB-S7`) → `rust/best-practices/untrusted-input-and-secrets.md`; `reqwest` client reuse and its TLS backends → `rust/ecosystem/web-http-and-grpc.md`; where a browser app stores JWTs and how to revoke them → `security/jwt-storage-and-revocation-deep-dive.md`; the same topics in Go → `go/standard-library/crypto-and-tls.md`.

## Problem
Security code in Rust compiles cleanly and fails at run time or, worse, never fails. Typical failures: a service enables a second crypto provider through a dependency's features and the first TLS config panics at start-up; a client trusts `webpki-roots` and cannot reach an internal service signed by a private CA; ALPN lists that do not overlap end the handshake; a password hash is tuned in a release build but runs about 13 times slower in debug tests (lab figure); a JWT check forgets `aud` or lets the token pick its own algorithm; a secret is compared with `==` or logged through `Debug`.

## Mental model
**Analogy:** `rustls` is a sealed envelope service. It seals and opens envelopes (TLS records) but owns no post office (`tokio-rustls` connects it to sockets), no address book of trusted senders (a root store such as `webpki-roots`, or the operating system's verifier), and no locksmith (the `CryptoProvider`, aws-lc-rs or ring, does the actual cryptography). Password hashing is a deliberately slow lock; `subtle` makes the doorman take the same time for every wrong key; a JWT is a signed visitor badge whose signature, issuer, audience and expiry must all be checked before anyone believes it.

**Artifact:** the lab's client and server configs, condensed from `tls-lab/src/bin/tls_handshake.rs` (the lab writes `.unwrap()` where this shows `?`), with the provider chosen once ✅[^lab]:
```rust
rustls::crypto::aws_lc_rs::default_provider().install_default().unwrap();
let provider = rustls::crypto::CryptoProvider::get_default().unwrap().clone();

let mut server = ServerConfig::builder_with_provider(provider.clone())
    .with_safe_default_protocol_versions()?
    .with_no_client_auth()
    .with_single_cert(chain, key)?;
server.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];

let mut client = ClientConfig::builder_with_provider(provider.clone())
    .with_safe_default_protocol_versions()?
    .with_root_certificates(trust_ca.clone())   // RootCertStore holding the CA made by rcgen
    .with_no_client_auth();
client.alpn_protocols = vec![b"http/1.1".to_vec()];
// → TLSv1_3, TLS13_AES_256_GCM_SHA384, ALPN "http/1.1", key exchange (kx) X25519MLKEM768
```

## How it works

### 1. rustls, its crypto provider and protocol versions
1. **What rustls does.** It implements TLS 1.2 and TLS 1.3 for clients and servers, verifies server certificates, and does not make TCP connections, look up DNS names or read files ✅[^rustls]. Certificate verification cannot be turned off in the main API ✅[^rustls].
2. **The provider.** All cryptography goes through a `CryptoProvider`: aws-lc-rs is the default feature, ring is optional, and third-party providers exist ✅[^rustls]. The `tls12` feature is on by default, and `prefer-post-quantum` is obsolete and has no effect ✅[^rustls].
3. **Choosing the process default.** If exactly one of `aws_lc_rs` and `ring` is enabled (and not `custom-provider`), rustls installs that provider on first use; with both, or with `custom-provider`, it finds none and panics with "Could not automatically determine the process-level CryptoProvider from Rustls crate features" ✅[^rustls-provider-src] ✅[^lab]. Applications should call `install_default()` early in `main`; it succeeds at most once per process ✅[^rustls-provider]. Cargo builds a dependency with the union of the features every package in the build asks for ✅[^cargo-features], so a dependency that turns on rustls `ring` is enough to cause the panic (unification across packages, with a lab: `rust/project-structure/cargo-workspaces-features-and-profiles.md`).
4. **Builders.** `ClientConfig::builder()` and `builder_with_protocol_versions()` are deprecated since 0.23.49 in favour of `builder_with_provider()`, which then needs `with_safe_default_protocol_versions()` or `with_protocol_versions(...)` ✅[^rustls-client] ✅[^lab]. `ring::default_provider()` is deprecated since 0.23.48 with the note "no support for post-quantum algorithms" ✅[^rustls-ring] ✅[^lab].
5. **What each provider offered** (lab, rustls 0.23.49) ✅[^lab]:

   | Provider | Cipher suites | Key exchange groups, in preference order |
   |---|---|---|
   | aws-lc-rs 1.20.0 | 3 TLS 1.3 + 6 TLS 1.2 ECDHE suites (AES-256-GCM first) | `X25519MLKEM768`, `secp384r1`, `X25519`, `secp256r1` |
   | ring 0.17.14 | the same 9 suites | `secp384r1`, `X25519`, `secp256r1` |

   A provider lists its cipher suites and key exchange groups in preference order ✅[^rustls-provider].
6. **ALPN** (Application-Layer Protocol Negotiation, the TLS extension that picks HTTP/2 or HTTP/1.1). A client with an empty `alpn_protocols` sends no ALPN extension, the default ✅[^rustls-client]; a server lists its protocols most preferred first and does no ALPN when the list is empty ✅[^rustls-server]. When the lists share nothing, the handshake failed: the client saw `received fatal alert: NoApplicationProtocol` ✅[^lab].

### 2. Trust: root stores and verifiers
rustls needs the application to supply the root certificates it trusts ✅[^rustls]. Three common sources:

| Source | What it is | Lab or docs |
|---|---|---|
| `webpki-roots` 1.0.12 | Mozilla's root set compiled into the binary; suits applications that can always be recompiled and instantly redeployed ✅[^webpki-roots] | 112 trust anchors ✅[^lab] |
| `rustls-native-certs` 0.8.5 | Loads the platform's store into a `RootCertStore`; `SSL_CERT_FILE` replaces it with a PEM file ✅[^native-certs] | 34 certificates from the Windows store, 0 errors ✅[^lab] |
| `rustls-platform-verifier` 0.7.1 | Uses the operating system's verifier on Windows, macOS, iOS and Android, and on Linux the system's certificates with webpki; checks revocation on Windows, macOS and iOS, sometimes on Android, not on Linux; for containerized applications deployed frequently its docs suggest `webpki-roots` instead ✅[^platform-verifier] | docs only |

A private CA (for service-to-service TLS) goes into a `RootCertStore` of its own with `RootCertStore::add` ✅[^lab].

### 3. Wiring TLS into Tokio, axum and reqwest
- **`tokio-rustls`** provides `TlsConnector` (client) and `TlsAcceptor` (server), which turn a `TcpStream` into a `TlsStream`, and re-exports `rustls`; a `TlsStream` behaves like a `BufWriter`, so written data is not guaranteed to reach the socket until a flush ✅[^tokio-rustls] ✅[^lab].
- **`axum-server`** (an HTTP server for axum) has `tls-rustls` (aws-lc-rs), `tls-rustls-ring` and `tls-rustls-no-provider` features; with both providers on it uses aws-lc-rs unless another provider is already installed ✅[^axum-server].
- **`reqwest`**: the default `default-tls` feature enables `rustls` with aws-lc-rs and the `rustls-platform-verifier` dependency; `rustls-no-provider` drops the bundled provider ✅[^reqwest-features]. Client reuse and status handling: `rust/ecosystem/web-http-and-grpc.md`.

### 4. Password hashing with `argon2`
- `Argon2::default()` is Argon2id, version 19, and `hash_password` returns a PHC string ("Password Hashing Competition" format: `$argon2id$v=19$m=…,t=…,p=…$salt$hash`) ✅[^argon2]. In 0.6.0 `hash_password` takes only the password and generates the salt itself: the lab passed no salt and got a PHC string with a 22-character base64 salt ✅[^lab]; the docs' example needs the `getrandom` feature for that ✅[^argon2].
- `verify_password` takes the parameters from the PHC string, not from the `Argon2` instance ✅[^argon2]: an instance built with `m=8, t=1` verified a default-parameter hash ✅[^lab]. A wrong password returned `Err(PasswordInvalid)` ✅[^lab].
- `Params::DEFAULT` is `m_cost = 19456` KiB, `t_cost = 2`, `p_cost = 1`, 32-byte output ✅[^lab] ✅[^argon2-params]. That equals one of the OWASP (Open Worldwide Application Security Project) minimum sets for Argon2id, which lists 46 MiB/t=1, 19 MiB/t=2, 12 MiB/t=3, 9 MiB/t=4 and 7 MiB/t=5 (all p=1) as giving an equal level of defense, and says a hash should take less than one second ✅[^owasp]. RFC 9106 names Argon2id the primary variant and recommends t=1, p=4, 2 GiB, or, with less memory, t=3, p=4, 64 MiB, each with a 128-bit salt ✅[^rfc9106].

### 5. Constant-time comparison and randomness
- **`subtle`**: `ConstantTimeEq::ct_eq` returns a `Choice` (a 0-or-1 value meant for constant-time logic) instead of a `bool`; the crate calls itself a best-effort attempt, because side-channel resistance depends on hardware too ✅[^subtle]. In the lab `ct_eq` returned `true` for the same token and `false` for one changed byte and for a shorter slice ✅[^lab].
- **`getrandom`** 0.4.4: `getrandom::fill(&mut buf)` reads the operating system's source (`ProcessPrng` on Windows 10 and later; on Linux the `getrandom` system call, with a `/dev/urandom` fallback only on some targets) and fails rather than return insecure bytes ✅[^getrandom].
- **`rand`** 0.10.5: `rand::rngs::SysRng` is the `TryRng` interface to the same system source, and the `rngs` module lists no `OsRng` ✅[^rand-sysrng] ✅[^rand-rngs]. `ThreadRng` is a ChaCha12 generator reseeded from `SysRng` every 64 kB, not reseeded on `fork` or virtual-machine snapshot restore; its docs recommend `SysRng` for secrets where snapshots may happen ✅[^rand-threadrng].

### 6. JWT validation with `jsonwebtoken`
1. **Crypto backend.** Version 12 has `aws_lc_rs` and `rust_crypto` features, neither on by default ✅[^jwt-features]; a provider installed with `jsonwebtoken::crypto::CryptoProvider::install_default` wins, otherwise exactly one enabled feature picks its provider, and anything else panics ✅[^jwt-crypto-src].
2. **What `Validation` checks by default.** `exp` is required and validated with 60 s of leeway, `nbf` is not validated, `algorithms` holds the one algorithm passed to `Validation::new`, and `aud` and `iss` start empty with `validate_aud` on ✅[^jwt-validation] ✅[^lab]. With that default a token that carries an `aud` claim was rejected (`InvalidAudience`) until the server named its audience ✅[^lab].
3. **Algorithm checks.** Decoding fails with `InvalidAlgorithm` when the header's `alg` is not in `Validation::algorithms` ✅[^lab]. RFC 8725 (JWT Best Current Practices) requires exactly this: use only the algorithms the caller allows, and use each key with exactly one algorithm; it names `alg: none` and an RS256 token relabelled HS256 with the public key as HMAC secret as real attacks ✅[^rfc8725]. It also requires the `aud` claim, and its check, when one issuer serves several relying parties ✅[^rfc8725].

### 7. Holding secrets: `secrecy` and `zeroize`
- `secrecy::SecretString` printed `SecretBox<str>([REDACTED])` under `{:?}`, and the value is reachable only through `expose_secret()` ✅[^lab] ✅[^secrecy]; `Serialize` stays off unless the type opts in with `SerializableSecret`, and the secret is zeroized on drop ✅[^secrecy].
- `zeroize` writes zeros with volatile writes and optimization barriers so the compiler cannot drop them; `Zeroizing<T>` does it on drop; for a `Vec` it clears the whole capacity and truncates the length to 0 ✅[^zeroize] (lab: `len=0 capacity=4`) ✅[^lab]. It cannot erase copies left by earlier moves or reallocations, and `mlock` and swap are out of its scope ✅[^zeroize].

## Worked example
One run of `cargo +stable run -p tls-lab --bin tls_handshake` (Windows 11 x64, Rust 1.100.1, rustls 0.23.49 with both providers compiled in). It generated a private CA and a `localhost` leaf with rcgen (whose `KeyPair::generate()` made ECDSA P-384 keys), started a `tokio-rustls` server on 127.0.0.1 with ALPN `h2, http/1.1`, tried six client setups, then loaded the operating system's store ✅[^lab]. "kx" is the key exchange group:

| Case | Client setup | Client result | Server side |
|---|---|---|---|
| — | `ClientConfig::builder()` before any `install_default` | panic: "Could not automatically determine the process-level CryptoProvider from Rustls crate features." | — |
| a | aws-lc-rs, trusts the CA, ALPN `http/1.1` | OK: `TLSv1_3`, `TLS13_AES_256_GCM_SHA384`, ALPN `http/1.1`, kx `X25519MLKEM768` | ok |
| b | TLS 1.2 only | OK: `TLSv1_2`, `TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384`, no ALPN, kx `secp384r1` | ok |
| c | only `webpki-roots` (112 anchors) | `invalid peer certificate: UnknownIssuer` | `received fatal alert: UnknownCA` |
| d | trusts the CA, server name `api.example.com` | `certificate not valid for name "api.example.com"; certificate is only valid for DnsName("localhost")` | `received fatal alert: BadCertificate` |
| e | ALPN `h3` only | `received fatal alert: NoApplicationProtocol` | `peer doesn't support any known protocol` |
| f | ring provider via `builder_with_provider` | OK: `TLSv1_3`, `TLS13_AES_256_GCM_SHA384`, kx `secp384r1` | ok |
| g | `rustls-native-certs` | 34 roots added from the Windows store | — |

The companion runs, same date and toolchain ✅[^lab]:

| `jwt_demo` case (HS256 unless noted; Validation: `aud=orders-api`, `iss=https://auth.example`) | Result |
|---|---|
| valid token | `OK` |
| `exp` 30 s ago | `OK` (inside the 60 s leeway) |
| `exp` 120 s ago; or 30 s ago with `leeway = 0` | `ExpiredSignature` |
| `aud=billing-api` | `InvalidAudience` |
| token has `aud`, Validation sets no audience | `InvalidAudience` |
| `iss=https://evil.example` | `InvalidIssuer` |
| no `exp` claim | `MissingRequiredClaim("exp")` |
| one character appended to the signature | `InvalidSignature` |
| header `{"alg":"none"}`, empty signature | `Json(... unknown variant `none` ...)` |
| HS256 token signed with the server's ES256 public key PEM, server validates ES256 | `InvalidAlgorithm` |
| the same, Validation allows ES256 and HS256 | `InvalidKeyFormat` |
| the same, server takes `alg` from `decode_header` and builds an HMAC key from its public key | `OK` (forgery accepted) |

| `crypto_demo` Argon2id hash time, median of 7 | release | dev | dev with `--config 'profile.dev.package.argon2.opt-level=3'` |
|---|---|---|---|
| 19 MiB, t=2, p=1 (crate default) | 51.8 ms | 679.2 ms | 52.1 ms |
| 46 MiB, t=1, p=1 | 53.0 ms | 718.6 ms | 77.0 ms |
| 64 MiB, t=3, p=4 | 189.3 ms | 3,109.6 ms | 233.5 ms |

The timings come from a laptop (Intel Core i7-10750H) with no load control, so read them as magnitudes, not benchmarks.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A dependency enables rustls `ring` while you use the default `aws_lc_rs` | `ClientConfig::builder()` panics at the first TLS config ✅[^lab] | With two providers, `from_crate_features` returns none ✅[^rustls-provider-src]; call `install_default()` in `main` ✅[^rustls-provider] |
| The `CryptoProvider` docs still tell libraries to use `ClientConfig::builder()` | That method is deprecated in the same release ✅[^rustls-provider-src] ✅[^rustls-client] | Follow the deprecation note: use `builder_with_provider` |
| TLS 1.2-only client against a default server | Negotiated TLS 1.2 with an ECDHE-ECDSA suite ✅[^lab] | `tls12` is a default feature ✅[^rustls]; build TLS 1.3-only with `with_protocol_versions` if 1.2 must be refused |
| ring provider client | No post-quantum group: `secp384r1` was used ✅[^lab] | ring's provider has no ML-KEM group ✅[^lab] and is deprecated for that reason ✅[^rustls-ring] |
| Private CA, client uses `webpki-roots` | `UnknownIssuer` ✅[^lab] | Mozilla's set does not contain your CA ✅[^webpki-roots] |
| Release-tuned Argon2 in debug tests | 13× slower (679 ms vs 52 ms) ✅[^lab] | The `dev` profile uses `opt-level = 0` ✅[^cargo-profiles]; a per-package `opt-level = 3` override brought it to 52 ms ✅[^lab] |
| `alg: none` token | Rejected while parsing the header ✅[^lab] | `jsonwebtoken`'s `Algorithm` enum has no `none` variant ✅[^lab] |
| `Vec<u8>` secret that grew by reallocation | Old buffers may still hold copies ✅[^zeroize] | Size secret buffers once, then wrap them in `Zeroizing` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| aws-lc-rs provider (default) | Post-quantum hybrid `X25519MLKEM768` offered first ✅[^lab]; FIPS feature available ✅[^rustls] | C library build; the rustls docs say it needs extra build tools such as cmake ✅[^rustls], although aws-lc-sys 0.48.0 built on the Windows lab with neither cmake nor nasm on `PATH` ✅[^lab] |
| ring provider | The same 9 cipher suites ✅[^lab] | Deprecated in rustls 0.23.48 ✅[^rustls-ring], no post-quantum groups ✅[^lab] |
| `webpki-roots` | Same roots everywhere, no OS dependency ✅[^webpki-roots] | Updates only by rebuilding; no private CAs ✅[^webpki-roots] |
| `rustls-platform-verifier` | The OS verifier, with revocation checks on Windows and Apple platforms ✅[^platform-verifier] | Behaviour differs per OS; no revocation on Linux ✅[^platform-verifier] |
| Argon2id 46 MiB, t=1 vs 19 MiB, t=2 | Equivalent defence per OWASP ✅[^owasp] | More memory per login vs more CPU per login ✅[^owasp] |
| HS256 JWT | One secret both signs and verifies | A weak secret can be brute-forced offline ✅[^rfc8725] |
| ES256/RS256 JWT | The lab's verifier held only the public key PEM ✅[^lab] | A public key reused as an HMAC secret forges tokens unless the algorithm list is fixed ✅[^lab] ✅[^rfc8725] |

## Takeaways
- Call `rustls::crypto::<provider>::default_provider().install_default()` at the top of `main` and build configs with `builder_with_provider` ✅[^rustls-provider] ✅[^rustls-client]. [rule-candidate]
- Pin the root source on purpose: a private CA in its own `RootCertStore` for internal services, `webpki-roots` or the platform verifier for public endpoints ✅[^lab] ✅[^platform-verifier].
- Hash passwords with `argon2` defaults (Argon2id, 19 MiB, t=2) or a stronger OWASP set, and set `[profile.dev.package.argon2] opt-level = 3` so tests do not crawl ✅[^owasp] ✅[^lab]. [rule-candidate]
- Validate JWTs with a fixed algorithm list chosen by the server, set `aud` and `iss`, and never derive the key or algorithm from the token header ✅[^rfc8725] ✅[^lab]. [rule-candidate]
- Compare secrets with `subtle::ConstantTimeEq`, draw keys from `getrandom` or `SysRng`, and wrap secrets in `secrecy`/`Zeroizing` ✅[^subtle] ✅[^rand-threadrng] ✅[^secrecy].

## Verification status
- Verified: 115 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `tls-lab/src/bin/tls_handshake.rs`, `jwt_demo.rs` and `crypto_demo.rs` with `out/tls_handshake.txt`, `out/jwt_demo.txt`, `out/crypto_demo_release.txt`, `out/crypto_demo_dev.txt`, `out/crypto_demo_dev_argon2_opt3.txt` and `out/versions.txt`, run on 2026-12-12 natively on Windows 11 x64 with Rust 1.100.1. Programs, lock file and outputs: [`research/rust/rust-testing-deploy-tls-2026-12-12/`](../../../research/rust/rust-testing-deploy-tls-2026-12-12/README.md). [^lab]
- [rustls](https://docs.rs/rustls/0.23.49/rustls/) — docs.rs (0.23.49, the lab version and the latest stable on 2026-12-12), living. Rank 1. Backs: Summary, How it works §1–§2, Edge cases, Trade-offs (protocols, features, providers, no root store, no I/O). [^rustls]
- [Struct `CryptoProvider`](https://docs.rs/rustls/0.23.49/rustls/crypto/struct.CryptoProvider.html) — docs.rs (rustls 0.23.49), living. Rank 1. Backs: How it works §1, Edge cases, Takeaways (`install_default` once, early in `main`; preference order). [^rustls-provider]
- [rustls `crypto/mod.rs` source](https://docs.rs/rustls/0.23.49/src/rustls/crypto/mod.rs.html) — docs.rs (rustls 0.23.49), living. Rank 1. Backs: Summary, How it works §1, Edge cases (`from_crate_features`, the panic message, the doc comment on `builder()`). [^rustls-provider-src]
- [Struct `ClientConfig`](https://docs.rs/rustls/0.23.49/rustls/client/struct.ClientConfig.html) — docs.rs (rustls 0.23.49), living. Rank 1. Backs: Summary, How it works §1, Edge cases, Takeaways (deprecated builders, `builder_with_provider`, `alpn_protocols`). [^rustls-client]
- [Struct `ServerConfig`](https://docs.rs/rustls/0.23.49/rustls/server/struct.ServerConfig.html) — docs.rs (rustls 0.23.49), living. Rank 1. Backs: How it works §1 (server ALPN order, empty list). [^rustls-server]
- [Function `rustls::crypto::ring::default_provider`](https://docs.rs/rustls/0.23.49/rustls/crypto/ring/fn.default_provider.html) — docs.rs (rustls 0.23.49), living. Rank 1. Backs: How it works §1, Edge cases, Trade-offs (deprecated since 0.23.48, no post-quantum support). [^rustls-ring]
- [tokio-rustls](https://docs.rs/tokio-rustls/0.26.6/tokio_rustls/) — docs.rs (0.26.6, latest on 2026-12-12), living. Rank 1. Backs: How it works §3. [^tokio-rustls]
- [webpki-roots](https://docs.rs/webpki-roots/1.0.12/webpki_roots/) — docs.rs (1.0.12, latest on 2026-12-12), living. Rank 1. Backs: How it works §2, Edge cases, Trade-offs. [^webpki-roots]
- [rustls-native-certs](https://docs.rs/rustls-native-certs/0.8.5/rustls_native_certs/) — docs.rs (0.8.5, latest on 2026-12-12), living. Rank 1. Backs: How it works §2 (`load_native_certs`, `SSL_CERT_FILE`). [^native-certs]
- [rustls-platform-verifier](https://docs.rs/rustls-platform-verifier/0.7.1/rustls_platform_verifier/) — docs.rs (0.7.1, latest on 2026-12-12), living. Rank 1. Backs: How it works §2, Trade-offs, Takeaways. [^platform-verifier]
- [reqwest feature flags](https://docs.rs/crate/reqwest/0.13.5/features) — docs.rs (0.13.5, latest on 2026-12-12), living. Rank 1. Backs: How it works §3 (`default-tls`, `rustls`, `rustls-no-provider`). [^reqwest-features]
- [axum-server](https://docs.rs/axum-server/0.9.2/axum_server/) — docs.rs (0.9.2, latest on 2026-12-12), living. Rank 1. Backs: How it works §3 (TLS features and provider choice). [^axum-server]
- [argon2](https://docs.rs/argon2/0.6.0/argon2/) — docs.rs (0.6.0, latest on 2026-12-12), living. Rank 1. Backs: How it works §4 (Argon2id default, PHC string, salt generation, verify uses the hash's parameters). [^argon2]
- [Struct `argon2::Params`](https://docs.rs/argon2/0.6.0/argon2/struct.Params.html) — docs.rs (argon2 0.6.0), living. Rank 1. Backs: How it works §4 (default t, p and output length; ranges). [^argon2-params]
- [RFC 9106: Argon2 Memory-Hard Function for Password Hashing and Proof-of-Work Applications](https://www.rfc-editor.org/rfc/rfc9106) — IRTF CFRG, 2021. Rank 1. Backs: How it works §4 (Argon2id primary; the two recommended parameter sets). [^rfc9106]
- [RFC 8725: JSON Web Token Best Current Practices](https://www.rfc-editor.org/rfc/rfc8725) — IETF, 2020. Rank 1. Backs: How it works §6, Trade-offs, Takeaways (algorithm verification, `none`, key confusion, audience). [^rfc8725]
- [subtle](https://docs.rs/subtle/2.6.1/subtle/) — docs.rs (2.6.1, latest on 2026-12-12), living. Rank 1. Backs: How it works §5, Edge cases, Takeaways (`Choice`, `ConstantTimeEq`, best effort). [^subtle]
- [getrandom](https://docs.rs/getrandom/0.4.4/getrandom/) — docs.rs (0.4.4, latest on 2026-12-12), living. Rank 1. Backs: How it works §5 (sources per OS, failure policy). [^getrandom]
- [Struct `rand::rngs::SysRng`](https://docs.rs/rand/0.10.5/rand/rngs/struct.SysRng.html) — docs.rs (rand 0.10.5, latest on 2026-12-12), living. Rank 1. Backs: How it works §5. [^rand-sysrng]
- [Module `rand::rngs`](https://docs.rs/rand/0.10.5/rand/rngs/index.html) — docs.rs (rand 0.10.5), living. Rank 1. Backs: How it works §5 (the generators listed). [^rand-rngs]
- [Struct `rand::rngs::ThreadRng`](https://docs.rs/rand/0.10.5/rand/rngs/struct.ThreadRng.html) — docs.rs (rand 0.10.5), living. Rank 1. Backs: How it works §5, Takeaways (ChaCha12, reseeding, fork and snapshot caveat). [^rand-threadrng]
- [Struct `jsonwebtoken::Validation`](https://docs.rs/jsonwebtoken/12.0.0/jsonwebtoken/struct.Validation.html) — docs.rs (jsonwebtoken 12.0.0, latest on 2026-12-12), living. Rank 1. Backs: How it works §6 (defaults). [^jwt-validation]
- [jsonwebtoken `crypto/mod.rs` source](https://docs.rs/jsonwebtoken/12.0.0/src/jsonwebtoken/crypto/mod.rs.html) — docs.rs (jsonwebtoken 12.0.0), living. Rank 1. Backs: How it works §6 (provider selection and panic). [^jwt-crypto-src]
- [jsonwebtoken feature flags](https://docs.rs/crate/jsonwebtoken/12.0.0/features) — docs.rs (jsonwebtoken 12.0.0), living. Rank 1. Backs: How it works §6 (`aws_lc_rs`, `rust_crypto`). [^jwt-features]
- [secrecy](https://docs.rs/secrecy/0.10.3/secrecy/) — docs.rs (0.10.3, latest on 2026-12-12), living. Rank 1. Backs: How it works §7, Takeaways. [^secrecy]
- [zeroize](https://docs.rs/zeroize/1.9.2/zeroize/) — docs.rs (1.9.2, latest on 2026-12-12), living. Rank 1. Backs: How it works §7, Edge cases (volatile writes, `Vec` capacity, limits). [^zeroize]
- [Features](https://doc.rust-lang.org/cargo/reference/features.html) — The Cargo Book, living. Rank 1. Backs: How it works §1 (feature unification). [^cargo-features]
- [Profiles](https://doc.rust-lang.org/cargo/reference/profiles.html) — The Cargo Book, living. Rank 1. Backs: Edge cases (`dev` is `opt-level = 0`). [^cargo-profiles]
- [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) — OWASP Cheat Sheet Series, living. Rank 3. Backs: How it works §4, Trade-offs, Takeaways (Argon2id minimum sets, under one second). [^owasp]

## Related
- `rust/best-practices/untrusted-input-and-secrets.md` — `RB-S7`, a redacting `Debug` wrapper, and limits on hostile input.
- [web-http-and-grpc.md](web-http-and-grpc.md) — `reqwest` client reuse, `axum` and `tonic`.
- `security/jwt-storage-and-revocation-deep-dive.md` — where browser apps keep JWTs and how to revoke them.
- `go/standard-library/crypto-and-tls.md` — the same jobs in Go's standard library.
- `rust/project-structure/release-builds-and-deployment.md` — profiles and static builds for the service binary.
