# Fixes: go-indexes (PR #51, worktree `D:\Company\ak-wt\pr51-go`), 2026-12-02

Owned files: `knowledge/go/best-practices/index.md`, `knowledge/go/index.md`, `knowledge/go/learning-path.md`, `knowledge/index.md`. Nothing committed; no state-changing git command run. Cross-items for these files: none.

## Applied
- **F1 (gap)**: re-checked by scanning the Evidence cell of all 93 `GB-` rows. Exactly five have no `[^lab`: `GB-S5`, `GB-S6`, `GB-A1`, `GB-A6`, `GB-X3`.
  - `knowledge/go/index.md:10`: "Every behaviour was run in the official `golang:1.27.4` image (`lab-setup.md`)" now ends "…, except a few best practices whose evidence is an official source's statement alone".
  - `knowledge/index.md:22` (go row): now ends "— every behaviour run in the `golang:1.27.4` image, except the best-practice rows that rest on an official source alone".
- **F2 (gap)**: `knowledge/go/learning-path.md`, five rows added to "Changes by release", one after each release's last row. Each quote was re-checked on go.dev/doc/go1.23 to go1.27 on 2026-12-02, and each target doc was grepped to confirm it covers the feature.
  - `:113` Go 1.23: `go mod tidy -diff` ✅[^3] → `go/best-practices/tooling-and-ci.md`.
  - `:119` Go 1.24: `cipher.NewGCMWithRandomNonce`; FIPS 140-3 mode (`GOFIPS140` at build time, `GODEBUG=fips140` at run time); new `crypto/mlkem`, `crypto/hkdf`, `crypto/pbkdf2` and `crypto/sha3`; `X25519MLKEM768` on by default in `crypto/tls` when `CurvePreferences` is nil ✅[^4] → `crypto-and-tls.md`, `best-practices/security.md`.
  - `:124` Go 1.25: `http.CrossOriginProtection` against CSRF ✅[^5] → `best-practices/security.md`.
  - `:129` Go 1.26: `SecP256r1MLKEM768` and `SecP384r1MLKEM1024` on by default in `crypto/tls` ✅[^6] → `crypto-and-tls.md`.
  - `:135` Go 1.27: in `net/http`, `Server.MaxHeaderValueCount`; HTTP/1 response bodies drained on `Close`, up to a conservative limit ✅[^7] → `best-practices/security.md`, `best-practices/services-and-operations.md`.
  - `:162` Verification status changed from 34 to "Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02". Recount: 40 ✅ characters in the file, one of them on the status line, so 39 claims; the only ⚠️ is on the status line.
  - `:7-8`: `last-verified` and `last-updated` set to 2026-12-02. The reviewer re-checked the other 34 ✅ claims on 2026-12-02.
- **F3 (nit, misleading)**: `knowledge/go/best-practices/index.md:10`. The old text said timings "are quoted as ratios". It now says "the timings come from one busy Apple M2 laptop: the catalogs quote the times measured there, but their conclusions are the order of the designs and the ratios between them, since absolute times change with the machine and its load".
  - Checked against `concurrency-and-synchronization.md:22` and `services-and-operations.md:21`.
  - Absolute timings are quoted in `GB-C3`, `GB-C4`, `GB-C5` and `GB-C7`, and at `performance-and-memory.md:227`.
- **F4 (nit, wrong text)**: `knowledge/go/index.md:10`.
  - The module and tool list now includes `golang.org/x/text`, `golang.org/x/tools` (for goimports, stringer and `go/analysis`) and revive.
  - "through the Go module proxy" is now "through a module proxy", because `security.md:209` and `crypto-and-tls.md:139` used a local module proxy.
  - Sources checked: `code-style-and-naming.md:6` and `:131`, `tooling-and-ci.md:6`, `static-analysis-and-linters.md:6`, `vulnerability-scanning-with-govulncheck.md:263`.
- **F5 (nit, misleading)**: `knowledge/go/index.md:10`. The first sentence now continues "…; the best-practice catalogs also cite the documentation of the linters they run (staticcheck, errcheck, golangci-lint), an IETF RFC, OWASP, and a few ranked style guides and engineering posts".
  - A grouping of reference hosts found staticcheck.dev 7, golangci-lint.run 3, the errcheck README, OWASP 2, rfc-editor.org 1, google.github.io 1, uber-go 1 and aws.amazon.com 1.
  - The report's wording was "IETF RFCs". It became "an IETF RFC" because only RFC 9110 is cited.
- **F7 (nit, wrong counts, predates PR #51)**: `knowledge/index.md`. Each count was re-checked from the `schema:` and `type:` front matter of every root `.md` in each folder.
  - `:18` performance: "5 subtopics + 14 root docs". The folder has 14 root docs.
  - `:26` bun: "8 subtopics + 1 reference" (`learning-path.md`).
  - `:43` ai-agents: "1 subtopic + 6 deep dives + 5 concepts + 13 references + 2 how-tos + 2 legacy". The subtopic is `harness-lab/`.
  - `:49` documentation: the count is now "3 deep dives + 2 references + 1 how-to + 7 legacy" (2 legacy docs at the root and 5 in `formats/`). The summary now also names "interface and command-line description standards (with three deep dives), Markdown link targets in VS Code".
  - None of these lines touches PR #44's change to this file, which inserts a nestjs row after postgresql at line 33.
- **Dates**: `last-updated` in `go/index.md` and in `best-practices/index.md` is now 2026-12-02. `knowledge/index.md` already had that date. No front-matter keys were added.

## Not applied
- **F6 (nit), scope**: the exercises and self-checks of stages 7, 10 and 11 cover none of the newly appended docs. The TL;DR is still true: each stage lists docs, an exercise and a self-check. Adding exercises would be new content, not a correction.
- **F5, root index**: the go row of `knowledge/index.md:22` still says "from the Go project's own sources". The report raised F5 only for `go/index.md`, and the root row is a short summary, so its wording was left unchanged.
- **KB-2 scan**: the four files contain no user names, user handles or employer references. The vendor and product names in the root index were kept, and so was the author of the Diátaxis reference ("Daniele Procida"), which is a source citation that predates PR #51.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: "knowledge validate: 696 docs, 66 deep dives, 187 indexes (legacy docs skipped) — 2026-12-02 … PASS (5 warning(s))". The warnings are the same five as before the fixes (KD-6 `ai-agents/graph-engineering-study-guide.md`, four DD-4 re-synthesize warnings in `documentation/` and `software-design/`), all outside the owned files.
