---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-11-30 and 2026-12-01, linux/arm64 in the golang:1.27.4 image", "cipher.NewGCMWithRandomNonce and FIPS 140-3 mode: Go ≥ 1.24; http.CrossOriginProtection and os.Root.MkdirAll: Go ≥ 1.25; Server.MaxHeaderValueCount: Go ≥ 1.27", "golang.org/x/crypto v0.59.0, golang.org/x/crypto/x509roots/fallback v0.0.0-20261123192653-4dc4fb521066", "review re-run 2026-12-02: golang:1.27.4, linux/amd64 container on an Intel i7-10750H, shared host; request-body limits and archive extraction only", "follow-up run of 2026-12-02: the first lab's image by digest, linux/amd64 and linux/arm64; root-certificate counts only"]
last-verified: 2026-12-02
last-updated: 2026-12-13
tags: [go, golang, best-practices, security, aes-gcm, nonce, argon2id, constant-time, tls, insecureskipverify, root-certificates, maxbytesreader, csrf, crossoriginprotection, zip-slip, path-traversal, integer-overflow, fips-140-3]
ranked-sources: true
---

# Go best practices: security

## Summary
**TL;DR:** Twelve practices for Go code that handles secrets, untrusted input and network trust, eleven of them run in Go 1.27.4 and one (`GB-X3`) checked against the documentation only. Two defaults are unsafe on purpose, for compatibility: `archive/zip` accepted an entry named `../escape.txt` unless `GODEBUG=zipinsecurepath=0` was set ✅[^lab], and `io.LimitReader` on a request body silently cut a JSON document in half, where `http.MaxBytesReader` returned a `*http.MaxBytesError` that the handler turned into a 413 ✅[^lab]. Most other failures come from overriding safe defaults: reusing a GCM nonce let the lab recover a second message from the first ✅[^lab].
**Use this when:** you write or review Go code that encrypts, stores passwords, compares tokens, configures TLS, accepts request bodies or form posts from browsers, extracts archives, or parses numbers from input.
**Not this doc:** how the crypto packages and TLS work → `go/standard-library/crypto-and-tls.md`; `crypto/rand` → `go/standard-library/random-numbers-and-uuids.md`; `os.Root` → `go/standard-library/files-and-filesystems.md`; SQL injection → `go/standard-library/database-sql.md`; HTML escaping → `go/standard-library/text-and-html-templates.md`; vulnerability scanning → `go/tooling/vulnerability-scanning-with-govulncheck.md`.

## Scope
The catalog covers twelve practices, `GB-X1` to `GB-X12`. Every behaviour marked with the lab note ran in the `golang:1.27.4` image (Go 1.27.4, linux/arm64, `go 1.27.4` in `go.mod`), with `golang.org/x/crypto` v0.59.0 where named ✅[^lab]. GODEBUG defaults can change in later releases, so practices that depend on one say so.

How to read the **Applies** column: `always` (use it by default), `service` (only in programs that accept network input), `check version` (the answer depends on the Go version or a GODEBUG default).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Nonce | A number used once per message under one key | A ticket number that must never be issued twice |
| AEAD | Encryption that also detects any change to the message | A locked envelope with a tamper seal |
| Timing leak | A comparison that takes longer the more bytes match, so an attacker can guess byte by byte | A safe that clicks louder when a digit is right |
| CSRF (cross-site request forgery) | Another site makes the user's browser send a request your site trusts | A forged letter on your own letterhead |
| Zip slip | An archive entry named like `../x` that writes outside the target folder | A parcel addressed "next door" delivered through your house |
| Wrap-around | A number too big for its type turns into a wrong value without an error | An odometer rolling over from 99999 to 00000 |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| `crypto/rand` for secrets, never `math/rand` | `go/standard-library/random-numbers-and-uuids.md` |
| Open user-supplied file names through `os.OpenRoot`/`os.OpenInRoot` | `go/standard-library/files-and-filesystems.md` (`GB-X9` adds archives) |
| Placeholders for every SQL value | `go/standard-library/database-sql.md` |
| `html/template` for HTML | `go/standard-library/text-and-html-templates.md` |
| Server timeouts, starting with `ReadHeaderTimeout` | `go/standard-library/net-http.md` |
| No shell strings for `os/exec` | `go/standard-library/command-line-programs.md` |
| `LogValue` methods that redact secrets | `go/standard-library/log-and-slog.md` |
| Strict decoding of untrusted JSON | `go/standard-library/io-and-encoding-json.md` |
| `govulncheck` in CI (continuous integration), pinned | `go/tooling/vulnerability-scanning-with-govulncheck.md` |
| Debug endpoints off the public listener | `go/best-practices/services-and-operations.md` (`GB-O5`) |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-X1` | `cipher.NewGCM` with a nonce from a counter, a constant or a hand-rolled random | `cipher.NewGCMWithRandomNonce`; XChaCha20-Poly1305 for very many messages per key | always | One reused nonce: `c1 XOR c2 == p1 XOR p2` and the second message recovered ✅[^lab] |
| `GB-X2` | Passwords stored as SHA-256, SHA-512 or MD5, salted or not | Argon2id with at least 19 MiB, 2 iterations, 1 thread; scrypt if Argon2id is unavailable; bcrypt only in legacy systems; PBKDF2 where FIPS is required | always | Argon2id string `$argon2id$v=19$m=19456,t=2,p=1$…` verified right and wrong passwords ✅[^lab]; parameters from OWASP ✅[^owasp-pw] |
| `GB-X3` | `token == expected`, `bytes.Equal(mac, want)` for secrets | `subtle.ConstantTimeCompare` or `hmac.Equal` | always | `ConstantTimeCompare` takes time independent of the contents ✅[^subtle-pkg] |
| `GB-X4` | `InsecureSkipVerify: true` to reach an internal service | Add the internal CA to `RootCAs`, keep host-name checking | always | Own CA pool: 200; wrong `ServerName` with the pool: rejected; `InsecureSkipVerify` with the wrong name: 200 ✅[^lab] |
| `GB-X5` | `MinVersion: tls.VersionTLS10`, a hand-picked `CipherSuites` list, a narrowed `CurvePreferences` | Leave them nil; set only what a known peer forces | always | Defaults negotiated TLS 1.3 with `X25519MLKEM768`; a server `CipherSuites` list did not affect TLS 1.3; a narrowed curve list broke the handshake ✅[^lab] |
| `GB-X6` | A static Go binary in a `scratch` or distroless image calling HTTPS | Copy a CA bundle into the image, or import `golang.org/x/crypto/x509roots/fallback` | always | No bundle: 0 roots and `x509: certificate signed by unknown authority`; with the fallback package: 111 roots and success ✅[^lab] |
| `GB-X7` | `io.ReadAll(r.Body)`, `json.NewDecoder(r.Body)` or `io.LimitReader(r.Body, n)` in a handler | `r.Body = http.MaxBytesReader(w, r.Body, n)` before reading; answer 413 on `*http.MaxBytesError` | service | 1 KiB limit: `MaxBytesReader` returned `*MaxBytesError`, the handler answered 413 and the connection was closed; `LimitReader` returned 1,024 bytes and no error, then `unexpected end of JSON input` ✅[^lab] |
| `GB-X8` | Cookie-authenticated `POST`/`PUT`/`DELETE` endpoints with no CSRF check | Wrap the handler in `http.NewCrossOriginProtection()`; add trusted origins and bypass patterns explicitly | check version | Cross-site and same-site form posts got 403; same-origin and user-initiated posts got 200 ✅[^lab] |
| `GB-X9` | `filepath.Join(dest, f.Name)` while extracting a zip or tar archive | Check `filepath.IsLocal(f.Name)` and write through `os.Root`; set `GODEBUG=zipinsecurepath=0` and `tarinsecurepath=0` | check version | Default Go 1.27.4 opened an archive with `../escape.txt`; `Join` pointed outside; `os.Root` refused with `path escapes from parent` ✅[^lab] |
| `GB-X10` | `strconv.Atoi(s)` then `int32(n)`, `uint16(n)` | `strconv.ParseInt(s, 10, 32)` (or `ParseUint` with the target bit size) | always | `"3000000000"` became `int32` −1,294,967,296 with no error; `ParseInt(…, 32)` returned `value out of range` ✅[^lab] |
| `GB-X11` | Request headers accepted without a size or count limit tuned to the API | Keep the defaults (1 MB of headers, 500 header values in Go 1.27) or lower them for APIs | check version | 1.2 MB of headers or 501 header lines: 431; 900 KB or 499 lines: 200 ✅[^lab] |
| `GB-X12` | A program that must use only FIPS 140-3 approved algorithms | Build with `GOFIPS140`, run tests with `GODEBUG=fips140=only` to find non-approved calls | check version | `fips140=only` made MD5 and SHA-1 panic and refused X25519, RSA-1024, own-nonce GCM and 8-byte PBKDF2 salts ✅[^lab] |

## Lookup notes

### `GB-X1` Let the library choose GCM nonces
**Prefer:** `aead, err := cipher.NewGCMWithRandomNonce(block)`, then `aead.Seal(nil, nil, msg, ad)`.
**Avoid:** a nonce from a counter that resets on restart, a constant, or `make([]byte, 12)` left at zero.
**Why:** `NewGCMWithRandomNonce` generates a random 96-bit nonce in `Seal` and prepends it to the ciphertext ✅[^cipher-pkg]; with `NewGCM` the caller must never repeat a nonce under one key, and the package example caps random nonces at 2^32 per key ✅[^cipher-pkg].
**Evidence:** two messages sealed with `cipher.NewGCM` and one nonce: `c1 XOR c2 == p1 XOR p2: true`, and knowing the first message gave `"pay 999 EUR to mallo"` ✅[^lab]. With `NewGCMWithRandomNonce`: `NonceSize()=0`, `Overhead()=28`, and the XOR relation was false ✅[^lab].
**Exceptions:** a protocol that fixes the nonce layout (TLS does this internally); then follow the protocol. More than 2^32 messages per key ✅[^cipher-pkg]: rotate keys or use XChaCha20-Poly1305 (24-byte nonce ✅[^lab]).
**Check it:** search for `cipher.NewGCM(`; every hit needs a written nonce argument.
**Mechanism:** `go/standard-library/crypto-and-tls.md`.

### `GB-X2` Hash passwords with a password hash
**Prefer:**
```go
salt := make([]byte, 16)
rand.Read(salt)                                   // crypto/rand
key := argon2.IDKey(pw, salt, 2, 19*1024, 1, 32)  // t=2, m=19 MiB, p=1, OWASP minimum
// store "$argon2id$v=19$m=19456,t=2,p=1$<salt>$<key>"; verify with subtle.ConstantTimeCompare
```
**Why:** OWASP asks for Argon2id with at least 19 MiB, 2 iterations and 1 degree of parallelism; scrypt (cost N at least 2^17, block size 8, parallelism 1) when Argon2id is not available; bcrypt (work factor 10 or more, 72-byte password limit) only in legacy systems; and PBKDF2 with 600,000 or more iterations of HMAC-SHA-256 when FIPS 140 compliance is required ✅[^owasp-pw].
**Evidence:** `golang.org/x/crypto` v0.59.0: the stored string was 97 characters; hashing the same password again gave another string (new salt); verification returned `true` for the right password and `false` for a wrong one ✅[^lab].
**Exceptions:** passwords you must send onward (store them in a secrets manager, encrypted, not hashed); machine-generated API tokens with 128+ random bits can use a fast hash such as SHA-256 because they cannot be guessed. NIST SP 800-63B-4 sets the same split for look-up secrets: all are stored hashed with an approved hash function, and only those shorter than 112 bits must be salted and hashed with a password hashing scheme ✅[^nist-63b].
**Check it:** search for `sha256.Sum256(` or `md5.Sum(` near the word "password".
**Mechanism:** `go/standard-library/crypto-and-tls.md`.

### `GB-X3` Compare secrets in constant time
**Prefer:** `subtle.ConstantTimeCompare([]byte(got), []byte(want)) == 1`; `hmac.Equal(mac, expected)`.
**Why:** `ConstantTimeCompare` takes time that depends on the slice lengths, not on the contents, and returns 0 at once when the lengths differ ✅[^subtle-pkg]; `==` and `bytes.Equal` may stop at the first different byte.
**Evidence:** documentation only; timing differences of a few nanoseconds were not measured in this lab.
**Exceptions:** values that are not secret (public IDs). Comparing fixed-length digests (hash the input first) avoids leaking the length.
**Check it:** search for `==` or `bytes.Equal` on variables named `token`, `secret`, `signature`, `mac`, `apiKey`.
**Mechanism:** `go/standard-library/crypto-and-tls.md`.

### `GB-X4` Trust a private CA instead of skipping verification
**Prefer:**
```go
pool, _ := x509.SystemCertPool()       // or x509.NewCertPool() for the internal CA only
pool.AppendCertsFromPEM(internalCAPEM)
tr := http.DefaultTransport.(*http.Transport).Clone()
tr.TLSClientConfig = &tls.Config{RootCAs: pool}
```
**Avoid:** `&tls.Config{InsecureSkipVerify: true}`.
**Why:** with `InsecureSkipVerify`, `crypto/tls` accepts any certificate and any host name, which leaves the connection open to a machine in the middle ✅[^tls-pkg]; `RootCAs` sets the roots used to verify servers ✅[^tls-pkg].
**Evidence:** a server certificate for `example.com`, `*.example.com`, `127.0.0.1` and `::1`, signed by a private CA: the default client failed with `x509: certificate signed by unknown authority`; with the CA in `RootCAs`, `200 OK`; with the pool but `ServerName` `api.internal.test`, `x509: certificate is valid for example.com, *.example.com, not api.internal.test`; with `InsecureSkipVerify` and the wrong name, `200 OK` ✅[^lab].
**Exceptions:** tests against `httptest.NewTLSServer`: use `srv.Client()`, which already trusts the test certificate.
**Check it:** `grep -rn InsecureSkipVerify` outside `_test.go` files must find nothing.
**Mechanism:** `go/standard-library/crypto-and-tls.md`.

### `GB-X5` Keep the TLS defaults
**Why:** the default minimum is TLS 1.2, TLS 1.3 suites are not configurable, and a nil `CipherSuites` is a safe list that changes with Go ✅[^tls-pkg]; a nil `CurvePreferences` enables post-quantum `X25519MLKEM768` (Go 1.24) ✅[^go124].
**Evidence:** default client and server: TLS 1.3, `TLS_AES_128_GCM_SHA256`, `X25519MLKEM768`. A client limited to TLS 1.0–1.1: `protocol version not supported`. Lowering the server's `MinVersion` to TLS 1.0 let that client in with TLS 1.1 and a CBC suite. A server `CipherSuites` of one AES-256 suite: TLS 1.3 still used `TLS_AES_128_GCM_SHA256`. A client with `CurvePreferences` `[X25519]` lost the post-quantum exchange; one with only `MLKEM1024` failed against a default server ✅[^lab].
**Exceptions:** a legacy peer you cannot upgrade: allow its version on that listener only, and record why.
**Check it:** search for `MinVersion:`, `CipherSuites:`, `CurvePreferences:` and `MaxVersion:` in `tls.Config` literals.
**Mechanism:** `go/standard-library/crypto-and-tls.md`.

### `GB-X6` Ship root certificates with static binaries
**Prefer:** in a multi-stage Dockerfile, `COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/`; or `import _ "golang.org/x/crypto/x509roots/fallback"` in `main`.
**Why:** a nil `RootCAs` uses the host's root set ✅[^tls-pkg]; the fallback package embeds a root set and installs it with `x509.SetFallbackRoots` for systems that provide none ✅[^fallback-pkg].
**Evidence:** with the bundle: `SystemCertPool` 153 certificates, verification of a public root succeeded; bundle removed: 0 certificates, `x509: certificate signed by unknown authority`; bundle removed but built with the fallback package: 111 certificates, success, binary 4,934,068 bytes against 4,799,510 ✅[^lab]. The 153 is not the image's own count: a follow-up run of the same image digest gave 148 certificates on both linux/amd64 and linux/arm64 (`ca-certificates 20250419+deb13u1`, 148 PEM blocks in `/etc/ssl/certs/ca-certificates.crt`), as did the later build of the tag ✅[^followup]. What caused the 5 extra certificates in the lab was not found, so check the count in the image you ship.
**Exceptions:** binaries that never make outbound TLS calls; distroless `static` bases, which already ship `/etc/ssl/certs/ca-certificates.crt` (measured in `go/runtime/running-go-in-containers.md`, 2026-12-13).
**Check it:** run the image and call an HTTPS endpoint in a start-up check or smoke test.
**Mechanism:** `go/standard-library/crypto-and-tls.md`; image building in `go/best-practices/tooling-and-ci.md`.

### `GB-X7` Limit request bodies with `http.MaxBytesReader`
**Prefer:**
```go
r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) { http.Error(w, "request body too large", http.StatusRequestEntityTooLarge); return }
	http.Error(w, "bad request", http.StatusBadRequest); return
}
```
**Why:** unlike `io.LimitReader`, `MaxBytesReader` returns a `*MaxBytesError` when the limit is passed and is meant for request bodies ✅[^http-pkg].
**Evidence:** limit 1 KiB: a small body decoded with 200; a larger one gave `http: request body too large`, `Limit=1024`, the handler above answered `413`, and the client saw `resp.Close=true`. With `io.LimitReader` the handler got exactly 1,024 bytes and no error, then `json.Unmarshal` failed with `unexpected end of JSON input` and the client got `200`. `ParseForm` without a limit read a 9 MiB field; above its 10 MiB (10,485,760-byte) cap it returned `http: POST too large` ✅[^lab]. `MaxBytesReader` writes no status itself: a handler that ignored its error answered `200`, with the connection still closed; `ParseForm` accepted a 10,000,001-byte and a 10,485,760-byte body and refused an 11 MiB one ✅[^rerun].
**Exceptions:** streaming uploads that are meant to be large: set a high limit and a deadline instead of none.
**Check it:** every handler that reads `r.Body` or calls `ParseForm`/`ParseMultipartForm` sets a limit first.
**Mechanism:** `go/standard-library/net-http.md`.

### `GB-X8` Protect state-changing browser endpoints with `CrossOriginProtection`
**Prefer:**
```go
cop := http.NewCrossOriginProtection()
cop.AddTrustedOrigin("https://admin.example.com")       // must be explicit
cop.AddInsecureBypassPattern("POST /webhook")            // server-to-server callers
srv := &http.Server{Handler: cop.Handler(mux)}
```
**Why:** `CrossOriginProtection` (Go 1.25) rejects non-safe cross-origin browser requests, using the `Sec-Fetch-Site` header or a comparison of `Origin` with `Host`, without tokens or cookies ✅[^go125] ✅[^http-pkg].
**Evidence:** `POST /transfer`: same origin 200; cross-site form 403 `cross-origin request detected from Sec-Fetch-Site header`; same-site sibling subdomain 403; user-initiated (`Sec-Fetch-Site: none`) 200; old browser with a different `Origin` 403; no `Sec-Fetch-Site` and no `Origin` (curl) 200; cross-site `GET` 200; trusted origin 200; bypass pattern 200; cross-site `PUT` 403 ✅[^lab].
**Exceptions:** non-browser clients pass (no headers), so APIs authenticated by bearer tokens need their own authentication; `GET` handlers must not change state.
**Check it:** a test that sends a `POST` with `Sec-Fetch-Site: cross-site` and expects 403.
**Mechanism:** `go/standard-library/net-http.md`.

### `GB-X9` Extract archives through `filepath.IsLocal` and `os.Root`
**Prefer:**
```go
root, err := os.OpenRoot(dest)
for _, f := range zr.File {
	if !filepath.IsLocal(f.Name) { return fmt.Errorf("unsafe path %q", f.Name) }
	if err := root.MkdirAll(filepath.Dir(f.Name), 0o755); err != nil { return err } // Go ≥ 1.25
	out, err := root.Create(f.Name)
	…
}
```
**Why:** `tarinsecurepath` and `zipinsecurepath` default to 1, which keeps the pre-Go-1.20 behaviour of accepting unsafe names; a future version may change the defaults ✅[^godebug]. If `filepath.IsLocal(p)` is true, `Join(base, p)` stays inside `base`; the check is purely lexical ✅[^filepath-pkg].
**Evidence:** an archive with `ok.txt`, `../escape.txt`, `/abs.txt` and `a/../../up.txt`: by default `zip.NewReader` returned no error and `filepath.Join("/tmp/out", name)` gave `/tmp/escape.txt` and `/tmp/up.txt`; with `GODEBUG=zipinsecurepath=0` it returned `zip: insecure file path` (`errors.Is(err, zip.ErrInsecurePath)` true); `IsLocal` was false for the three unsafe names; `os.Root.Create` refused `../escape.txt` and `/abs.txt` with `path escapes from parent` ✅[^lab]. `Root.Create` does not create parent directories: `root.Create("sub/file.txt")` failed with `no such file or directory`, while the loop above, with `Root.MkdirAll` (added in Go 1.25 ✅[^go125]), extracted `sub/dir/file.txt` and stopped at `../escape.txt` ✅[^rerun].
**Exceptions:** none for archives from outside; `IsLocal` does not follow symbolic links, which is why the write goes through `os.Root`.
**Check it:** a test archive with `../` entries must fail extraction.
**Mechanism:** `go/standard-library/files-and-filesystems.md` (`os.Root`).

### `GB-X10` Parse into the target width
**Prefer:** `v, err := strconv.ParseInt(s, 10, 32); n := int32(v)`.
**Avoid:** `n, _ := strconv.Atoi(s); x := int32(n)`.
**Why:** a conversion between integer types truncates the value to the result type's size, and the specification says there is no indication of overflow ✅[^go-spec]; `ParseInt` with a bit size reports `value out of range` instead ✅[^lab].
**Evidence:** `"3000000000"`: `Atoi` 3,000,000,000, `int32` −1,294,967,296, no error; `ParseInt(…, 10, 32)` returned 2,147,483,647 and `value out of range`. `"-2147483649"`: `int32` 2,147,483,647 ✅[^lab].
**Exceptions:** none for untrusted input; the range check before conversion is stated in `go/fundamentals/declarations-types-and-constants.md`.
**Check it:** search for `int32(`, `uint16(`, `int8(` applied to results of `Atoi` or `ParseInt(…, 64)`.
**Mechanism:** `go/fundamentals/declarations-types-and-constants.md`.

### `GB-X11` Keep (or lower) the header limits
**Why:** `DefaultMaxHeaderBytes` is 1 MB and `DefaultMaxHeaderValueCount` is 500, the latter configurable through `Server.MaxHeaderValueCount` since Go 1.27 ✅[^http-pkg] ✅[^go127].
**Evidence:** a default server answered 200 to 900 KB of headers and 499 header lines, and `431 Request Header Fields Too Large` to 1.2 MB or 501 lines ✅[^lab].
**Exceptions:** a proxy in front that already enforces smaller limits.
**Check it:** an `http.Server` literal with `MaxHeaderBytes` raised needs a reason in a comment.
**Mechanism:** `go/standard-library/net-http.md`.

### `GB-X12` Find non-approved algorithms with `fips140=only` in tests
**Why:** with `fips140=only`, non-compliant algorithms return an error or panic; the mode is for testing, assessment and debugging, not production ✅[^fips-doc].
**Evidence:** `GODEBUG=fips140=only`: `md5.Sum` and `sha1.Sum` panicked; `cipher.NewGCM` with own nonces returned `use of GCM with arbitrary IVs is not allowed in FIPS 140-only mode, use NewGCMWithRandomNonce`; RSA keys under 2,048 bits, `ecdh.X25519` and PBKDF2 salts under 128 bits returned errors; SHA-256, GCM with random nonces, RSA-2048, Ed25519, P-256, PBKDF2 with 16-byte salts and HKDF worked ✅[^lab].
**Exceptions:** programs with no FIPS requirement.
**Check it:** `GODEBUG=fips140=only go test ./...` in a CI job.
**Mechanism:** `go/standard-library/crypto-and-tls.md`.

## Takeaways
- Use `cipher.NewGCMWithRandomNonce`, Argon2id at OWASP's minimum, and constant-time comparisons for secrets. [rule-candidate]
- Never ship `InsecureSkipVerify`; add the CA to `RootCAs` and keep the other TLS defaults. [rule-candidate]
- Put root certificates into minimal images. [rule-candidate]
- Limit every request body with `http.MaxBytesReader`, and protect browser `POST`s with `CrossOriginProtection`. [rule-candidate]
- Treat archive entry names as hostile: `filepath.IsLocal`, `os.Root`, and `zipinsecurepath=0`/`tarinsecurepath=0`. [rule-candidate]
- Parse numbers straight into the target width with `ParseInt(s, 10, bits)`.

## Verification status
- Verified: 56 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-11-30 and 2026-12-01, with `golang.org/x/crypto` v0.59.0 and `golang.org/x/crypto/x509roots/fallback` `v0.0.0-20261123192653-4dc4fb521066` from a local module proxy. Programs, scripts and outputs: `research/go/lab-2026-11/security/` (folders mapped in that lab's README.md). [^lab]
- Review re-run, 2026-12-02 — new programs (an `httptest` server with `MaxBytesReader` handlers that map or ignore the error and a `ParseForm` handler; a zip extraction through `os.Root` with and without `Root.MkdirAll`) run in `golang:1.27.4` (digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64) on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, shared machine. Result: 4,008-byte body with a 1 KiB limit → `413 Close=true` when the handler maps the error, `200 Close=true` when it ignores it; `ParseForm` → `<nil>` for 9,437,184, 10,000,001 and 10,485,760 bytes, `http: POST too large` for 11,534,336; `root.Create("sub/file.txt")` → `openat sub/file.txt: no such file or directory`; with `MkdirAll` → nested file written, `unsafe path "../escape.txt"`. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- Follow-up run on 2026-12-02 — the first lab's image pulled by its digest, `golang@sha256:205c7636d74e0ffbe3d007162df7d74f859f5a8c8322dfb9f907977686c126cf` (its linux/amd64 and linux/arm64 manifests created 2026-11-10, `org.opencontainers.image.version` `1.27.4-trixie`), run as linux/amd64 and as linux/arm64 (emulated) on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, plus the later build `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, all with `--network none`. Program and output: `research/_audit/windows-review-2026-12-02/go-followup-lab/` (`n5`). Result: `dpkg-query -W ca-certificates` → `20250419+deb13u1` on both architectures; `grep -c "BEGIN CERTIFICATE" /etc/ssl/certs/ca-certificates.crt` → 148 on both architectures; `x509.SystemCertPool()` in a Go 1.27.4 program → 148 in both image builds (linux/amd64). [^followup]
- [The Go Programming Language Specification](https://go.dev/ref/spec) — Go team, Go 1.27. Rank 1. Backs: `GB-X10` (integer conversions truncate without an overflow indication). [^go-spec]
- [Package crypto/cipher](https://pkg.go.dev/crypto/cipher) — Go team, Go 1.27. Rank 1. Backs: `GB-X1` (including the 2^32-messages limit). [^cipher-pkg]
- [Package crypto/subtle](https://pkg.go.dev/crypto/subtle) — Go team, Go 1.27. Rank 1. Backs: `GB-X3`. [^subtle-pkg]
- [Package crypto/tls](https://pkg.go.dev/crypto/tls) — Go team, Go 1.27. Rank 1. Backs: `GB-X4`, `GB-X5`, `GB-X6`. [^tls-pkg]
- [Package fallback](https://pkg.go.dev/golang.org/x/crypto/x509roots/fallback) — Go team, living. Rank 1. Backs: `GB-X6`. [^fallback-pkg]
- [Package net/http](https://pkg.go.dev/net/http) — Go team, Go 1.27. Rank 1. Backs: `GB-X7`, `GB-X8`, `GB-X11`. [^http-pkg]
- [Package path/filepath](https://pkg.go.dev/path/filepath) — Go team, Go 1.27. Rank 1. Backs: `GB-X9` (`IsLocal`). [^filepath-pkg]
- [Go, Backwards Compatibility, and GODEBUG](https://go.dev/doc/godebug) — Go team, living. Rank 1. Backs: `GB-X9` (`zipinsecurepath`, `tarinsecurepath` defaults). [^godebug]
- [FIPS 140-3 Compliance](https://go.dev/doc/security/fips140) — Go team, living. Rank 1. Backs: `GB-X12`. [^fips-doc]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: `GB-X5` (`X25519MLKEM768` by default). [^go124]
- [Go 1.25 Release Notes](https://go.dev/doc/go1.25) — Go team, 2025. Rank 1. Backs: `GB-X8`; `GB-X9` (`Root.MkdirAll`). [^go125]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: `GB-X11` (`Server.MaxHeaderValueCount`). [^go127]
- [Digital Identity Guidelines: Authentication and Authenticator Management (SP 800-63B-4)](https://pages.nist.gov/800-63-4/sp800-63b.html) — NIST, July 2025. Rank 1. Backs: `GB-X2` Exceptions (Sec. 3.1.2.2: look-up secrets stored hashed with an approved hashing function; those shorter than 112 bits salted and hashed with a password hashing scheme). [^nist-63b]
- [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) — OWASP, living. Rank 3. Backs: `GB-X2`. [^owasp-pw]

## Related
- `go/standard-library/crypto-and-tls.md` — the mechanisms.
- `go/best-practices/services-and-operations.md` — debug endpoints, shutdown, retries.
- `go/tooling/vulnerability-scanning-with-govulncheck.md` — known vulnerabilities in dependencies.
- `security/jwt-storage-and-revocation-deep-dive.md` — tokens in browser apps.
