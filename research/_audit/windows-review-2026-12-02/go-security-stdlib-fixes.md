# Fixes: go-security-stdlib (PR #51), Windows pass, 2026-12-02

Worktree `D:\Company\ak-wt\pr51-go`; only the five owned files edited; no git state changed. Re-runs (to see each
finding's evidence before applying it) used new and the reviewer's programs in `D:\Company\labs-windows\review\work-go-security-stdlib\`
(`lab\` and `fix\`), image `golang:1.27.4` digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`,
linux/amd64, Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, shared; containers named
`kbrevw-go-security-stdlib-fix*`, all removed (`--rm`). Each doc that now cites a re-run has a local-artifact
References entry `[^rerun]` (what ran, image and digest, machine, date, result) and a re-run note in `applies-to`.
`last-updated`, `last-verified` and the Verification status date are 2026-12-02 in all four docs (index: `last-updated`).

## Applied
- **E1** → `crypto-and-tls.md:62` → "13 TLS 1.2 cipher suites" became "13 cipher suites (10 for TLS 1.2 and the 3 TLS 1.3
  suites)" ✅[^lab] ✅[^rerun]; `:72` → "from 13 to 6 (4 for TLS 1.2 and 2 for TLS 1.3)" ✅[^rerun]. Seen: ClientHello
  `suites(13)`, `TLS1.2-only suites=10`; `fips140=on` `suites(6)`, `TLS1.2-only suites=4`, curve order unchanged.
- **E2** → `standard-library/index.md:10` → covered list now ends "…TCP and UDP sockets with deadlines (`net`), regular
  expressions (`regexp`), and cryptography and TLS (`crypto/...`, `crypto/tls`, `crypto/x509`)"; "cryptography beyond
  random numbers," removed from Not covered (`go/index.md:29` already lists both); `last-updated` 2026-12-02.
- **E3** → `services-and-operations.md:171` → Avoid now: returning from `main` when `ListenAndServe` returns, or closing
  pools from a signal handler, because `ListenAndServe` returns `ErrServerClosed` as soon as `Shutdown` starts ✅[^http-pkg],
  plus the re-run order (`Serve returned http: Server closed`, then the in-flight 200, then `Shutdown returned <nil>`)
  ✅[^rerun], no timings; `:175` → Check it: `main` must block until `Shutdown` has returned before any `db.Close()`.
  Seen: `go doc net/http.Server.Shutdown` (go1.27.4) "immediately return ErrServerClosed. Make sure the program doesn't
  exit and waits instead for Shutdown to return".
- **G1 + cross-item 2 (go-indexes)** → `services-and-operations.md:53` Applies `hot path` → `check version`; `:6`
  applies-to adds "client drain of unread HTTP/1 response bodies on Close: Go ≥ 1.27"; `:90` Why now says the drain is new
  in Go 1.27 ✅[^http-pkg] ✅[^go127], the go1.27.4 limit is 256 KiB within 50 ms and a body whose `Content-Length` is
  above 256 KiB is not drained ✅[^transport-src], before Go 1.27 `Close` did not drain ✅[^go127], and the table ran on
  Go 1.27.4; new `[^go127]` reference (Rank 1) at `:263`; `[^transport-src]` Backs extended. Table numbers kept (the
  drain is time-bound; this machine's counts, CL 2 and chunked 3, are not evidence for a number). Seen: go.dev/doc/go1.27
  "HTTP/1 Response.Body now automatically drains any unread content upon being closed, up to a conservative limit";
  `go doc net/http.Response` Body text; `transport.go` `maxPostCloseReadBytes = 256 << 10`, `maxPostCloseReadTime = 50 *
  time.Millisecond`, `tryDrain := alive && resp.ContentLength <= maxPostCloseReadBytes`.
- **G2** → `services-and-operations.md:16`, `:52`, `:77` → 300 goroutines kept, split as 200 client + 100 in-process test
  server ✅[^rerun]; `:77` adds the read and write goroutine per connection ✅[^transport-src] (`go pconn.readLoop()`,
  `go pconn.writeLoop()` at transport.go:2123–2124) and the client-only count 200. Seen: in-process `+299`/`+300`,
  client-only `+200`.
- **G3** → `security.md:16`, `:58`, `:139` → `MaxBytesReader` returns a `*http.MaxBytesError` that the handler turns into a
  413; `:139` adds that `MaxBytesReader` writes no status (handler ignoring the error answered 200, connection closed)
  ✅[^rerun]. Seen: `/max 4008 -> 413 Close=true`, `/maxignore 4008 -> 200 Close=true`; `go doc net/http.MaxBytesReader`.
- **G4** → `crypto-and-tls.md:52`, `security.md:84`, row `security.md:53` → scrypt (N ≥ 2^17, r 8, p 1) when Argon2id is
  unavailable; bcrypt (work factor ≥ 10, 72-byte limit) only in legacy systems; PBKDF2 ≥ 600,000 iterations of
  HMAC-SHA-256 for FIPS ✅[^owasp-pw]. Seen on the OWASP page (all three sentences).
- **N1** → `security.md:139` → "10 MB cap" → "10 MiB (10,485,760-byte) cap" ✅[^lab]; re-run sizes added ✅[^rerun]. Was
  wrong: a 10,000,001-byte body (above 10 MB) parsed; `maxFormSize = int64(10 << 20)`; 11,534,336 bytes → `http: POST too large`.
- **N2** → `security.md:16` → "each checked in Go 1.27.4" → "eleven of them run in Go 1.27.4 and one (`GB-X3`) checked
  against the documentation only" (misleading: `GB-X3` says documentation only).
- **N3** → `security.md:164` (code) → `root.MkdirAll(filepath.Dir(f.Name), 0o755)` before `root.Create` (`// Go ≥ 1.25`);
  `:170` Evidence adds `Root.Create` without parents fails and the fixed loop extracts `sub/dir/file.txt` and stops at
  `../escape.txt` ✅[^go125] ✅[^rerun]; applies-to and `[^go125]` Backs updated. Seen: `go vet` clean; `nested: <nil>`,
  `hostile: unsafe path "../escape.txt"`; `api/go1.25.txt` `(*Root) MkdirAll`; go.dev/doc/go1.25 os list.
- **N4** → `security.md:6` and `[^lab]` (`:207`) → name `golang.org/x/crypto/x509roots/fallback`
  `v0.0.0-20261123192653-4dc4fb521066` (a separate module; same version as crypto-and-tls.md's `[^lab]`).
- **N6** → `security.md:62` → `GB-X11` Applies `service` → `check version` (by the doc's legend; `DefaultMaxHeaderValueCount`
  is Go 1.27, `api/go1.27.txt`).
- **N7** → `security.md:72` → 2^32 now cites ✅[^cipher-pkg] (`NewGCMWithRandomNonce`: "MUST NOT be used to encrypt more
  than 2^32 messages"), ✅[^lab] kept only for the 24-byte nonce; "about" dropped.
- **N8 (part)** → `crypto-and-tls.md:21` → unsourced "brute-forced at billions of guesses per second" → "a fast hash lets an
  attacker test large numbers of guesses quickly ✅[^owasp-pw]" (OWASP does not mention billions; removed as unverifiable).
- **N9** → `services-and-operations.md:57` → "within 40 to 70 ms of `SIGTERM`" → "from the first probe after `SIGTERM`"
  (the doc's own timeline at `:157` shows 80 ms; the delay is the probe interval).
- **N11** → `services-and-operations.md:124` → Mechanism → `go/standard-library/net-http.md` (connection reuse by the
  Transport); `linux/networking/tcp-connection-lifecycle.md` (`TIME-WAIT`). Was wrong: tcp-udp-and-deadlines.md covers
  neither and sends `TIME-WAIT` to the Linux doc.
- **N16** → `regexp.md:35` → "Thousands of nested, balanced `(…)`" ✅[^rerun]; Why adds "3,000 `(` with no `)` give
  `missing closing )` instead" ✅[^rerun].
- **Cross-item 1 (go-perf-errors-style)** → `regexp.md:27`, `:36` → applied in adjusted form: a note above the table that
  error texts drop Go's `error parsing regexp: ` prefix and the backticks ✅[^rerun] (true for every row, so the rows stay
  consistent), and "panic with the same text" → "panic whose message ends with the same text" ✅[^rerun]. The literal
  suggestion (prefix and nested backticks in one row only) was not used. Seen: ``error parsing regexp: missing closing ): `(` ``
  and the `regexp: Compile(…)` panic.
- **Counts** (KD-9 equal to body): security 50 → 54, services-and-operations 48 → 57, crypto-and-tls 46 → 49, regexp
  33 → 37; 0 ⚠️ in all; status stays `verified`.

## Not applied
- **G5** (`[^lab]` points to `go/lab-setup.md`; no lab programs or outputs in the repo) → needs the lab programs and
  outputs committed under `research/`, which this fix pass may not edit; the `205c7636…` digest cannot be checked here.
  Open for the PR author.
- **N5** (`security.md:123`, 153 certificates) → not wrong: it is the documented lab image's count; 148 on digest
  `6c84d962…` follows that build's `ca-certificates` package.
- **N8 (part)** (`security.md:86`, API tokens with 128+ random bits may use SHA-256) → no Rank 1–3 source found in this
  pass, and the OWASP page does not address it; the sentence carries no ✅, so counts are unaffected. Needs a source or a
  ⚠️ (which would make the doc `draft`): decision for the author.
- **N10** (`services-and-operations.md:142`, `curl -s` prints the body) → not wrong: Go's mux answers with the body
  `404 page not found`, so the check works as written.
- **N12** (`services-and-operations.md:156`, Kubernetes probe semantics) → not wrong; it points to the KB doc
  `kubernetes/workloads/pod-lifecycle-and-probes.md`. Adding a Rank 1 Kubernetes reference is an improvement, not a fix.
- **N13** (`crypto/mldsa` in the Go 1.27 package map) → scope addition.
- **N14** (`tls.MLKEM1024` opt-in since Go 1.27) → text correct; the version note is an addition (scope).
- **N15** (`(?<name>re)` since Go 1.22 in applies-to) → text correct for Go 1.27; addition backed only by a Rank 6 issue (scope).
- **Cross-item for net-http.md:58/93/113** (pre-existing, owner none) → not an owned file.
- Not re-run: Go 1.26 or earlier (no approved image), so the pre-1.27 statement rests on the Go 1.27 release notes only.
- Note: every Edit call reported a PostToolUse hook "blocking error" with no stderr; each edit was applied (checked with
  grep, `git diff` and the validator).

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → `PASS (5 warning(s))`; none in these files
(KD-6 graph-engineering-study-guide, four DD-4 deep dives).
