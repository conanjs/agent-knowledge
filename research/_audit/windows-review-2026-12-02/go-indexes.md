# Review: go-indexes (PR #51, branch kb/go-best-practices), worktree `D:\Company\ak-wt\pr51-go` @ 0e73a7a

Files: `knowledge/go/best-practices/index.md`, `knowledge/go/index.md`, `knowledge/go/learning-path.md`, `knowledge/index.md`.
Lab copy: `D:\Company\labs-windows\review\work-go-indexes\` (`run.sh` plus `t2` to `t10`).
Image: `golang:1.27.4`, `golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64. The docs' reference run used `golang@sha256:205c7636d74e…` on linux/arm64 (`go/lab-setup.md:28`).
Structural validator (`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`): PASS. Its 5 warnings are all outside `knowledge/go/`.

## Findings (most severe first)

**F1** · `knowledge/go/index.md:10` and `knowledge/index.md:22` · gap · high
- **Claim:** `go/index.md`: "Every behaviour was run in the official `golang:1.27.4` image (`lab-setup.md`)". `knowledge/index.md`, go row: "— every behaviour run in the `golang:1.27.4` image".
- **What is true:** PR #51 adds 93 practices. Five of them have no lab evidence: their Evidence cell cites only an official source.
  - `GB-S5`, `GB-S6` (style)
  - `GB-A1`, `GB-A6` (API design)
  - `GB-X3` (`subtle.ConstantTimeCompare`: "takes time independent of the contents", from the package docs only)
  The catalogs' own Scope sections limit the claim to "Every behaviour marked with the lab note" (`error-handling.md:21`, `security.md:21`, `tooling-and-ci.md:21`). `best-practices/index.md:10` says the evidence is "a run in the Go 1.27.4 lab … or a statement of an official source". The Python row of the same root index states this exception: "except the best-practice rows that rest on the documentation alone".
- **Evidence:** a PowerShell scan of the Evidence column of every `| \`GB-…\` |` row in the nine catalogs, for rows without `[^lab`. It returned exactly these five rows, for example `package-and-api-design.md | GB-A1 :: The Google Go Style Guide: the consumer defines the interface ✅[^google-decisions]; the Go blog: … ✅[^blog-compat]` and `security.md | GB-X3 :: ConstantTimeCompare takes time independent of the contents ✅[^subtle-pkg]`.
- **Suggested fix (`go/index.md:10`):** "Every behaviour was run in the official `golang:1.27.4` image (`lab-setup.md`), except the few best practices whose evidence is an official source's statement alone; the few examples that need a module or a tool …"
- **Suggested fix (`knowledge/index.md:22`):** "… and 93 best practices for production Go in nine catalogs (`best-practices/`) — every behaviour run in the `golang:1.27.4` image, except the best-practice rows that rest on an official source alone"

**F2** · `knowledge/go/learning-path.md:16` (TL;DR) and `:98-130` (Changes by release) · gap · medium
- **Claim:** TL;DR: "the language and library changes of Go 1.21 to 1.27 to the doc that explains each one". PR #51 added the 13 new docs to the stages table but added no rows to the release map.
- **What is true:** the new docs explain changes that are version-gated (their `applies-to` names the version), and the release map does not list them:
  - Go 1.23: `go mod tidy -diff` (`tooling-and-ci.md`, `GB-L5`).
  - Go 1.24: `cipher.NewGCMWithRandomNonce`; FIPS 140-3 mode (`GOFIPS140`, the `fips140` GODEBUG); the new `crypto/mlkem`, `crypto/hkdf`, `crypto/pbkdf2` and `crypto/sha3`; `X25519MLKEM768` on by default (`crypto-and-tls.md`, `security.md`).
  - Go 1.25: `http.CrossOriginProtection` (`security.md`, `GB-X8`).
  - Go 1.26: `SecP256r1MLKEM768` and `SecP384r1MLKEM1024` on by default (`crypto-and-tls.md`).
  - Go 1.27: `Server.MaxHeaderValueCount` (`security.md`, `GB-X11`); HTTP/1 response bodies drained on `Close` (`services-and-operations.md`, `GB-O2`).
  A reader who uses the map to catch up on releases does not reach the security, crypto or tooling docs.
- **Evidence:**
  - https://go.dev/doc/go1.23: "The new `go mod tidy -diff` flag causes the command not to modify the files but instead print the necessary changes as a unified diff".
  - https://go.dev/doc/go1.24: "The new `NewGCMWithRandomNonce` function returns an AEAD that implements AES-GCM by generating a random nonce during Seal"; "The new `GOFIPS140` environment variable … The new `fips140` GODEBUG setting can be used to enable FIPS 140-3 mode at runtime"; the four new crypto packages; "`X25519MLKEM768` … is enabled by default when `Config.CurvePreferences` is nil".
  - https://go.dev/doc/go1.25: "The new `CrossOriginProtection` implements protections against Cross-Site Request Forgery (CSRF)".
  - https://go.dev/doc/go1.26: "The hybrid `SecP256r1MLKEM768` and `SecP384r1MLKEM1024` post-quantum key exchanges are now enabled by default."
  - https://go.dev/doc/go1.27: "The new Server.MaxHeaderValueCount field …"; "HTTP/1 Response.Body now automatically drains any unread content upon being closed, up to a conservative limit."
  - The new docs' front matter, for example `crypto-and-tls.md:6`: "crypto/mlkem, crypto/hkdf, crypto/pbkdf2, crypto/sha3, cipher.NewGCMWithRandomNonce, GOFIPS140 and the fips140 GODEBUG: Go ≥ 1.24; X25519MLKEM768 on by default: Go ≥ 1.24; SecP256r1MLKEM768 and SecP384r1MLKEM1024 on by default: Go ≥ 1.26".
- **Suggested fix:** insert these rows after the last row of each release:
  - `| Go 1.23 | \`go mod tidy -diff\` ✅[^3] | \`go/best-practices/tooling-and-ci.md\` |`
  - `| Go 1.24 | \`cipher.NewGCMWithRandomNonce\`; FIPS 140-3 mode (\`GOFIPS140\`, \`GODEBUG=fips140\`); new \`crypto/mlkem\`, \`crypto/hkdf\`, \`crypto/pbkdf2\` and \`crypto/sha3\`; \`X25519MLKEM768\` on by default in \`crypto/tls\` ✅[^4] | \`go/standard-library/crypto-and-tls.md\`, \`go/best-practices/security.md\` |`
  - `| Go 1.25 | \`http.CrossOriginProtection\` against cross-site request forgery ✅[^5] | \`go/best-practices/security.md\` |`
  - `| Go 1.26 | \`SecP256r1MLKEM768\` and \`SecP384r1MLKEM1024\` on by default in \`crypto/tls\` ✅[^6] | \`go/standard-library/crypto-and-tls.md\` |`
  - `| Go 1.27 | \`Server.MaxHeaderValueCount\`; HTTP/1 response bodies drained on \`Close\`, up to a limit ✅[^7] | \`go/best-practices/security.md\`, \`go/best-practices/services-and-operations.md\` |`

  Then update the Verification status line to "Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: <date of the re-check>" and set `last-verified` to the same date.

**F3** · `knowledge/go/best-practices/index.md:10` · nit · high
- **Claim:** "the timings come from one busy Apple M2 laptop and are quoted as ratios."
- **What is true:** the catalogs quote absolute timings, often alongside ratios:
  - `GB-C3`: "8 CPUs: one atomic 19.2 ns, padded shards 3.2 ns, local counts 1.3 ns; shards 8 bytes apart 22.5 ns".
  - `GB-C4`: "CAS loop 54.1 ns … `Add` 19.2 ns".
  - `GB-C5`: "Reads 0.16 to 0.65 ns against 8.4 to 52.8 ns".
  - `GB-C7`: "shards 16.3 ns, `Mutex` 73.7 ns, `sync.Map` 116.3 ns".
  - `performance-and-memory.md:227`: "Marshal 3.6 µs … Unmarshal 38.2 µs".
  - The services timelines are in wall-clock milliseconds (`services-and-operations.md:21`).
  The concurrency catalog's own Scope says what the index means: "The conclusions are the order of the designs and the ratios between them; absolute nanoseconds change with the machine and its load" (`concurrency-and-synchronization.md:22`).
- **Evidence:** the lines quoted above, read in the worktree.
- **Suggested fix:** "Most lab evidence is exact (allocation counts, compiler and tool output, connection counts); the timings come from one busy Apple M2 laptop: the catalogs quote the nanoseconds measured there, but only the order of the designs and the ratios between them carry over to other machines."

**F4** · `knowledge/go/index.md:10` · nit · high
- **Claim:** "the few examples that need a module or a tool (`golang.org/x/sync`, `golang.org/x/time`, `golang.org/x/crypto`, a pure-Go SQLite driver, Delve, govulncheck, benchstat, go-cmp, staticcheck, errcheck, golangci-lint, the wazero WebAssembly runtime) downloaded a pinned version through the Go module proxy."
- **What is true:**
  - PR #51's docs also downloaded `golang.org/x/tools` v0.53.0 (goimports, stringer, and `go/analysis` for the custom analyzer) and revive v1.17.1.
  - The existing govulncheck doc downloads `golang.org/x/text` v0.3.7, v0.3.8 and v0.41.0. That omission predates PR #51.
  - `security.md` got `golang.org/x/crypto` v0.59.0 "from a local module proxy", not from the Go module proxy.
- **Evidence:**
  - `code-style-and-naming.md:6`: "staticcheck 2026.2.2 (v0.8.2), revive v1.17.1, goimports from golang.org/x/tools v0.53.0".
  - `tooling-and-ci.md:168`: "goimports and stringer from `golang.org/x/tools` v0.53.0".
  - `static-analysis-and-linters.md:6`: "golang.org/x/tools v0.53.0 (go/analysis)".
  - `security.md:209`: "`golang.org/x/crypto` v0.59.0 from a local module proxy".
  - A grep of `knowledge/go/` for `go get …@v…` found `go get golang.org/x/text@v0.3.7`.
- **Suggested fix:** "the few examples that need a module or a tool (`golang.org/x/sync`, `golang.org/x/time`, `golang.org/x/crypto`, `golang.org/x/text`, `golang.org/x/tools` (goimports, stringer and `go/analysis`), a pure-Go SQLite driver, Delve, govulncheck, benchstat, go-cmp, staticcheck, errcheck, revive, golangci-lint, the wazero WebAssembly runtime) downloaded a pinned version through a module proxy."

**F5** · `knowledge/go/index.md:10` · nit · medium
- **Claim:** "written in our own words from the Go project's own sources: the language specification, Effective Go, the memory model, the modules reference, the release notes up to Go 1.27, the standard-library documentation, the runtime source and the Go blog."
- **What is true:** the catalogs this PR adds also rest on sources outside the Go project:
  - staticcheck.dev (7 entries), golangci-lint.run (3) and the errcheck README;
  - the OWASP Password Storage Cheat Sheet (`GB-X2` parameters) and IETF RFC 9110 (`GB-O8`);
  - Google's "Go Style Decisions" (`GB-A1`, Rank 4) and the Uber Go Style Guide (`GB-C12`, Rank 4);
  - Marc Brooker's AWS Architecture Blog post (`GB-O8` "full jitter", Rank 4).
- **Evidence:** a scan of the References entries of the 13 new docs, grouped by host and publisher (PowerShell `Select-String` over `^- \[..\](https://host…) — publisher`). For example `security.md:222` cites OWASP (Rank 3), `package-and-api-design.md:154` Google (Rank 4), `concurrency-and-synchronization.md:302` Uber (Rank 4) and `services-and-operations.md:267` the AWS blog (Rank 4).
- **Suggested fix:** append to the first sentence: "…, the runtime source and the Go blog; the best-practice catalogs also cite the documentation of the linters they run (staticcheck, errcheck, golangci-lint), IETF RFCs, OWASP, and a few ranked style guides and engineering posts."

**F6** · `knowledge/go/learning-path.md:35` (stage 7), `:38` (stage 10), `:39` (stage 11) · nit · medium
- **Claim:** "Each stage lists the docs to read in order, an exercise to run in the Docker lab and a self-check" (TL;DR). PR #51 appended `static-analysis-and-linters.md` to stage 7, `regexp.md` to stage 10 and `crypto-and-tls.md` to stage 11.
- **What is true:** the Exercise and Self-check cells of those three stages were not changed, so nothing in them exercises or tests the three new docs. Stage 14 got its own exercise and self-check.
- **Evidence:** the diff `origin/main...HEAD -- knowledge/go/learning-path.md` changes only the "Read, in order" cell of rows 7, 10 and 11. Re-runs in `golang:1.27.4` confirm the behaviour each suggested addition relies on:
  - `go help test`: "That subset is: atomic, bools, buildtag, directive, errorsas, ifaceassert, nilfunc, printf, stdversion, stringintconv, and tests" (11 checks).
  - `t8`: `ReplaceAllString("bob@", "$1x")` → `""`; with `"${1}x"` → `"bobx"`.
  - `t9`: `cipher.NewGCMWithRandomNonce`: `NonceSize=0 Overhead=28 len=33 same=false` for a 5-byte message sealed twice.
- **Suggested fix:**
  - Stage 7: add "; list the vet checks `go help test` says `go test` runs and compare them with `go vet ./...`" to the exercise, and "…, and why `go test` reports fewer vet findings than `go vet`" to the self-check.
  - Stage 10: add "; replace a match with `$1x` and with `${1}x`" to the exercise, and "…, and why `$1x` expands to nothing" to the self-check.
  - Stage 11: add "; seal one message twice with `cipher.NewGCMWithRandomNonce` and compare the outputs" to the exercise, and "…, and why a random-nonce AEAD adds 28 bytes to every message" to the self-check.

**F7** · `knowledge/index.md:18`, `:26`, `:43`, `:49` · nit · high · predates PR #51 (the same rows on origin/main f55223b)
- **Claim:** the Docs column says performance has "5 subtopics + 13 root docs", bun "8 subtopics", ai-agents "4 deep dives + 5 concepts + 13 references + 1 how-to + 2 legacy", and documentation "1 how-to + 7 legacy".
- **What is true:**
  - performance: 14 root docs (7 references, 3 case studies, 2 concepts, 1 how-to, 1 deep dive).
  - bun: 8 subtopics plus a root `learning-path.md` (reference).
  - ai-agents: 6 deep dives and 2 how-tos, plus the subtopic `harness-lab/` (an `index.md` and the deep dive `lab-notebook.md`). The deep dives are context-engineering, efficient-coding-agents, harness-engineering, model-context-protocol, prompt-engineering and spec-driven-development; the how-tos are audit-agent-efficiency and measure-agent-tokens.
  - documentation: 1 how-to, 2 references and 3 deep dives besides the 7 legacy docs (2 at the root, 5 in `formats/`). Its summary also omits the interface-description docs.
- **Evidence:** a PowerShell count of the `schema:` and `type:` front matter of every root `.md` in each folder, run on the worktree, plus `git ls-tree origin/main knowledge/<topic>/` with `git show` of each file's header. The counts are the same on both.
- **Suggested fix:**
  - performance cell: "5 subtopics + 14 root docs".
  - bun cell: "8 subtopics + 1 reference".
  - ai-agents cell: "1 subtopic + 6 deep dives + 5 concepts + 13 references + 2 how-tos + 2 legacy".
  - documentation cell: "3 deep dives + 2 references + 1 how-to + 7 legacy".
  The documentation summary also needs "…, interface and command-line description standards (with three deep dives), Markdown link targets in VS Code, and format guides …".

## Cross-items

**go-security-stdlib** · `knowledge/go/best-practices/services-and-operations.md:90` (also the `GB-O2` table at `:93-98` and `applies-to` at `:6`) · gap · medium-high
- **Claim:** "when a body is closed, the Transport itself tries to read the rest asynchronously, up to a conservative limit ✅[^http-pkg]". The table shows a 10 KiB body closed unread cost only "1 to 2 new connections" in 20 requests. No Go version is given.
- **What is true:** this client-side drain is new in Go 1.27. In the go1.27.4 source it reads at most 256 KiB for at most 50 ms. On Go 1.26 and earlier, the release notes imply that a body closed unread is not drained, so small bodies also cost their connection. The practice and the 10 KiB rows therefore hold only from Go 1.27.
- **Evidence:**
  - https://go.dev/doc/go1.27: "HTTP/1 Response.Body now automatically drains any unread content upon being closed, up to a conservative limit."
  - `/usr/local/go/src/net/http/transport.go` in golang:1.27.4: `const maxPostCloseReadBytes = 256 << 10` and `const maxPostCloseReadTime = 50 * time.Millisecond`, used in `maybeDrainBody`.
  - Re-run `t10` in golang:1.27.4 (amd64), three times: "10 KiB body, close unread: 20 GETs, 1 new connections". `t5` with 1 MiB: close unread 20 new connections, drained 1 (matches the doc).
  - Not re-run on Go 1.26: no image on this machine.
- **Suggested fix (`:90`):** "**Why:** if the body is not both read to EOF and closed, the Transport may not be able to reuse the connection; since Go 1.27, closing an HTTP/1 body makes the Transport read the rest itself, up to a conservative limit (256 KiB within 50 ms in the go1.27.4 source), and before Go 1.27 it did not ✅[^http-pkg] ✅[^transport-src]." Also add to `applies-to`: "client drain of unread HTTP/1 bodies on Close: Go ≥ 1.27".

## Checked and correct

**`knowledge/go/best-practices/index.md`**: 14 claims checked.
- Front matter and TI-5: all nine rows are `reference`/`verified`, matching each catalog's front matter.
- 93 practices: counted the `GB-` rows per catalog: C 16, P 16, O 12, X 12, E 8, T 7, L 10, S 6, A 6. Each row's "Sixteen/Twelve/…" count matches.
- Every item in each Summary cell maps to a catalog row, for example "three rewrites that gain nothing" (`performance-and-memory.md:16`) and "which staticcheck and revive checks are off or do not fail by default" (`code-style-and-naming.md:16`, `:58`).
- Every catalog has the columns "Situation in the code | Practice | Applies | Evidence".
- Every catalog has an "Already covered elsewhere" table with links.
- "Apple M2 laptop" matches `concurrency-and-synchronization.md:22`.
- The Effective Go URL resolves (200). `javascript/best-practices/` exists.

**`knowledge/go/index.md`**: 10 claims checked.
- Thirteen subtopic folders, each with an `index.md`; best-practices is last.
- The two root docs and the new subtopic summaries (deep dive, `regexp`, crypto and TLS, static analysis) match the docs.
- The reference URLs return 200: spec, Effective Go, release history.
- The Related targets exist.

**`knowledge/go/learning-path.md`**: 60 claims checked. All 34 ✅ claims were re-checked against their sources.
- **Scope counts:** "61 other docs … 48 … 13": `git ls-tree` gives 48 non-index docs besides learning-path on origin/main and 61 on HEAD. The 13 new files match the list. All 13 were first committed on 2026-12-01.
- **Doc paths:** all 62 doc paths named in the doc exist, and every Go doc appears in the stages table.
- **Release map:** all 29 rows (Go 1.21 to 1.27) were confirmed against https://go.dev/doc/go1.21 through go1.27. Examples: "calling panic with a nil interface value … causes a run-time panic of type `*runtime.PanicNilError`"; "Go 1.27 now supports generic methods"; "The asynctimerchan GODEBUG setting … has been removed permanently"; "go test now invokes the stdversion vet check by default". Each target doc contains the feature (grep per row).
- **Tour map:** page names checked against `_content/tour/*.article` on golang/website master. "Slices (nine pages)", "Map literals (two pages)", "Methods (eight pages, up to Choosing a value or pointer receiver)" and "Interfaces (six pages)" match the slide lists.
- **Effective Go map:** section and subsection names match the page's table of contents. The 2009 note ("not actively updated … does not cover … generics … modules … or libraries added since") matches the Scope sentence and Takeaway 3.
- **URLs:** all nine resource URLs and the tour content URL return 200.
- **Labs re-run** (golang:1.27.4, digest above, `--network none` except `t6`). Every functional result matched; timing was not compared (shared machine, x86-64).

| Test | Claim checked | Command | Result |
|---|---|---|---|
| T1 | Stage 14 self-check: `test -z "$(gofmt -l .)"` passes on broken code | gofmt gate on a file with a parse error | `gofmt -l exit=2`; `test -z … exit=0`; fixed gate `exit=2`. Match (also matches `GB-L1`) |
| T2 | Stage 14 self-check: wrapping `io.EOF` breaks `io.ReadAll` | `go run` in `t2` | `ReadAll data="hello" err=lineReader: EOF`; unwrapped `err=<nil>`. Match |
| T3 | Stage 14 exercise: gzip `Close` error deferred away, then read back | `go run` in `t3` | with a 10-byte quota, deferred-away `err=<nil>`, sink 10 bytes, read back `unexpected EOF`; named-result version `close gzip: sink: quota exceeded`. Match. Not compared: the compressed size with a 1 MiB quota (29 bytes here for 1,000 × `a`; the doc's input is not given) |
| T4 | Stage 14 exercise: shared counter, `-cpu 1,8` | `go test -bench . -cpu 1,8 -count 3` in `t4` | direction matches: mutex 23.9–34.7 → 100–108 ns/op, atomic 8.4–10.7 → 23.9–25.3 ns/op, padded shards 8.3–10.4 → 1.5 ns/op. "Shared writes get slower as CPUs are added" holds for mutex and atomic |
| T5 | Stage 14 exercise: 1 MiB response closed unread | 20 GETs in `t5` | 20 new connections unread, 1 when drained. Match |
| T6 | Stage 9 self-check: a panic in an `errgroup` task ends the program | `golang.org/x/sync` v0.25.0 from the proxy, `go run` in `t6` | `panic: boom in task`, `exit status 2`; neither main's recover around `Wait` nor its deferred call ran. Source comment in v0.25.0 `errgroup.go`: "It is tempting to propagate panics from f() up to the goroutine that calls Wait, but it creates more problems than it solves". Match |
| T7 | Stage 1 self-check: `GOTOOLCHAIN=local` with `go 1.28` | `go build` | `go: go.mod requires go >= 1.28 (running go 1.27.4; GOTOOLCHAIN=local)`. Match |
| Stage 1 exercise | `panic(nil)` under `go 1.20` and `go 1.27` | `go run` | `go 1.20` recovers `<nil>` (DefaultGODEBUG lists overrides); `go 1.27` recovers `*runtime.PanicNilError`. Match |
| Stage 8 exercise | generic method under `go 1.26` and `go 1.27` | `go run` | `go 1.26`: `generic method requires go1.27 or later (-lang was set to go1.26; check go.mod)`; `go 1.27` compiles and prints `4`. Match |

**`knowledge/index.md`**: 6 claims checked.
- The go row (PR #51's only change) matches `go/index.md`, and "13 subtopics + 2 docs" matches the folder.
- The Docs counts of the other 38 topic rows: compared with folder contents; 34 match and four are stale (F7). Rows that say "topic index" give no count and were not counted as stale.

## Not checked
- **Go 1.26 behaviour** for the GB-O2 cross-item: no Go 1.26 image on this machine. The evidence is the Go 1.27 release notes and the go1.27.4 source.
- **Timings:** not compared (shared machine, x86-64; the docs' runs were linux/arm64 on an Apple M2). Only directions were checked (T4).
- **Saved lab outputs:** the catalogs say their programs and raw outputs "are kept with the lab notes", but no Go lab folder exists under `research/` in the worktree. Claims could be compared only with the doc text and my re-runs.
- **Content of the non-Go rows of `knowledge/index.md`:** only their structure and doc counts were checked. PR #51 does not change those rows, and their topics belong to other reviews (nest-overview owns this file for PR #44).
- **A Tour of Go and Effective Go names:** checked against the live pages and the golang/website master branch on 2026-12-02, not against a pinned revision.
- **Image digest:** `golang:1.27.4` here is `sha256:6c84d962…` (amd64). The doc's `205c7636d74e…` (arm64 reference run) was not pulled.
