# Verify: go-security-stdlib fixes (PR #51, worktree `D:\Company\ak-wt\pr51-go`), 2026-12-02

Scope: only the lines the fixer changed (`git diff` of the five owned files: 55 added and 47 removed lines). No git state
changed. Re-run: own new programs in `D:\Company\labs-windows\review\work-go-security-stdlib\verify\` (`main.go`, `run.sh`,
output `out.txt`), image `golang:1.27.4` digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`,
linux/amd64, Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, shared machine; container
`kbrevw-go-security-stdlib-verify` (`--rm`). `go vet` clean. Pages downloaded to `verify\web\`.

## Confirmed (no change needed)
- **E1** `crypto-and-tls.md:62/72`: default ClientHello `total=13 tls1.2=10 tls1.3=3`, curves in the stated order;
  `fips140=on` `total=6 tls1.2=4 tls1.3=2` (4 ECDHE AES-GCM, `TLS_AES_128_GCM_SHA256`, `TLS_AES_256_GCM_SHA384`), no
  `X25519`, negotiated `X25519MLKEM768`. The `[^rerun]` entry matches.
- **E2** `standard-library/index.md:10`: `go/index.md:29` lists `regexp`, cryptography and TLS; rows 29–30 exist.
- **E3** `services-and-operations.md:171`: `go doc net/http.Server.Shutdown` "immediately return ErrServerClosed. Make
  sure the program doesn't exit and waits instead for Shutdown to return"; re-run twice: `55ms Serve returned http:
  Server closed`, `307ms client got 200`, `322/329ms Shutdown returned <nil>`.
- **G1** `:53/:90/:6`: go.dev/doc/go1.27 "HTTP/1 Response.Body now automatically drains any unread content upon being
  closed, up to a conservative limit"; go1.27.4 `transport.go:2420` `maxPostCloseReadBytes = 256 << 10`, `:2425`
  `maxPostCloseReadTime = 50 * time.Millisecond`, `:2631` `tryDrain := alive && resp.ContentLength <= maxPostCloseReadBytes`.
  `check version` fits the legend (`:23`). `[^go127]` reference present.
- **G2** `:16/:52/:77`: in-process `server conns=100 goroutines +300` for both Transport kinds (two runs); server in a
  separate process `client goroutines +200` (two runs); `transport.go:2123–2124` `go pconn.readLoop()`/`go pconn.writeLoop()`.
- **G3** `security.md:16/:58/:139`: `/max body=4008 -> 413 resp.Close=true` (handler maps `*MaxBytesError`, `Limit=1024`);
  `/maxignore -> 200 resp.Close=true`; `go doc net/http.MaxBytesReader` names no status.
- **G4**: OWASP page: scrypt "minimum CPU/memory cost parameter of (2^17), a minimum block size of 8 (1024 bytes), and a
  parallelization parameter of 1"; bcrypt "For legacy systems"; PBKDF2 "600,000 or more … HMAC-SHA-256". All three texts match.
- **N1**: `request.go:1303` `maxFormSize = int64(10 << 20)`; ParseForm `<nil>` for 9,437,184, 10,000,001, 10,485,760 bytes;
  `http: POST too large` for 10,485,761 and 11,534,336.
- **N2**: `GB-X3` Evidence is "documentation only"; the other eleven rows carry `[^lab]`.
- **N3**: one archive `ok.txt`, `sub/dir/file.txt`, `../escape.txt`, `after.txt`: the doc's loop (with `MkdirAll` on
  `.` for top-level names) wrote the first two and returned `unsafe path "../escape.txt"`; nothing escaped. Without
  `MkdirAll`: `openat sub/file.txt: no such file or directory`. `api/go1.25.txt:78` `(*Root) MkdirAll`; go1.25 notes list
  `Root.MkdirAll`.
- **N4**: same module and version as `crypto-and-tls.md`'s `[^lab]`.
- **N6**: `api/go1.27.txt:281–283` `DefaultMaxHeaderValueCount = 500`, `Server.MaxHeaderValueCount`.
- **N7**: `go doc crypto/cipher.NewGCMWithRandomNonce`: "A given key MUST NOT be used to encrypt more than 2^32 messages".
- **N8** `crypto-and-tls.md:21`: OWASP "allow attackers to perform large numbers of guesses quickly"; "billions" is not on the page.
- **N9**: the `:157` timeline (SIGTERM 490 ms, first probe 570 ms `readyz=503`) backs "from the first probe after `SIGTERM`".
- **N11**: `net-http.md` covers reuse; `linux/networking/tcp-connection-lifecycle.md` covers `TIME-WAIT`.
- **N16 + cross-item 1** `regexp.md`: every row's full text has the `error parsing regexp: ` prefix and backticks;
  balanced 3,000 → `expression nests too deeply`; 3,000 `(` → `missing closing )`; `MustCompile("(")` panic
  ``regexp: Compile(`(`): error parsing regexp: missing closing ): `(` ``.
- **Counts**: body ✅/⚠️ = 54/0, 49/0, 37/0 (services 57/0 before my fix); equal to the status lines. Dates 2026-12-02.
- **KB-2**: no personal names, handles or `C:\Users\<name>` paths in the added lines.

## Fixed
1. **Wording broader than the evidence** · `services-and-operations.md:90`. "so before Go 1.27 `Close` did not drain
   and only a body read to EOF gave its connection back ✅[^go127]": the release notes say only that the drain is new.
   Checked go1.26.11 `transport.go:2417–2461`: `Close` before `EOF` calls `earlyCloseFn`, which sends `false` on
   `waitForBodyRead`, so `alive` becomes false. New text: "…so before Go 1.27 `Close` did not drain ✅[^go127]; in the
   go1.26.11 source a body closed before `EOF` takes its connection out of reuse, so only a body read to EOF gave its
   connection back ✅[^transport-src-126]." New Rank 1 reference `[^transport-src-126]` (github.com/golang/go/blob/go1.26.11/…,
   HTTP 200). Count 57 → 58.
2. **KB-13, correct content erased** · `services-and-operations.md:175`. The fix dropped "deferred closes run in reverse
   order of their `defer` lines, so `defer db.Close()` must come before (above) the code that waits for `Shutdown`",
   which is right when the wait is deferred. Appended: "; deferred calls run in reverse order of their `defer` lines,
   so when that wait is itself deferred, `defer db.Close()` must come before (above) it." (no ✅, as before).
3. **Note incomplete** · `regexp.md:27`. The two 3,000-level rows also leave out the pattern Go appends (``…too deeply:
   `((((…a))))` ``). Added "; for the two 3,000-level patterns they also leave out that text, which is the whole pattern",
   and the `[^rerun]` result now says each error is followed by the whole pattern in backticks.
4. **Backs line** · `crypto-and-tls.md:149`. `[^owasp-pw]` now also backs "Problem (fast hashes allow many guesses quickly)".
5. **Re-run record vs claim** · `services-and-operations.md:260`. `[^rerun]` showed `+299` for one Transport kind while
   the text says 300; added "A verification re-run the same day, same image and machine, gave `+300` for both Transport
   kinds in two runs, `+200` client-only, and the same shutdown order."

## Notes, not fixed
- Not-applied items (G5, N5, N8 security part, N10, N12–N15, net-http cross-item) left as the fixer decided; `security.md:86`
  (API tokens and SHA-256) still has no source and no ✅: open for the author.
- Go 1.26 and earlier were not run (no approved image); item 1 rests on the go1.26.11 source text.
- Every Write/Edit reported a PostToolUse hook "blocking error" with no stderr; the edits were applied (checked with
  `Select-String`, the count script and the validator).

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: "knowledge validate: 696 docs, 66 deep dives,
187 indexes (legacy docs skipped) — 2026-12-02 … PASS (5 warning(s))". Same five warnings (KD-6
`ai-agents/graph-engineering-study-guide.md`, four DD-4), none in the owned files.
