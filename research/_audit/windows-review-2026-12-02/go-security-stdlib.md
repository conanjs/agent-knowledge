# Review: go-security-stdlib (PR #51), Windows pass, 2026-12-02

Files: `knowledge/go/best-practices/security.md`, `knowledge/go/best-practices/services-and-operations.md`,
`knowledge/go/standard-library/crypto-and-tls.md`, `knowledge/go/standard-library/regexp.md`,
`knowledge/go/standard-library/index.md` (worktree `D:\Company\ak-wt\pr51-go`, read only).

Lab: the docs cite only `go/lab-setup.md`; no lab program or saved output exists in the repo, so every lab claim was
re-run from new programs in `D:\Company\labs-windows\review\work-go-security-stdlib\lab\` (cmd/regexp, crypto, tls,
roots, rootsfb, httpsec, zipint, fipsonly, svc, snippets; buildinfo/run.sh). Image: `golang:1.27.4`, digest
`sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64 (the docs name
`sha256:205c7636d74e…`, linux/arm64). Modules downloaded: `golang.org/x/crypto v0.59.0`,
`golang.org/x/crypto/x509roots/fallback v0.0.0-20261123192653-4dc4fb521066`. Host: Windows 11 x64, Docker linux/amd64,
Intel i7-10750H, shared. Timings: not compared (shared machine, x86-64). Validator: `PASS (5 warning(s))`, none in
these files.

Counts: 3 error, 5 gap, 16 nit.

## Findings (most severe first)

### E1 · `knowledge/go/standard-library/crypto-and-tls.md:62` · error · confidence high
- **Claim:** "A default Go 1.27.4 client offered TLS 1.3 and 1.2, 13 TLS 1.2 cipher suites, and the key exchanges …"
- **What is true:** the ClientHello carried 13 cipher suites in total: 10 TLS 1.2 suites and 3 TLS 1.3 suites. Line 72
  ("from 13 to 6") is right only as totals: in FIPS mode, 4 TLS 1.2 + 2 TLS 1.3.
- **Evidence:** `cmd/tls` re-run, server `GetConfigForClient` recording `ClientHelloInfo`:
  `suites(13)=TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256 … TLS_ECDHE_RSA_WITH_AES_256_CBC_SHA TLS_AES_128_GCM_SHA256 TLS_AES_256_GCM_SHA384 TLS_CHACHA20_POLY1305_SHA256`,
  `TLS1.2-only suites=10`, then `curves=[X25519MLKEM768 SecP256r1MLKEM768 SecP384r1MLKEM1024 X25519 CurveP256 CurveP384 CurveP521]`.
  With `GODEBUG=fips140=on`: `suites(6)=` 4 ECDHE AES-GCM + `TLS_AES_128_GCM_SHA256 TLS_AES_256_GCM_SHA384`, `TLS1.2-only suites=4`.
- **Suggested fix (line 62):** "A default Go 1.27.4 client offered TLS 1.3 and 1.2, 13 cipher suites (10 for TLS 1.2 and the 3 TLS 1.3 suites), and the key exchanges `X25519MLKEM768`, `SecP256r1MLKEM768`, `SecP384r1MLKEM1024`, `X25519`, `CurveP256`, `CurveP384`, `CurveP521`, in that order ✅[^lab]."
  **(line 72):** "In the lab, `fips140=on` dropped `X25519` from the offered key exchanges and the offered cipher suites from 13 to 6 (4 for TLS 1.2 and 2 for TLS 1.3), and the connection still used `X25519MLKEM768` ✅[^lab]."

### E2 · `knowledge/go/standard-library/index.md:10` · error · confidence high
- **Claim:** "Not covered: `context` …, `testing` …, cryptography beyond random numbers, …" (and the list of covered packages
  names neither `regexp` nor `crypto/tls`).
- **What is true:** this PR adds `crypto-and-tls.md` and `regexp.md` to the same index (rows at lines 29–30); the
  paragraph was not updated (the diff touches only `last-updated` and the two rows). `go/index.md:29` already lists
  "`regexp`, cryptography and TLS" for this subtopic, so the two indexes now disagree.
- **Evidence:** `git diff origin/main...HEAD -- knowledge/go/standard-library/index.md` shows only the date and the two
  new rows; line 10 unchanged.
- **Suggested fix:** in the covered list, after "TCP and UDP sockets with deadlines (`net`)", add ", regular expressions (`regexp`), and cryptography and TLS (`crypto/...`, `crypto/tls`, `crypto/x509`)"; replace "cryptography beyond random numbers," with nothing, so the sentence reads "Not covered: `context` (see `go/concurrency/`), `testing` (see `go/tooling/`), third-party database drivers beyond the one used in the lab, and the many smaller packages."

### E3 · `knowledge/go/best-practices/services-and-operations.md:171` and `:175` · error · confidence high
- **Claim:** Avoid: "`defer db.Close()` in `main` above a `Shutdown` that runs later"; Check it: "deferred closes run in
  reverse order of their `defer` lines, so `defer db.Close()` must come before (above) the code that waits for `Shutdown`."
- **What is true:** the two lines contradict each other (one says not to put the defer above, the other says it must be
  above). The real condition is whether `main` waits for `Shutdown` to return: `Serve`/`ListenAndServe` return
  `ErrServerClosed` immediately when `Shutdown` is called, so a `main` that returns when `ListenAndServe` returns runs
  its deferred `db.Close()` while requests are still draining.
- **Evidence:** `go doc net/http.Server.Shutdown` (go1.27.4): "When Shutdown is called, Serve, ServeTLS, ListenAndServe,
  and ListenAndServeTLS immediately return ErrServerClosed. Make sure the program doesn't exit and waits instead for
  Shutdown to return." Re-run `svc o7`: `50ms Serve returned http: Server closed`, `300ms client got 200`,
  `319ms Shutdown returned <nil>`.
- **Suggested fix (line 171):** "**Avoid:** returning from `main` when `ListenAndServe` returns, or closing pools from a signal handler: `ListenAndServe` returns `ErrServerClosed` as soon as `Shutdown` starts, so a deferred `db.Close()` then runs while requests are still in flight ✅[^http-pkg]."
  **(line 175):** "**Check it:** read `main`: it must block until `Shutdown` has returned (call it synchronously, or wait on a channel the shutdown goroutine closes) before any `db.Close()`, deferred or not, can run."

### G1 · `knowledge/go/best-practices/services-and-operations.md:53`, `:90`, `:95–98` (and the row at `:41`) · gap · confidence high
- **Claim:** `GB-O2`, Applies `hot path`; Why: "when a body is closed, the Transport itself tries to read the rest
  asynchronously, up to a conservative limit"; table: 10 KiB closed unread → "1 to 2 new connections".
- **What is true:** that automatic drain is new in Go 1.27 ("HTTP/1 Response.Body now automatically drains any unread
  content upon being closed, up to a conservative limit"). In Go ≤ 1.26 closing an unread body lost the connection
  regardless of size. The limit in go1.27.4 is 256 KiB or 50 ms, which is why the 1 MiB and the 64 KiB-capped rows lose
  the connection and the 200 ms-late row does too. The row is version-dependent, but its Applies value is not
  `check version`, and neither the row nor `applies-to` names Go 1.27.
- **Evidence:** https://go.dev/doc/go1.27 (net/http, quoted above); `go doc net/http.Response` Body: "closing the body
  will also cause the body to be read to completion asynchronously, up to a conservative limit";
  `src/net/http/transport.go` at go1.27.4: `const maxPostCloseReadBytes = 256 << 10`,
  `const maxPostCloseReadTime = 50 * time.Millisecond`. Re-run `svc o2` (two runs): close unread 10 KiB CL 2/3,
  chunked 3/3, 1 MiB 20/20, 200 ms-late 20/20; drain EOF 1 everywhere; drain ≤64 KiB 1, 1, 20, 1 (direction matches).
- **Suggested fix:** set the `GB-O2` Applies cell to `check version`, add "HTTP/1 response bodies drained on `Close`: Go ≥ 1.27" to `applies-to`, and replace the Why with: "**Why:** if the body is not both read to EOF and closed, the Transport may not reuse the connection; since Go 1.27, `Close` itself drains the rest in the background, but only up to 256 KiB and 50 ms in the go1.27.4 source, and in Go 1.26 and earlier it drains nothing ✅[^http-pkg] ✅[^go127] ✅[^transport-src]." (add a `[^go127]` reference to https://go.dev/doc/go1.27).

### G2 · `knowledge/go/best-practices/services-and-operations.md:16`, `:52`, `:77` · gap · confidence high
- **Claim:** "A new `http.Transport` per request opened 100 connections and left 300 goroutines behind for 100 requests";
  row: "300 extra goroutines with a Transport per request".
- **What is true:** 200 of the 300 are the client's (a read loop and a write loop per idle connection); the other 100
  are the server's per-connection goroutines, counted only because the `httptest` server ran in the same process.
- **Evidence:** re-run `svc o1` (server in-process): `new &http.Transport{} per req server conns=100 goroutines +300`
  (two runs). `svc o1cli` against a server in a separate process: `goroutines +200` (two runs).
- **Suggested fix (line 16):** "A new `http.Transport` per request opened 100 connections and left 200 client goroutines behind for 100 requests (300 counting the in-process test server's), where one shared client used 1 connection ✅[^lab];" and in the row and at line 77 replace "added 300 goroutines" with "added 300 goroutines, 200 of them in the client and 100 in the in-process test server".

### G3 · `knowledge/go/best-practices/security.md:16`, `:58`, `:139` · gap · confidence medium
- **Claim:** "`io.LimitReader` … silently cut a JSON document in half where `http.MaxBytesReader` returned a 413"; row:
  "`MaxBytesReader` gave 413 and closed the connection".
- **What is true:** `MaxBytesReader` returns a `*MaxBytesError` and asks the server to close the connection; it writes
  no status. The 413 came from the handler that maps the error (the `GB-X7` code). A handler that ignores the error
  still answers 200.
- **Evidence:** `go doc net/http.MaxBytesReader` (returns "a non-nil error of type *MaxBytesError"; "If possible, it
  tells the ResponseWriter to close the connection"). Re-run `httpsec`: `/max body=4008 -> 413 Close=true` (handler
  maps the error) and `/maxignore body=4008 -> 200 Close=true` (handler ignores it).
- **Suggested fix (line 16):** "…and `io.LimitReader` on a request body silently cut a JSON document in half, where `http.MaxBytesReader` returned a `*http.MaxBytesError` that the handler turned into a 413 ✅[^lab]." **(line 58 Evidence cell):** "1 KiB limit: `MaxBytesReader` returned `*MaxBytesError`, the handler answered 413 and the connection was closed; `LimitReader` returned 1,024 bytes and no error, then `unexpected end of JSON input` ✅[^lab]".

### G4 · `knowledge/go/best-practices/security.md:53`, `:84`; `knowledge/go/standard-library/crypto-and-tls.md:52` · gap · confidence high
- **Claim:** "scrypt or bcrypt (work factor 10 or more, 72-byte limit) otherwise" / "scrypt or bcrypt (work factor 10 or
  more, 72-byte password limit) when Argon2id is not available".
- **What is true:** OWASP gives scrypt as the fallback when Argon2id is unavailable (minimum N=2^17, r=8, p=1) and
  bcrypt only "for legacy systems"; the work factor 10 and 72 bytes belong to bcrypt. PBKDF2 for FIPS comes with
  600,000 iterations of HMAC-SHA-256.
- **Evidence:** https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html: "If Argon2id is not
  available, use scrypt with a minimum CPU/memory cost parameter of (2^17)…"; "For legacy systems using bcrypt, use a
  work factor of 10 or more and with a password limit of 72 bytes"; "If FIPS-140 compliance is required, use PBKDF2
  with a work factor of 600,000 or more…".
- **Suggested fix (crypto-and-tls.md:52):** "The OWASP Password Storage Cheat Sheet asks for Argon2id with at least 19 MiB of memory, 2 iterations and 1 degree of parallelism; scrypt (N=2^17, r=8, p=1 at least) when Argon2id is not available; bcrypt (work factor 10 or more, 72-byte password limit) only in legacy systems; and PBKDF2 with 600,000 or more iterations of HMAC-SHA-256 when FIPS 140 compliance is required ✅[^owasp-pw]." Same wording in security.md:84; row 53: "Argon2id with at least 19 MiB, 2 iterations, 1 thread; scrypt if Argon2id is unavailable; bcrypt only in legacy systems; PBKDF2 where FIPS is required".

### G5 · all four docs, `[^lab]` reference (security.md:209, services-and-operations.md:259, crypto-and-tls.md:139, regexp.md:110) · gap · confidence high
- **Claim:** `[^lab]` = "`go/lab-setup.md` — the Go 1.27.4 lab … where every behaviour marked with this note ran".
- **What is true:** `go/lab-setup.md` describes the container setup (dated 2026-11-24); the programs and raw outputs
  behind the ~160 lab claims of these four docs are not in the repository (no `.go` file and no lab folder under
  `research/` in the worktree), so no claim can be traced to a script or saved output, and a reader cannot rerun them.
  The cited digest `205c7636…` is not the `golang:1.27.4` image present on this machine (`6c84d962…`).
- **Evidence:** `Get-ChildItem D:\Company\ak-wt\pr51-go -Recurse -Include *.go` (outside node_modules): no files;
  `research/` holds no Go lab.
- **Suggested fix:** commit the lab programs and their outputs (for example under `research/go/best-practices-lab/`) and
  extend each `[^lab]` entry: "`research/go/best-practices-lab/` — the programs and outputs for this doc, run in `golang:1.27.4` (digest `sha256:205c7636d74e…`, linux/arm64) on 2026-11-30 and 2026-12-01; environment in `go/lab-setup.md`."

### N1 · `knowledge/go/best-practices/security.md:139` · nit · confidence high
- **Claim:** "above its 10 MB cap it returned `http: POST too large`".
- **What is true:** the cap is `10 << 20` = 10 MiB (10,485,760 bytes); a body of exactly 10,485,760 bytes parsed.
- **Evidence:** `src/net/http/request.go:1303` `maxFormSize = int64(10 << 20) // 10 MB is a lot of text.`; re-run:
  10,485,760-byte body `err=<nil>`, 11,534,336-byte body `http: POST too large`.
- **Suggested fix:** "…above its 10 MiB (10,485,760-byte) cap it returned `http: POST too large` ✅[^lab]."

### N2 · `knowledge/go/best-practices/security.md:16` · nit · confidence high
- **Claim:** "Twelve practices …, each checked in Go 1.27.4."
- **What is true:** `GB-X3` says "documentation only; timing differences … were not measured in this lab" (line 93).
- **Suggested fix:** "Twelve practices …, eleven of them run in Go 1.27.4 and one (`GB-X3`) checked against the documentation only."

### N3 · `knowledge/go/best-practices/security.md:159–167` · nit · confidence high
- **Claim:** the `GB-X9` Prefer code creates each entry with `root.Create(f.Name)`.
- **What is true:** `Root.Create` does not create parent directories, so any archive with a nested entry fails.
- **Evidence:** re-run `zipint`: `root.Create(sub/file.txt) without MkdirAll: openat sub/file.txt: no such file or directory`; `Root.MkdirAll` exists since Go 1.25 (https://go.dev/doc/go1.25, os section).
- **Suggested fix:** insert before `root.Create`: `if err := root.MkdirAll(filepath.Dir(f.Name), 0o755); err != nil { return err }  // Go ≥ 1.25`.

### N4 · `knowledge/go/best-practices/security.md:6`, `:209` · nit · confidence high
- **Claim:** applies-to and `[^lab]` name only "`golang.org/x/crypto` v0.59.0".
- **What is true:** `GB-X6` uses `golang.org/x/crypto/x509roots/fallback`, a separate module with its own version
  (`v0.0.0-20261123192653-4dc4fb521066`, as crypto-and-tls.md:139 states).
- **Evidence:** `go get golang.org/x/crypto/x509roots/fallback@v0.0.0-20261123192653-4dc4fb521066` downloaded a separate module.
- **Suggested fix:** add ", with `golang.org/x/crypto/x509roots/fallback` `v0.0.0-20261123192653-4dc4fb521066`" to the `[^lab]` entry and to `applies-to`.

### N5 · `knowledge/go/best-practices/security.md:123` · nit · confidence medium
- **Claim:** "with the bundle: `SystemCertPool` 153 certificates".
- **What is true:** the count follows the image's `ca-certificates` package; on `golang:1.27.4` digest `6c84d962…`
  (`ca-certificates 20250419+deb13u1`) it is 148. The 0 and 111 counts matched.
- **Evidence:** re-run `roots`: `SystemCertPool certs: 148`; bundle removed: `0`, `x509: certificate signed by unknown authority`; with fallback: `111`, verification `<nil>`.
- **Suggested fix:** "with the bundle: `SystemCertPool` 153 certificates in the lab image (the number follows the image's `ca-certificates` package; 148 in a later build of the same tag)".

### N6 · `knowledge/go/best-practices/security.md:62` · nit · confidence high
- **Claim:** `GB-X11` Applies `service`.
- **What is true:** the 500-value limit and `Server.MaxHeaderValueCount` exist only since Go 1.27 (`api/go1.27.txt`:
  `const DefaultMaxHeaderValueCount = 500 #79936`); by the doc's own legend that is `check version`.
- **Suggested fix:** Applies cell: "check version".

### N7 · `knowledge/go/best-practices/security.md:72` · nit · confidence high
- **Claim:** "More than about 2^32 messages per key: rotate keys or use XChaCha20-Poly1305 (24-byte nonce) ✅[^lab]."
- **What is true:** the lab shows the 24-byte nonce; the 2^32 bound comes from the package docs
  (`NewGCMWithRandomNonce`: "A given key MUST NOT be used to encrypt more than 2^32 messages").
- **Suggested fix:** "…More than 2^32 messages per key ✅[^cipher-pkg]: rotate keys or use XChaCha20-Poly1305 (24-byte nonce ✅[^lab])."

### N8 · `knowledge/go/best-practices/security.md:86`; `knowledge/go/standard-library/crypto-and-tls.md:21` · nit · confidence medium
- **Claim:** "machine-generated API tokens with 128+ random bits can use a fast hash such as SHA-256"; "can be
  brute-forced at billions of guesses per second".
- **What is true:** neither claim carries a source; the OWASP page cited elsewhere says only that fast hashes "allow
  attackers to perform large numbers of guesses quickly" and says nothing about API tokens.
- **Suggested fix:** crypto-and-tls.md:21: "A SHA-256 of a password verifies correctly and lets an attacker test large numbers of guesses quickly ✅[^owasp-pw]." security.md:86: keep the advice but add a Rank 1–3 source for it, or mark it `⚠️ unverified` (and then set `status: draft`).

### N9 · `knowledge/go/best-practices/services-and-operations.md:57` vs `:157` · nit · confidence medium
- **Claim:** row: "Readiness answered 503 within 40 to 70 ms of `SIGTERM`"; timeline of the run shown: `SIGTERM` at 490 ms,
  probes `readyz=503` at 570 ms (80 ms).
- **What is true:** the shown run is outside the stated range; the delay is the lab's probe interval, not a property
  of Go (in-process re-run: `105ms ready=false; probes: /livez=200 /readyz=503`, 0 ms after the simulated signal).
- **Suggested fix:** "Readiness turned 503 right after `SIGTERM` (the next probe saw it) while liveness stayed 200; …"

### N10 · `knowledge/go/best-practices/services-and-operations.md:142` · nit · confidence high
- **Claim:** "`curl -s localhost:8080/debug/vars` and `/debug/pprof/` against the public port must return 404."
- **What is true:** `curl -s` prints the body, not the status code.
- **Suggested fix:** "`curl -s -o /dev/null -w '%{http_code}\n' localhost:8080/debug/vars` (and `/debug/pprof/`) against the public port must print `404`."

### N11 · `knowledge/go/best-practices/services-and-operations.md:124` · nit · confidence high
- **Claim:** `GB-O4` Mechanism: `go/standard-library/tcp-udp-and-deadlines.md`.
- **What is true:** that doc covers neither the idle pool nor `TIME-WAIT`; its "Not this doc" (line 18) sends
  `TIME-WAIT` to `linux/networking/tcp-connection-lifecycle.md`.
- **Suggested fix:** "**Mechanism:** `go/standard-library/net-http.md` (the Transport); `linux/networking/tcp-connection-lifecycle.md` (`TIME-WAIT`)."

### N12 · `knowledge/go/best-practices/services-and-operations.md:156` · nit · confidence medium
- **Claim:** "a failing readiness probe removes the pod from load balancing without a restart, while a failing liveness
  probe restarts it (`kubernetes/workloads/pod-lifecycle-and-probes.md`)".
- **What is true:** a factual claim about Kubernetes with no ✅ and no source; the doc points only to another KB doc.
  The claim itself is right.
- **Evidence:** https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/ ("Liveness,
  Readiness, and Startup Probes"): "the kubelet restarts that container" for liveness; for readiness "the
  EndpointSlice controller removes the Pod's IP address from the EndpointSlices of all Services that match the Pod".
- **Suggested fix:** add a Rank 1 reference, e.g. "[Liveness, Readiness, and Startup Probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/) — Kubernetes, living. Rank 1." and mark the sentence ✅ with it.

### N13 · `knowledge/go/standard-library/crypto-and-tls.md:26–37` · nit · confidence high
- **Claim:** "the job-to-package map in Go 1.27"; Sign row: `crypto/ed25519`, `crypto/ecdsa`, `crypto/rsa`.
- **What is true:** Go 1.27 adds `crypto/mldsa` (ML-DSA post-quantum signatures, also usable in TLS 1.3) — the
  signature counterpart of the `crypto/mlkem` row the table does list.
- **Evidence:** https://go.dev/doc/go1.27 ("New crypto/mldsa package"; "crypto/tls now supports ML-DSA signatures in
  TLS 1.3"); `api/go1.27.txt` has 39 `pkg crypto/mldsa` lines; `/usr/local/go/src/crypto/mldsa` exists.
- **Suggested fix:** Sign row Package cell: "`crypto/ed25519`, `crypto/ecdsa`, `crypto/rsa`; `crypto/mldsa` (Go 1.27) for post-quantum" and add a `[^go127]` reference.

### N14 · `knowledge/go/standard-library/crypto-and-tls.md:114` and `:6` (also `security.md:115`) · nit · confidence high
- **Claim:** "Client sets `CurvePreferences` to `MLKEM1024` only … The default server does not offer pure ML-KEM-1024".
- **What is true:** correct (re-run: client `remote error: tls: handshake failure`, server log `tls: no key exchanges
  supported by both client and server`), but `tls.MLKEM1024` exists only since Go 1.27 and is opt-in; neither
  `applies-to` nor the Why says so or cites it.
- **Evidence:** https://go.dev/doc/go1.27: "The MLKEM1024 key exchange is now supported. It can be enabled by adding it
  to Config.CurvePreferences."; `api/go1.27.txt`: `const MLKEM1024 = 514 #78543`.
- **Suggested fix:** add "tls.MLKEM1024 (opt-in only): Go ≥ 1.27" to `applies-to`; Why cell: "Pure ML-KEM-1024 is supported since Go 1.27 but only when listed in `CurvePreferences` ✅[^go127]".

### N15 · `knowledge/go/standard-library/regexp.md:6`, `:31`, `:51` · nit · confidence medium
- **Claim:** the `(?<name>re)` form is used and called "both named-group forms"; `(?<!a)b` gives `invalid named capture`.
- **What is true:** `(?<name>re)` was added in Go 1.22 (before it, `(?<` was `invalid or unsupported Perl syntax`),
  so both rows depend on the version; `applies-to` names only the JSON methods.
- **Evidence:** go1.27.4 `go doc regexp/syntax` lists both forms; golang/go issue #58458 / CL 513838 ("will be released
  with go 1.22"; Rank 6, release notes silent). Not re-run on Go 1.21 (no approved image).
- **Suggested fix:** add "`(?<name>re)` named groups: Go ≥ 1.22" to `applies-to`.

### N16 · `knowledge/go/standard-library/regexp.md:33` · nit · confidence high
- **Claim:** "Thousands of nested `(`" → "`expression nests too deeply`".
- **What is true:** only balanced nesting gives that error; 3,000 `(` without `)` gives `missing closing )`.
- **Evidence:** re-run `cmd/regexp`: `"(" ×3000 + "a" + ")" ×3000` → `expression nests too deeply`; `"(" ×3000` → `missing closing ): …`.
- **Suggested fix:** "| Thousands of nested, balanced `(…)` | `expression nests too deeply` ✅[^lab] | Nesting limit (1,000 levels in `regexp/syntax`) |".

## Cross-items

- **Owner: none of the listed groups (pre-existing on main) · `knowledge/go/standard-library/net-http.md:58`, `:93`, `:113`.**
  Claim: "The transport can reuse a connection only after the body is read to `EOF` and closed ✅[^2]" and the takeaway
  "`defer resp.Body.Close()` and read the body to the end". What is true for Go 1.27 (the version the doc names): Close
  now drains the unread body in the background up to 256 KiB / 50 ms, and the docs say "manually reading the body to
  completion should not be needed in most cases". Evidence: https://go.dev/doc/go1.27 (net/http); `go doc
  net/http.Response` Body text; `transport.go` `maxPostCloseReadBytes = 256 << 10`, `maxPostCloseReadTime = 50 *
  time.Millisecond`; re-run `svc o2` (10 KiB closed unread: 2–3 connections in 20 requests, not 20). Suggested fix
  (line 93 Why cell): "Before Go 1.27 a connection was reused only after the body was read to `EOF` and closed; since
  Go 1.27, `Close` drains up to a conservative limit itself, so only large or slow bodies need an explicit drain ✅[^2]".
  This also affects services-and-operations.md:41 (G1).

## Checked and correct

### security.md (50 ✅ claims; all 12 practices checked)
- Re-run (image above): GB-X1 nonce reuse (`c1 XOR c2 == p1 XOR p2: true`, recovered `"pay 999 EUR to mallo"`;
  random-nonce `NonceSize 0 Overhead 28`, XOR relation `false`) — match. GB-X2 Argon2id string 97 chars, new salt
  differs, verify true/false — match. GB-X4 unknown authority / 200 with pool / `certificate is valid for example.com,
  *.example.com, not api.internal.test` / `InsecureSkipVerify` 200 — match. GB-X5 TLS 1.3 + `TLS_AES_128_GCM_SHA256` +
  `X25519MLKEM768`; TLS 1.0–1.1 client `protocol version not supported`; server `MinVersion` 1.0 → TLS 1.1
  `ECDHE_ECDSA_WITH_AES_128_CBC_SHA`; server one-suite list ignored in 1.3; `[X25519]` → X25519; `[MLKEM1024]` →
  handshake failure — match. GB-X6 0 / 111 roots, unknown authority / success — match (148 vs 153: N5; binary grew
  154,702 bytes on amd64 vs 134,558 on arm64, direction matches, not compared). GB-X7 413/Close, LimitReader 1,024
  bytes + `unexpected end of JSON input` + 200 — match (see G3, N1). GB-X8 all 10 cases incl. the exact 403 texts —
  match. GB-X9 default no error, `zip: insecure file path` with `zipinsecurepath=0`, `IsLocal` false ×3, Join paths,
  `path escapes from parent` — match; `tarinsecurepath=0` also refused. GB-X10 −1,294,967,296, 2,147,483,647 + `value
  out of range`, `int32(-2147483649)` 2,147,483,647 — match. GB-X11 900 KB 200, 1.2 MB 431, 1,052,000-byte value 200;
  Host + 499 lines 200, Host + 500 lines 431 — match. GB-X12 every listed panic/error text and every working algorithm
  — match; `GODEBUG=fips140=only go test ./...` works as the Check-it says.
- Sources confirmed: cipher (`NewGCMWithRandomNonce` text, example's 2^32), subtle, tls (`RootCAs`, `InsecureSkipVerify`,
  `MinVersion`, `CipherSuites`), fallback, net/http (`MaxBytesReader`, `CrossOriginProtection`,
  `DefaultMaxHeaderBytes`/`DefaultMaxHeaderValueCount`), filepath `IsLocal`, godebug page (`zipinsecurepath`/`tarinsecurepath`
  default 1, future change), fips140 page, Go spec ("no indication of overflow"), Go 1.24/1.25/1.27 notes, OWASP
  Argon2id minimum. Code blocks GB-X2, X4, X7, X8, X9 compile and pass `go vet`.

### services-and-operations.md (48 ✅ claims; all 12 practices checked)
- Re-run: GB-O1 1 / 1 / 100 / 100 connections — match (G2). GB-O2 direction matches (G1). GB-O3 zero Transport fields
  all unset, DNS failure `… network is unreachable`; clone `MaxIdleConns 100`, `1m30s`, `10s`, `1s`, HTTP/2 true, `200
  "answered by the proxy"` — match. GB-O4 run 2: `[50 48 48 48 48]` = 242, TIME-WAIT 240; with 50: `[50 0 0 0 0]`, 0 —
  exact match. GB-O5 cmdline and vars leak the secret on `DefaultServeMux`, 404 on own mux, admin serves them — match.
  GB-O6 order (503 readiness, in-flight 200, refused after `Shutdown`) — match (N9). GB-O7 `sql: database is closed` +
  500 vs 200 `"order total 42"` — match (E3). GB-O9 `v1.2.3`, `+dirty` for an untracked file and for an edit, pseudo-
  version `v1.2.4-0.<time>-<rev>`, `(devel)` for `go run` and `-buildvcs=false`, `error obtaining VCS status: exit
  status 128` + `Use -buildvcs=false` — match. GB-O10 `cpu.max="200000 100000"`, `memory.max=268435456`, GOMAXPROCS 2
  (also at `--cpus=1.5`), no limit, 241,172,480 with `GOMEMLIMIT=230MiB`; 241,591,905 equals `memory.max/10*9` — match
  (NumCPU 12 here vs 8). GB-O11 `feature not supported`, `ErrNotSupported` true, first event 401 ms vs 0 ms, `Flusher`
  false both — match. GB-O12 handler finished at 501 ms + client `EOF`; TimeoutHandler and middleware stop at 100 ms
  with 503 `"timed out"` / `"deadline exceeded"` — match.
- Sources confirmed: net/http (Transport reuse sentence, `DefaultTransport` value and proxy text,
  `MaxIdleConnsPerHost`, `Shutdown`, `NewResponseController`, `WriteTimeout`, `TimeoutHandler`), transport.go
  `DefaultMaxIdleConnsPerHost = 2`, pprof and expvar package docs, runtime/debug (`SetMemoryLimit`, `ReadBuildInfo`),
  Go 1.24 VCS stamping, RFC 9110 §9.2.2 (both sentences), AWS blog (Marc Brooker, 04 Mar 2015, "Full Jitter"). All
  code blocks compile and pass `go vet`.

### crypto-and-tls.md (46 ✅ claims)
- Re-run: worked example (58 bytes, nonce differs, `Open` ok, both `message authentication failed`), XChaCha 24/16,
  Argon2id 97 chars, TLS state, session resumption `[false false]` vs `[false true]`, fips140=on (X25519 dropped,
  still `X25519MLKEM768`) — match except E1.
- Sources confirmed: Go 1.24 notes (sha3/hkdf/pbkdf2 "based on pre-existing golang.org/x/crypto/... packages", mlkem,
  X25519MLKEM768 + `tlsmlkem`, FIPS mechanisms), Go 1.26 notes (hpke, SecP hybrids + `tlssecpmlkem`), argon2 v0.59.0
  package doc (Argon2id data-(in)dependent access; RFC 9106 first and second options exactly as stated), tls `Config`
  docs, fips140 page ("best effort mode meant for testing, assessment, and debugging"; TLS negotiates only FIPS 140-3
  approved parameters), fallback doc, x509 `SetFallbackRoots`.

### regexp.md (33 ✅ claims)
- Re-run `cmd/regexp`: every row of What compiles, Finding, Named groups, Replacing, Matching semantics and Cost and
  safety matched exactly (except N16); `(a+)+$` took 6 ms here (not compared). JSON decode and error — match.
- Sources confirmed: regexp package doc (RE2 syntax, linear time, UTF-8 → U+FFFD), `Expand` (`$1x` = `${1x}`, `$$`),
  `Compile` (leftmost-first), `Longest`, `Regexp` concurrency sentence; regexp/syntax (1,000 repeat restriction, both
  named-group forms, flags i/m/s, ASCII `\b`, `\d`). The `All…` iterator methods mentioned in the go1.27.4 package
  comment are unexported (`_All…`), so the doc's omission of them is correct.

### index.md
- Validator TI rules pass; the two new rows match their docs' type and status; both References URLs return 200.

### All docs
- Every cited URL returned HTTP 200 on 2026-12-02 (24 URLs). Verification-status counts equal the ✅ counts (50, 48,
  46, 33). KB-2: no company names or personal names (only cited authors). KB-7: no chat leftovers found.

## Not checked
- Timing numbers (readiness timeline, first-event delays, `(a+)+$` 4 ms): not compared, shared machine, x86-64.
- arm64-specific numbers (binary sizes 4,799,510 / 4,934,068, `NumCPU=8`, CA count on digest `205c7636…`): that image
  is not on this machine.
- Go 1.21–1.26 behaviour (pre-1.27 body drain, pre-1.22 named groups): no image of those versions is approved.
- The exact lab programs behind the docs: not in the repository (G5), so matches are against new programs written from
  the docs' descriptions.
- `GB-X3` timing safety of `ConstantTimeCompare`: documentation only, as the doc says.
