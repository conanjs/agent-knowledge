---
schema: knowledge-doc/v1
type: how-to
topic: go/standard-library
status: verified
applies-to: ["Go 1.27.4 (go line 1.27.4), lab of 2026-12-03: Windows 11 x64 native (Smart App Control off) and the golang:1.27.4 image (index digest sha256:6c84d962…bd5, linux/amd64)", "cipher.NewGCMWithRandomNonce, crypto/hkdf, crypto/pbkdf2, crypto/mlkem, X25519MLKEM768 on by default: Go ≥ 1.24", "ConnectionState.CurveID, ecdsa PublicKey.Bytes: Go ≥ 1.25", "key generation and ECDSA signing ignore the caller's reader, testing/cryptotest, SecP256r1MLKEM768 and SecP384r1MLKEM1024 on by default: Go ≥ 1.26", "SSL_CERT_FILE and SSL_CERT_DIR bypass the Windows and macOS verifier, explicit hybrid CurvePreferences despite tlsmlkem=0, tls10server and four other GODEBUG settings removed, ConnectionState.LocalCertificate: Go ≥ 1.27", "standard library only; Argon2id, bcrypt and scrypt need golang.org/x/crypto"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [go, golang, crypto, crypto-rand, aes-gcm, nonce, hmac, constant-time, ed25519, ecdsa, ecdh, hkdf, ml-kem, pbkdf2, tls, mtls, x509, root-certificates, windows, post-quantum, godebug]
ranked-sources: true
---

# Use Go's crypto packages and configure TLS

## Summary
**TL;DR:** Draw every secret from `crypto/rand`, encrypt with `cipher.NewGCMWithRandomNonce`, check MACs with `hmac.Equal` on decoded bytes, sign with Ed25519 or ECDSA, agree on keys with `crypto/ecdh` or `crypto/mlkem` plus HKDF, and store passwords with a password hash. For TLS, give the server its certificate, give the client the CA (certificate authority) that issued it through `RootCAs`, and leave versions, suites and key exchanges at their defaults: in Go 1.27.4 that gave TLS 1.3 with the post-quantum hybrid `X25519MLKEM768` on Windows and on Linux ✅[^win] ✅[^linux]. The platform matters for root certificates: a nil `RootCAs` meant the Windows certificate store on Windows and the image's CA bundle on Linux ✅[^verify-src] ✅[^win] ✅[^linux], and since Go 1.27 setting `SSL_CERT_FILE` on Windows replaced the store with that file ✅[^win] ✅[^go127].
**Use this when:** you write Go code that creates tokens or keys, encrypts or signs data, checks webhook signatures, stores passwords, or sets up a TLS server, client or mutual TLS, and want the exact calls, the checks that prove they work, and what each error message means.
**Not this doc:** why each primitive works, the job-to-package map, Argon2id parameters, ML-DSA and FIPS 140-3 mode → `go/standard-library/crypto-and-tls.md`; the same practices as a review catalog with search checks → `go/best-practices/security.md`; `math/rand` versus `crypto/rand` in depth → `go/standard-library/random-numbers-and-uuids.md`; HTTP servers and clients → `go/standard-library/net-http.md`.

## Goal & prerequisites
**End state:** a program whose secrets come from `crypto/rand`, whose encryption, MACs, signatures, key agreement and password storage use the calls below, and whose TLS connections report TLS 1.3, a verified certificate chain and `X25519MLKEM768` in `ConnectionState`, on Windows and on Linux.

**Needs:**
- Go 1.27 for every step as written; the `applies-to` line gives the release that added each feature.
- The standard library only. Argon2id, bcrypt and scrypt are in `golang.org/x/crypto` (`go/best-practices/security.md`, `GB-X2`).
- For TLS: a server certificate and key in PEM files, and the PEM certificate of the CA that issued it. The lab builds its own with `crypto/x509` (`research/go/crypto-tls-lab/pki.go`).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| AEAD (authenticated encryption with associated data) | Encryption that also detects any change to the ciphertext | A locked envelope with a tamper seal |
| Nonce | A value used once per message under one key | A ticket number that must never be issued twice |
| MAC, HMAC | A tag only a holder of the key can compute; HMAC builds it from a hash | A wax seal made with a private stamp |
| Key exchange, KEM (key encapsulation mechanism) | Two parties end up with the same secret without sending it | Two people mixing paint so an onlooker cannot unmix it |
| HKDF | Turns one shared secret into separate keys, one per purpose | Cutting one master key blank into differently shaped keys |
| Root CA, root set | The certificates a client trusts to vouch for servers | The list of passport offices a border guard accepts |
| Platform verifier | The operating system's own certificate checker (on Windows, the certificate-chain API over the Windows certificate store) | Asking the local registry office instead of checking the stamp yourself |
| Public-key pin | Accepting only one known server key, on top of normal checks | Knowing the courier's face as well as checking the badge |
| mTLS (mutual TLS) | The server checks a client certificate too | Both sides show an identity card |

## Steps
1. **Draw every secret from `crypto/rand`.**
   ```go
   token := rand.Text()     // crypto/rand: session tokens, API keys, reset codes
   key := make([]byte, 32)
   rand.Read(key)           // AES-256 or HMAC key
   ```
   - `Text` returns base32 text with at least 128 bits of randomness, and `Read` fills the slice and never returns an error; it crashes the program if the source fails ✅[^rand-pkg]. In the lab `Text` gave 26 characters, all in the base32 alphabet, and two calls differed ✅[^win] ✅[^linux].
   - A "token" from `math/rand/v2` is a replay: `rand.New(rand.NewPCG(1764720000, 0))` gave the 16 bytes `e00ea5dfe2cfcc80d5432abc8c0965e7` in every run on both platforms, so anyone who guesses the seed has the token ✅[^win] ✅[^linux]. Why: `go/standard-library/random-numbers-and-uuids.md`.
   - The source depends on the platform: `getrandom(2)` on Linux and the `ProcessPrng` API on Windows ✅[^rand-pkg]. The Windows binary contained `internal/syscall/windows.ProcessPrng` and `runtime._ProcessPrng` ✅[^win]; in the container, `Text` and `Read` still worked after `/dev/urandom` and `/dev/random` were deleted ✅[^linux]. On Linux 6.11 and later, `getrandom` is called through the vDSO (virtual dynamic shared object, kernel code mapped into the process) ✅[^go124]; the container's kernel was 6.18 ✅[^linux].
   - Do not pass your own reader to make keys reproducible. Since Go 1.26 the key generators of `ecdh`, `ecdsa` and `rsa`, ECDSA signing and `crypto/rand.Prime` ignore their reader argument (`GODEBUG=cryptocustomrand=1` restores the old behaviour) ✅[^go126]: `ecdh.X25519().GenerateKey` with a reader of zeros gave two different keys, and the same keys with `cryptocustomrand=1` ✅[^win] ✅[^linux]. `ed25519.GenerateKey` is the exception: only a nil reader is replaced, and the key is read from the reader you pass ✅[^ed25519-pkg]; a reader of zeros gave the same key twice ✅[^win] ✅[^linux]. Pass `nil`.
   - In tests, use `cryptotest.SetGlobalRandom(t, seed)`, new in Go 1.26 ✅[^go126]: it makes `crypto/rand` and the key generators deterministic for that test, and cannot be used in parallel tests ✅[^cryptotest-pkg]. With seed 1 twice, the X25519 key and the `Read` bytes repeated; with seed 2 they differed ✅[^win] ✅[^linux].

2. **Encrypt with `cipher.NewGCMWithRandomNonce`.**
   ```go
   block, err := aes.NewCipher(key)                 // 32-byte key: AES-256
   aead, err := cipher.NewGCMWithRandomNonce(block)
   sealed := aead.Seal(nil, nil, plaintext, ad)     // nonce generated and prepended
   plain, err := aead.Open(nil, nil, sealed, ad)    // same ad (associated data) or it fails
   ```
   - The AEAD generates a random 96-bit nonce in `Seal` and reads it back in `Open`; `NonceSize()` is 0 and `Overhead()` 28; one key must not encrypt more than 2^32 messages ✅[^cipher-pkg]. A 30-byte message sealed to 58 bytes, two seals began with different nonces, and one flipped bit made `Open` return `cipher: message authentication failed` ✅[^win] ✅[^linux].
   - Only when a protocol fixes the nonce, use `cipher.NewGCM` and give each message under one key its own 12-byte nonce. An 8-byte nonce panicked with `crypto/cipher: incorrect nonce length given to GCM`, and one nonce used for two 30-byte messages gave `c1 XOR c2 == p1 XOR p2: true`, so knowing the first message revealed the second, `"pay 999 EUR to mallo, ref 6666"` ✅[^win] ✅[^linux]. Why that happens: `go/standard-library/crypto-and-tls.md`.
   - Do not use CFB or OFB: they are deprecated since Go 1.24 because they are not authenticated ✅[^go124].

3. **Authenticate messages with HMAC and compare with `hmac.Equal` on bytes.**
   ```go
   func tag(key, msg []byte) []byte {
   	m := hmac.New(sha256.New, key)
   	m.Write(msg)
   	return m.Sum(nil)
   }

   func validTag(key, msg []byte, receivedHex string) bool {
   	got, err := hex.DecodeString(receivedHex)            // compare bytes, not hex text
   	return err == nil && hmac.Equal(got, tag(key, msg))
   }
   ```
   - This is the shape of the `crypto/hmac` package example, which tells receivers to compare with `Equal` to avoid timing side channels ✅[^hmac-pkg]. `subtle.ConstantTimeCompare` takes time that depends on the lengths, not the contents ✅[^subtle-pkg].
   - For correctness the three comparisons agree. On eight cases (the same tag; first or last byte flipped; first 16 bytes only; one byte longer; empty; another key; another message), `hmac.Equal`, `bytes.Equal` and `subtle.ConstantTimeCompare` gave the same answer every time: equal only for the same tag ✅[^win] ✅[^linux]. The difference between them is timing, which the lab did not measure.
   - A correct tag sent as upper-case hex was rejected when the hex strings were compared and accepted after `hex.DecodeString` ✅[^win] ✅[^linux].
   - Two empty values compare equal: `hmac.Equal(nil, []byte{})` was `true` and `subtle.ConstantTimeCompare` returned 1 ✅[^win] ✅[^linux]. When the expected value comes from storage (a token lookup that returns an empty value for an unknown user), reject an empty expected value before comparing.

4. **Sign with Ed25519, or ECDSA P-256 where a peer requires it.**
   ```go
   pub, priv, err := ed25519.GenerateKey(nil)       // nil: secure source
   sig := ed25519.Sign(priv, msg)
   ok := ed25519.Verify(pub, msg, sig)

   k, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
   d := sha256.Sum256(msg)                          // ECDSA signs a hash, not the message
   der, err := ecdsa.SignASN1(rand.Reader, k, d[:])
   ok = ecdsa.VerifyASN1(&k.PublicKey, d[:], der)
   ```
   - Ed25519: 32-byte public key, 64-byte private key, 64-byte signature; the same message gave the same signature twice; one changed byte made `Verify` return `false` ✅[^win] ✅[^linux]. Its private-key operations are constant-time ✅[^ed25519-pkg].
   - ECDSA: `SignASN1` signs a hash and returns an ASN.1 signature ✅[^ecdsa-pkg]; the lab's were 71 or 72 bytes, two signatures of one digest differed, both verified, and a signature did not verify for another digest ✅[^win] ✅[^linux]. Signatures are randomized, with entropy mixed with the key and the message ✅[^ecdsa-pkg].
   - Since Go 1.26 `SignASN1` ignores its reader unless `GODEBUG=cryptocustomrand=1` ✅[^ecdsa-pkg]: with a reader of zeros, two signatures differed; with `cryptocustomrand=1` they were identical ✅[^win].
   - `PublicKey.Bytes` (Go 1.25) encodes the public key without `crypto/elliptic` ✅[^go125]; for P-256 it gave 65 bytes starting with `0x04` ✅[^win] ✅[^linux]. Post-quantum signatures (`crypto/mldsa`): `go/standard-library/crypto-and-tls.md`.

5. **Agree on a key with `crypto/ecdh` or ML-KEM, then derive keys with HKDF.**
   ```go
   priv, err := ecdh.X25519().GenerateKey(rand.Reader)
   // send priv.PublicKey().Bytes() (32 bytes); receive peerBytes
   peer, err := ecdh.X25519().NewPublicKey(peerBytes)
   shared, err := priv.ECDH(peer)                   // check err: hostile keys fail here
   encKey, err := hkdf.Key(sha256.New, shared, nil, "myapp v1 message key", 32)
   ```
   - Both sides got the same 32-byte secret with X25519 and with P-256 (65-byte public keys) ✅[^win] ✅[^linux]. `crypto/hkdf`, new in Go 1.24 ✅[^go124], gave both sides the same 32-byte key, a different `info` label gave a different key, and a message sealed with one side's key opened with the other's ✅[^win] ✅[^linux].
   - Check every error. For X25519, `NewPublicKey` only checks the length ✅[^ecdh-pkg]: 32 zero bytes were accepted, and `ECDH` then failed with `crypto/ecdh: bad X25519 remote ECDH input: low order point`. P-256 rejected an invalid point at once (`P256 point not on curve`), and mixing curves gave `crypto/ecdh: private key and public key curves do not match` ✅[^win] ✅[^linux].
   - For a post-quantum exchange, use ML-KEM-768, the parameter set most applications should use ✅[^mlkem-pkg]:
     ```go
     dk, err := mlkem.GenerateKey768()               // receiver
     ek := dk.EncapsulationKey()                     // send ek.Bytes() (1,184 bytes)
     senderKey, ct := ek.Encapsulate()               // sender keeps senderKey, sends ct (1,088 bytes)
     receiverKey, err := dk.Decapsulate(ct)          // receiver: the same 32 bytes
     ```
     Both keys matched ✅[^win] ✅[^linux]. A ciphertext of the right length that was changed returns no error but a different key, by design (FIPS 203); only a wrong length is an error ✅[^mlkem-pkg]. In the lab one flipped bit gave `err=<nil>` and a different key, and a 1,000-byte ciphertext gave `mlkem: invalid ciphertext length` ✅[^win] ✅[^linux]. So use the key with an AEAD: after the flipped bit, the receiver's `Open` of a message the sender sealed with its key failed with `cipher: message authentication failed` ✅[^win] ✅[^linux].

6. **Store passwords with a password hash.** Use Argon2id at the parameters in `go/best-practices/security.md` (`GB-X2`). With the standard library only, or where FIPS 140 validation is required, use PBKDF2: OWASP recommends 600,000 iterations of PBKDF2-HMAC-SHA256 and prefers PBKDF2 when FIPS-140 validated implementations are required ✅[^owasp-pw].
   ```go
   salt := make([]byte, 16)
   rand.Read(salt)
   dk, err := pbkdf2.Key(sha256.New, password, salt, 600_000, 32)
   // store "pbkdf2-sha256$600000$<base64 salt>$<base64 dk>"; to verify, recompute and use subtle.ConstantTimeCompare
   ```
   - `crypto/pbkdf2` arrived in Go 1.24 ✅[^go124]; its documentation asks for a good random salt of at least 8 bytes ✅[^pbkdf2-pkg]. The right password verified and a wrong one did not, the same password with a new salt gave another key, and a key length of 0 returned `pbkdf2: keyLength must be larger than 0` ✅[^win] ✅[^linux].

7. **Configure the TLS server: a certificate, and a minimum version only if you need one.**
   ```go
   cert, err := tls.LoadX509KeyPair("server.pem", "server-key.pem")
   cfg := &tls.Config{
   	Certificates: []tls.Certificate{cert},
   	MinVersion:   tls.VersionTLS13, // only when every client speaks TLS 1.3; the default minimum is TLS 1.2
   }
   ln, err := tls.Listen("tcp", ":8443", cfg)
   ```
   - Leave `CipherSuites` and `CurvePreferences` nil: a nil `CipherSuites` is a safe default list, TLS 1.3 suites are not configurable, and the default minimum is TLS 1.2 ✅[^tls-pkg]. HTTP servers: `go/standard-library/net-http.md`.
   - Results, client trusting the lab CA, same on both platforms ✅[^win] ✅[^linux]:

     | Server | Client | Result |
     |---|---|---|
     | default | default | TLS 1.3, `TLS_AES_128_GCM_SHA256`, `X25519MLKEM768` (0x11ec) |
     | `MinVersion: TLS13` | `MaxVersion: TLS12` | client `remote error: tls: protocol version not supported`; server `tls: client offered only unsupported versions: [303]` |
     | `MinVersion: TLS13` | default | TLS 1.3, `X25519MLKEM768` |
     | default | `MaxVersion: TLS12` | TLS 1.2, `TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256`, `X25519`: no hybrid key exchange |
     | default | TLS 1.0 to 1.1 only | client `protocol version not supported`; server `unsupported versions: [302 301]` |

   - Go 1.27 removed the `tls10server`, `tlsrsakex`, `tls3des`, `tlsunsafeekm` and `x509keypairleaf` settings ✅[^go127], announced in the Go 1.26 notes ✅[^go126]. A removed setting set to its old value stops the program at start-up ✅[^godebugs-src] ✅[^proc-src]: with `GODEBUG=tls10server=1` the lab printed `fatal error: removed GODEBUG "tls10server" set to old value "1" in environment (https://go.dev/doc/godebug#go-127)` and exited with status 2 ✅[^win] ✅[^linux].

8. **Configure the TLS client: trust the issuing CA, name the server, never skip verification.**
   ```go
   caPEM, err := os.ReadFile("internal-ca.pem")
   roots := x509.NewCertPool()
   roots.AppendCertsFromPEM(caPEM)
   cfg := &tls.Config{RootCAs: roots, ServerName: "api.internal.example"}
   conn, err := tls.Dial("tcp", "api.internal.example:8443", cfg)
   ```
   - `RootCAs` sets the roots for server certificates, and nil means the host's root set ✅[^tls-pkg]; `ServerName` is checked against the certificate unless `InsecureSkipVerify` is set ✅[^tls-pkg].
   - `InsecureSkipVerify` accepts any certificate and any host name, so a machine in the middle can read the connection; the documentation allows it only for testing or together with `VerifyConnection` or `VerifyPeerCertificate` ✅[^tls-pkg]. `VerifyConnection` runs after normal verification, for every connection, whatever `InsecureSkipVerify` says ✅[^tls-pkg]. The package's `VerifyConnection` example replaces normal verification by setting `InsecureSkipVerify` and calling `Verify` with the roots, the peer's intermediates and `ServerName`; `VerifiedChains` is then nil ✅[^tls-pkg].
   - Results, server certificate for `localhost` and `127.0.0.1` from the lab CA unless marked, same on both platforms ✅[^win] ✅[^linux]:

     | Client configuration | Client result | Server result |
     |---|---|---|
     | `RootCAs` lab CA, `ServerName` `localhost` | TLS 1.3, 1 verified chain | ok |
     | `RootCAs` nil (host roots) | `tls: failed to verify certificate: x509: certificate signed by unknown authority` | `remote error: tls: bad certificate` |
     | lab CA, `ServerName` `wrong.example.test` | `tls: failed to verify certificate: x509: certificate is valid for localhost, not wrong.example.test` | `remote error: tls: bad certificate` |
     | `InsecureSkipVerify`, `ServerName` `wrong.example.test` | ok, 0 verified chains | ok |
     | lab CA; server shows an attacker CA's certificate for `localhost` | `x509: certificate signed by unknown authority` | `remote error: tls: bad certificate` |
     | `InsecureSkipVerify`; attacker's certificate | **ok**: the attacker is accepted | ok |
     | `InsecureSkipVerify` + `VerifyConnection` that verifies against the lab CA and `localhost`; attacker's certificate | `x509: certificate signed by unknown authority` | `remote error: tls: bad certificate` |
     | the same; lab certificate | ok, 0 verified chains | ok |
     | lab CA + `VerifyConnection` comparing the SHA-256 of the leaf's `RawSubjectPublicKeyInfo` with a pin, right pin | ok, 1 verified chain | ok |
     | the same, wrong pin | `public key pin mismatch` (the callback's error) | `remote error: tls: bad certificate` |

9. **Choose the root set per platform.** A nil `RootCAs` behaves differently on Windows and Linux:
   - On Windows, macOS and iOS, with `SSL_CERT_FILE` and `SSL_CERT_DIR` unset, `SystemCertPool` returns a marker pool, and `Verify` with nil roots calls the platform verifier; on Windows that is `CertGetCertificateChain` over the Windows root stores ✅[^root-src] ✅[^verify-src] ✅[^rootwin-src]. `Subjects()` does not list system roots for such a pool ✅[^x509-pkg]. On Linux, Go reads the first bundle it finds (`/etc/ssl/certs/ca-certificates.crt` first) and the files in the directories `/etc/ssl/certs` and `/etc/pki/tls/certs` ✅[^rootlinux-src] ✅[^root-src].
   - To trust public roots and a private CA, start from `x509.SystemCertPool()` and add the CA. On Windows, `Verify` then asks the platform verifier first and, when it fails and the pool has extra roots, runs the Go verifier with them ✅[^verify-src].
   - Since Go 1.27, setting `SSL_CERT_FILE` or `SSL_CERT_DIR` on Windows or macOS loads roots from disk and uses the Go verifier instead of the platform APIs; `GODEBUG=x509sslcertoverrideplatform=0` restores the platform store ✅[^go127] ✅[^x509-pkg], and the setting is planned for removal in Go 1.31 ✅[^godebug-doc].
   - Results, lab server certificate, nothing installed in the Windows store ✅[^win] ✅[^linux]:

     | Setting | Windows 11 x64 native | `golang:1.27.4` linux/amd64 |
     |---|---|---|
     | `len(x509.SystemCertPool().Subjects())` | 0 | 148 (`ca-certificates 20250419+deb13u1`, 148 PEM blocks) |
     | nil `RootCAs` | `x509: certificate signed by unknown authority` | the same |
     | `SystemCertPool()` + `AppendCertsFromPEM(ca)` | ok | ok (149 subjects) |
     | `NewCertPool()` with the lab CA only | ok | ok |
     | `SSL_CERT_FILE=ca.pem`: subjects; nil `RootCAs` | 1; ok | 149; ok |
     | the same + `GODEBUG=x509sslcertoverrideplatform=0` | 0; `unknown authority` | 149; ok |

   - So on Windows, `SSL_CERT_FILE` pointing at a private CA left the process with that 1 certificate instead of the Windows store ✅[^win]. On Linux it replaced only the bundle file, and the 148 certificates from `/etc/ssl/certs` stayed ✅[^linux] ✅[^root-src]. The 148 match the follow-up run in `go/best-practices/security.md` (`GB-X6`), which also covers images with no bundle at all.

10. **Require client certificates when the callers are services (mutual TLS).**
    ```go
    clientCAs := x509.NewCertPool()
    clientCAs.AppendCertsFromPEM(clientCAPEM)
    srvCfg := &tls.Config{
    	Certificates: []tls.Certificate{serverCert},
    	ClientAuth:   tls.RequireAndVerifyClientCert,
    	ClientCAs:    clientCAs,
    }
    cliCfg := &tls.Config{RootCAs: roots, ServerName: "api.internal.example",
    	Certificates: []tls.Certificate{clientCert}}
    // server side, after Handshake: conn.ConnectionState().PeerCertificates[0].Subject.CommonName
    ```
    - The default `ClientAuth` is `NoClientCert` ✅[^tls-pkg]. The client sends the first certificate in `Certificates` that suits the server's request; with none suitable it sends no certificate ✅[^tls-pkg] ✅[^tlsclient-src].
    - Results with TLS 1.3, same on both platforms ✅[^win] ✅[^linux]:

      | Client | Client result | Server result |
      |---|---|---|
      | no certificate | handshake ok; first read: `remote error: tls: certificate required` | `tls: client didn't provide a certificate` |
      | `client-1` from the lab CA | ok | sees `client-1` |
      | certificate from another CA, in `Certificates` | as with no certificate: the client did not send it | `tls: client didn't provide a certificate` |
      | the same certificate forced through `GetClientCertificate` | handshake ok; first read: `remote error: tls: unknown certificate authority` | `tls: failed to verify certificate: x509: certificate signed by unknown authority` |

    - With TLS 1.3, the client's `Handshake` returned without an error in both rejected cases, and the rejection reached the client only on its first read ✅[^win] ✅[^linux]. Do one round trip in a start-up check.

11. **Keep the post-quantum key exchange on, and check it.**
    ```go
    cs := conn.ConnectionState()
    if cs.CurveID != tls.X25519MLKEM768 {
    	log.Printf("TLS without post-quantum key exchange: %s", cs.CurveID)
    }
    ```
    - `ConnectionState.CurveID` arrived in Go 1.25 ✅[^go125]. A nil `CurvePreferences` includes `X25519MLKEM768` since Go 1.24 and `SecP256r1MLKEM768` and `SecP384r1MLKEM1024` since Go 1.26; the order of the list is ignored ✅[^tls-pkg]. Since Go 1.27, hybrids listed explicitly in `CurvePreferences` are used even with `tlsmlkem=0` or `tlssecpmlkem=0`, which apply only to the default list ✅[^go127].
    - Results; the first row ran on both platforms with the same result ✅[^win] ✅[^linux], the `GODEBUG` rows natively only ✅[^win]. A `GODEBUG` setting applies to both ends because they run in one process:

      | Setting | Default client and server | Client `[X25519]` | Client `[SecP256r1MLKEM768]` | Both `[X25519MLKEM768 X25519]` |
      |---|---|---|---|---|
      | none | `X25519MLKEM768` (0x11ec) | `X25519` (0x001d) | `SecP256r1MLKEM768` (0x11eb) | `X25519MLKEM768` |
      | `GODEBUG=tlsmlkem=0` | `X25519` | `X25519` | client `remote error: tls: handshake failure`; server `tls: no key exchanges supported by both client and server` | `X25519MLKEM768` |
      | `GODEBUG=tlssecpmlkem=0` | `X25519MLKEM768` | `X25519` | the same failure | `X25519MLKEM768` |

      Pure `MLKEM1024` is opt-in on both sides: `go/standard-library/crypto-and-tls.md`.

## Verify
1. **The lab, natively and in the container.** From `research/go/crypto-tls-lab/` in this repository:
   ```powershell
   pwsh -NoProfile -File run-native.ps1 > out\run-windows-native.txt
   ```
   ```sh
   docker run --rm --network none -v "$PWD:/lab:ro" golang:1.27.4 sh /lab/run.sh > out/run-linux-amd64.txt 2>&1
   ```
   Expected, among the lines of `===== tls` ✅[^win] ✅[^linux]:
   ```text
   [1 default server; client trusts the lab CA, ServerName localhost]
     state: version=TLS 1.3 suite=TLS_AES_128_GCM_SHA256 curve=X25519MLKEM768 (0x11ec) helloRetryRequest=false verifiedChains=1
   [11 server MinVersion TLS 1.3; client MaxVersion TLS 1.2]
     client: handshake=remote error: tls: protocol version not supported; after handshake=ok
   ```
   and in `===== aead`: `reused nonce: c1 XOR c2 == p1 XOR p2: true` and `NewGCMWithRandomNonce: NonceSize=0 Overhead=28 len(sealed)=58`.
2. **Your own server.** Print `tls.VersionName(cs.Version)`, `tls.CipherSuiteName(cs.CipherSuite)` and `cs.CurveID` from a client connection; expect `TLS 1.3 TLS_AES_128_GCM_SHA256 X25519MLKEM768` with default settings on both ends (the lab's case 1 printed these values ✅[^win] ✅[^linux]). A Go 1.27 client pinned to `MaxVersion: tls.VersionTLS12` must fail with `remote error: tls: protocol version not supported` if you set `MinVersion: tls.VersionTLS13`, as in the lab's case 11 ✅[^win] ✅[^linux].
3. **Deterministic crypto in tests.** `go test -count=1 -v -run TestSetGlobalRandom .` in the lab folder prints `seed 1 twice: sameKey=true sameReadBytes=true; seed 2: sameKey=false sameReadBytes=false` and `PASS` ✅[^win] ✅[^linux].
4. **No skipped verification.** Run the `InsecureSkipVerify` search of `GB-X4` in `go/best-practices/security.md`; it must find nothing outside `_test.go` files.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Client `tls: failed to verify certificate: x509: certificate signed by unknown authority`; server log `remote error: tls: bad certificate` | The issuing CA is not in `RootCAs`, or not in the host's root set when `RootCAs` is nil (same text on Windows and Linux ✅[^win] ✅[^linux]) | Add the CA (step 8, or step 9 to keep public roots); on Windows, check whether the CA is in the Windows store; never `InsecureSkipVerify` |
| `x509: certificate is valid for localhost, not wrong.example.test` | `ServerName`, or the host in the address, is not in the certificate's names ✅[^win] | Dial the name the certificate carries, or reissue it with that name |
| Client `remote error: tls: protocol version not supported`; server `tls: client offered only unsupported versions: [303]` | Server `MinVersion` TLS 1.3, client TLS 1.2 at most; `303`, `302` and `301` are TLS 1.2, 1.1 and 1.0 ✅[^win] | Upgrade the client, or allow TLS 1.2 on that listener only |
| Client `remote error: tls: handshake failure`; server `tls: no key exchanges supported by both client and server` | The client's `CurvePreferences` lists only key exchanges the server has not enabled, for example `SecP256r1MLKEM768` against a server running with `tlsmlkem=0` or `tlssecpmlkem=0` ✅[^win] | Leave `CurvePreferences` nil, or include `X25519` |
| `fatal error: removed GODEBUG "tls10server" set to old value "1" in environment`, exit status 2, before `main` | Go 1.27 removed the setting ✅[^go127]; the old value is fatal at start-up ✅[^proc-src] ✅[^win] | Remove it from `GODEBUG` and upgrade the old peers. The general rule that unrecognized `GODEBUG` settings in the environment are ignored ✅[^godebug-doc] does not cover removed settings set to their old value |
| Client handshake succeeds, first read fails with `remote error: tls: certificate required`; server `tls: client didn't provide a certificate` | No client certificate, or one the server's CA list does not match, which the client silently drops ✅[^win] ✅[^tlsclient-src] | Give the client a certificate from a CA in the server's `ClientCAs` |
| Client `remote error: tls: unknown certificate authority`; server `tls: failed to verify certificate: x509: certificate signed by unknown authority` | The client sent a certificate the server's `ClientCAs` does not trust ✅[^win] | Add its CA to `ClientCAs`, or reissue the client certificate |
| Panic `crypto/cipher: incorrect nonce length given to GCM` | A nonce of the wrong length passed to a `NewGCM` AEAD ✅[^win] | Use `NewGCMWithRandomNonce` and a nil nonce (step 2) |
| `cipher: message authentication failed` | Wrong key, changed ciphertext, or different associated data ✅[^win] | Treat it as an attack or a bug; never use partial output |
| ML-KEM peers derive different keys, with no error | The ciphertext was changed in transit; decapsulation returns a non-matching key by design ✅[^mlkem-pkg] ✅[^win] | Use the key with an AEAD and treat its `Open` failure as the error |
| `crypto/ecdh: bad X25519 remote ECDH input: low order point` | The peer sent a hostile or all-zero X25519 key ✅[^ecdh-pkg] ✅[^win] | Abort the exchange |
| A test that passed a fixed reader to `ecdh`, `ecdsa` or `rsa` stopped being reproducible | Since Go 1.26 the reader is ignored ✅[^go126] | Use `testing/cryptotest.SetGlobalRandom` (step 1) |
| On Windows, a client trusts a private CA from `SSL_CERT_FILE` but public sites fail, or the reverse after an upgrade | Since Go 1.27 the variable replaces the Windows store with the file ✅[^go127] ✅[^win] | Unset it and add the CA to `SystemCertPool()` (step 9), or set `x509sslcertoverrideplatform=0` |
| A webhook signature check fails for a correct tag | Hex or base64 text compared instead of decoded bytes ✅[^win] | Decode first, then `hmac.Equal` (step 3) |

## Rollback
Four of the defaults above can be reverted per process through `GODEBUG`; the lab ran each one:

| Setting | Reverts | Since | Ran |
|---|---|---|---|
| `tlsmlkem=0` | all hybrid key exchanges in the default list (the Go 1.24 notes name servers that mishandle large records) | Go 1.24 ✅[^go124] | default connection used `X25519` ✅[^win] |
| `tlssecpmlkem=0` | `SecP256r1MLKEM768` and `SecP384r1MLKEM1024` in the default list | Go 1.26 ✅[^go126] | default connection kept `X25519MLKEM768` ✅[^win] |
| `x509sslcertoverrideplatform=0` | the Windows and macOS store despite `SSL_CERT_FILE` or `SSL_CERT_DIR` | Go 1.27, removal planned in Go 1.31 ✅[^godebug-doc] | Windows store back ✅[^win] |
| `cryptocustomrand=1` | key generation and signing that use the caller's reader | Go 1.26 ✅[^godebug-doc] | the zero reader gave equal X25519 keys and ECDSA signatures ✅[^win] |

The settings Go 1.27 removed, such as `tls10server`, cannot be reverted: their old values are fatal (step 7).

## Takeaways
- Generate every key, token and nonce with `crypto/rand`; pass `nil` to `ed25519.GenerateKey`; make tests deterministic with `testing/cryptotest`, never with a custom reader. [rule-candidate]
- Encrypt with `cipher.NewGCMWithRandomNonce`; treat an ML-KEM or ECDH result as unauthenticated until an AEAD opens with it. [rule-candidate]
- Compare MACs and stored secrets with `hmac.Equal` or `subtle.ConstantTimeCompare` on decoded bytes, and reject an empty expected value first. [rule-candidate]
- Configure TLS with certificates, `RootCAs`/`ClientCAs` and `ServerName` only; leave versions, suites and key exchanges nil unless a peer forces a change, and check `ConnectionState.CurveID`. [rule-candidate]
- To add a private CA, append it to `x509.SystemCertPool()`; do not set `SSL_CERT_FILE` on Windows unless you mean to replace the Windows store. [rule-candidate]
- With mutual TLS on TLS 1.3, expect client-certificate errors on the first read, not in `Handshake`.

## Verification status
- Verified: 156 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- `research/go/crypto-tls-lab/out/run-windows-native.txt` — the lab of this doc on Windows 11 x64 native (Smart App Control off), 2026-12-03 01:42:36–01:42:54 UTC: the official `go1.27.4.windows-amd64` toolchain (`go version go1.27.4 windows/amd64`), `GOTOOLCHAIN=local`, Intel i7-10750H, PowerShell 7.6.9; built with `-trimpath`; programs, `run-native.ps1` and README in `research/go/crypto-tls-lab/`. Runs every subcommand; `rand` and `sign` again with `GODEBUG=cryptocustomrand=1`; `tls` again with `tlsmlkem=0`, `tlssecpmlkem=0` and `tls10server=1`; the `cryptotest` test; the root checks with and without `SSL_CERT_FILE`, and `go tool nm` for `ProcessPrng`. [^win]
- `research/go/crypto-tls-lab/out/run-linux-amd64.txt` — the same lab in `golang:1.27.4`, index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (`go version go1.27.4 linux/amd64`), Docker Desktop 29.9.2 on the same machine, kernel `6.18.58.1-microsoft-standard-WSL2`, `--network none`, 2026-12-03 01:44:12–01:44:50 UTC, by `run.sh`: every subcommand; of the `GODEBUG` variants only `rand` with `cryptocustomrand=1` and `tls` with `tls10server=1`; the test; the image's CA bundle, the root checks, and `rand` after deleting `/dev/urandom` and `/dev/random`. [^linux]
- [Package crypto/rand](https://pkg.go.dev/crypto/rand) — Go team, go1.27.4 (read as `go doc` output, saved in `research/go/crypto-tls-lab/godoc/`, the same doc comments). Rank 1. Backs: Step 1 (`Text`, `Read`, `Reader` per platform). [^rand-pkg]
- [Package crypto/cipher](https://pkg.go.dev/crypto/cipher) — Go team, go1.27.4. Rank 1. Backs: Step 2 (`NewGCMWithRandomNonce`, 2^32 messages per key). [^cipher-pkg]
- [Package crypto/hmac](https://pkg.go.dev/crypto/hmac) — Go team, go1.27.4. Rank 1. Backs: Step 3 (the `ValidMAC` example, `Equal`). [^hmac-pkg]
- [Package crypto/subtle](https://pkg.go.dev/crypto/subtle) — Go team, go1.27.4. Rank 1. Backs: Step 3 (`ConstantTimeCompare` timing). [^subtle-pkg]
- [Package crypto/ed25519](https://pkg.go.dev/crypto/ed25519) — Go team, go1.27.4. Rank 1. Backs: Steps 1 and 4 (`GenerateKey` replaces only a nil reader; constant-time private-key operations). [^ed25519-pkg]
- [Package crypto/ecdsa](https://pkg.go.dev/crypto/ecdsa) — Go team, go1.27.4. Rank 1. Backs: Step 4 (`SignASN1` signs a hash, randomized signatures, reader ignored since Go 1.26). [^ecdsa-pkg]
- [Package crypto/ecdh](https://pkg.go.dev/crypto/ecdh) — Go team, go1.27.4. Rank 1. Backs: Step 5 (X25519 `NewPublicKey` checks only the length); Troubleshooting. [^ecdh-pkg]
- [Package crypto/mlkem](https://pkg.go.dev/crypto/mlkem) — Go team, go1.27.4. Rank 1. Backs: Step 5 (ML-KEM-768 for most applications, `Decapsulate` and invalid ciphertexts); Troubleshooting. [^mlkem-pkg]
- [Package crypto/pbkdf2](https://pkg.go.dev/crypto/pbkdf2) — Go team, go1.27.4. Rank 1. Backs: Step 6 (random salt of at least 8 bytes). [^pbkdf2-pkg]
- [Package crypto/tls](https://pkg.go.dev/crypto/tls) — Go team, go1.27.4. Rank 1. Backs: Steps 7, 8, 10, 11 (`MinVersion`, `CipherSuites`, `RootCAs`, `ServerName`, `InsecureSkipVerify`, `VerifyConnection` and its example, `ClientAuth`, `Certificates`, `CurvePreferences`). [^tls-pkg]
- [Package crypto/x509](https://pkg.go.dev/crypto/x509) — Go team, go1.27.4. Rank 1. Backs: Step 9 (`SystemCertPool` and `SSL_CERT_FILE`, `CertPool.Subjects`). [^x509-pkg]
- [Package testing/cryptotest](https://pkg.go.dev/testing/cryptotest) — Go team, go1.27.4. Rank 1. Backs: Step 1 (`SetGlobalRandom`). [^cryptotest-pkg]
- [crypto/x509/verify.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/crypto/x509/verify.go) — Go team, 2026. Rank 1. Backs: Step 9 (platform verifier for nil roots and for a system pool with extra roots). [^verify-src]
- [crypto/x509/root.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/crypto/x509/root.go) — Go team, 2026. Rank 1. Backs: Step 9 (`loadSystemRoots` marker pool, `SSL_CERT_FILE` replaces only the file list). [^root-src]
- [crypto/x509/root_linux.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/crypto/x509/root_linux.go) — Go team, 2026. Rank 1. Backs: Step 9 (bundle files and directories on Linux). [^rootlinux-src]
- [crypto/x509/root_windows.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/crypto/x509/root_windows.go) — Go team, 2026. Rank 1. Backs: Step 9 (`CertGetCertificateChain`). [^rootwin-src]
- [crypto/tls/handshake_client.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/crypto/tls/handshake_client.go) — Go team, 2026. Rank 1. Backs: Step 10 (`getClientCertificate` sends no certificate when none suits); Troubleshooting. [^tlsclient-src]
- [internal/godebugs/table.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/internal/godebugs/table.go) — Go team, 2026. Rank 1. Backs: Step 7 (removed settings and their old values). [^godebugs-src]
- [runtime/proc.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/proc.go) — Go team, 2026. Rank 1. Backs: Step 7 (the start-up fatal error for a removed setting); Troubleshooting. [^proc-src]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: Steps 1, 2, 6 (`getrandom` through the vDSO on Linux 6.11+, CFB and OFB deprecated, `crypto/pbkdf2`); Rollback (`tlsmlkem=0`). [^go124]
- [Go 1.25 Release Notes](https://go.dev/doc/go1.25) — Go team, 2025. Rank 1. Backs: Steps 4, 11 (`PublicKey.Bytes`, `ConnectionState.CurveID`). [^go125]
- [Go 1.26 Release Notes](https://go.dev/doc/go1.26) — Go team, 2026. Rank 1. Backs: Steps 1, 7 (reader arguments ignored, the settings to be removed); Troubleshooting; Rollback (`tlssecpmlkem=0`). [^go126]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: Summary; Steps 7, 9, 11 (removed settings, `SSL_CERT_FILE` on Windows and macOS, explicit hybrids despite `tlsmlkem=0`); Troubleshooting. [^go127]
- [Go, Backwards Compatibility, and GODEBUG](https://go.dev/doc/godebug) — Go team, living. Rank 1. Backs: Step 9 and Rollback (`x509sslcertoverrideplatform`, its planned removal, `cryptocustomrand`); Troubleshooting (unrecognized settings are ignored). [^godebug-doc]
- [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) — OWASP, living. Rank 3. Backs: Step 6 (600,000 iterations of PBKDF2-HMAC-SHA256; PBKDF2 where FIPS-140 validation is required). [^owasp-pw]

## Related
- `go/standard-library/crypto-and-tls.md` — how the primitives and the TLS defaults work, ML-DSA, `MLKEM1024`, root certificates in minimal images, FIPS 140-3 mode.
- `go/best-practices/security.md` — `GB-X1` to `GB-X6` and `GB-X12` as a review catalog with search checks.
- `go/standard-library/random-numbers-and-uuids.md` — `math/rand/v2` versus `crypto/rand`.
- `go/standard-library/net-http.md` — HTTP servers and clients that carry this TLS configuration.
- `go/tooling/vulnerability-scanning-with-govulncheck.md` — keeping the toolchain and its crypto fixes current.
