# Verify: go-indexes fixes (PR #51, worktree `D:\Company\ak-wt\pr51-go`), 2026-12-02

Scope: only the lines the fixer changed (`git diff` of the four owned files: 17 changed lines). No git state changed.

## Confirmed (no change needed)
- **F1** `go/index.md:10`, `knowledge/index.md:22`: re-scan of the Evidence cell of all 93 `GB-` rows (after the other groups' in-flight edits) for rows without `[^lab` or `[^rerun`: still exactly `GB-S5`, `GB-S6`, `GB-A1`, `GB-A6`, `GB-X3`. Every catalog's `[^lab]` entry names `golang:1.27.4`. Wording matches the Python row's pattern.
- **F2** `learning-path.md:113/119/124/129/135`: each row re-read on go.dev today.
  - go1.23: "The new `go mod tidy -diff` flag causes the command not to modify the files but instead print the necessary changes as a unified diff."
  - go1.24: `NewGCMWithRandomNonce`; `GOFIPS140` (module version) and the `fips140` GODEBUG ("enable FIPS 140-3 mode at runtime"); the four packages; "X25519MLKEM768 … enabled by default when Config.CurvePreferences is nil". go.dev/doc/security/fips140 confirms `GOFIPS140` also enables FIPS 140-3 mode by default, so "FIPS 140-3 mode (`GOFIPS140` at build time …)" holds.
  - go1.25: "The new CrossOriginProtection implements protections against Cross-Site Request Forgery (CSRF)".
  - go1.26: "The hybrid SecP256r1MLKEM768 and SecP384r1MLKEM1024 post-quantum key exchanges are now enabled by default."
  - go1.27: `Server.MaxHeaderValueCount`; "HTTP/1 Response.Body now automatically drains any unread content upon being closed, up to a conservative limit" (client side).
  - Target docs grep: every feature is named in its target doc (`tooling-and-ci.md` 7× `tidy -diff`, `crypto-and-tls.md` all crypto names, `security.md` CrossOriginProtection/MaxHeaderValueCount, `services-and-operations.md:90` drain on close).
  - Counts: 40 ✅ in the file, one on the status line, so 39 claims; one ⚠️, on the status line only. "Verified: 39 · Unverified: 0" is right; `last-verified` 2026-12-02 is earned (the review report re-checked the other 34 that day).
- **F4** `go/index.md:10`: `golang.org/x/text` (`vulnerability-scanning-with-govulncheck.md:263`), `golang.org/x/tools` for goimports, stringer, `go/analysis` (`tooling-and-ci.md:168`, `static-analysis-and-linters.md:125`), revive (`code-style-and-naming.md:131`). "a module proxy" is right: `security.md:209` and `crypto-and-tls.md:139` say "from a local module proxy", `modules-and-dependencies.md:289` a local file proxy.
- **F7** `knowledge/index.md`: front-matter recount in the worktree: performance 5 subtopics + 14 root docs (7 reference, 3 case-study, 2 concept, 1 how-to, 1 deep dive); bun 8 subtopics + 1 reference; ai-agents `harness-lab/` + 6 deep dives + 5 concepts + 13 references + 2 how-tos + 2 legacy; documentation 3 deep dives + 2 references + 1 how-to + 2 legacy at the root + 5 in `formats/` (no index) = 7 legacy. The new documentation summary matches `documentation/index.md` (interface standards, three CLI deep dives, VS Code link targets).
- **Dates**: `last-updated` 2026-12-02 in all four files; no new front-matter keys.
- **KB-2**: no personal names, handles or `C:\Users\<name>` paths in the added lines. "Daniele Procida" (`knowledge/index.md:58`) is a pre-existing source citation, not touched.
- **KB-13**: every removed phrase is either kept in the new text (module list, linters, RFC, OWASP, style guides) or was the wrong part ("quoted as ratios", "the Go module proxy", stale counts).

## Fixed
1. **F3 wording broader than the evidence** · `go/best-practices/index.md:10`. The fix said the conclusions are "the order of the designs and the ratios between them, since absolute times change with the machine". The concurrency catalog's Scope now limits that to "on that machine" and records an x86-64 re-run that reversed two orders (`GB-C6`, `GB-C7`); the services Scope says "the order of events is the result". New text: "…but their conclusions are the order of the designs (of events, in the services timelines) and the ratios between them on that machine; absolute times change with the machine and its load, and an x86-64 re-run reversed two of the concurrency orders (`GB-C6`, `GB-C7`)."
2. **F5 wording misleading** · `go/index.md:10`. "a few ranked style guides and engineering posts": the catalogs cite two style guides (Google, Uber) and one post (AWS Architecture Blog). "the best-practice catalogs also cite" implied the other docs cite only Go-project sources, but a reference-host scan of all `knowledge/go/` docs found Delve docs (14, `debugging-with-delve.md`, `lab-setup.md`), wazero (2), Docker docs (4), man7.org (3, `files-and-filesystems.md`, `debugging-with-delve.md`), RFC 9562 (`random-numbers-and-uuids.md`), OWASP and staticcheck/golangci-lint also in `crypto-and-tls.md` and `static-analysis-and-linters.md`, and revive docs (`code-style-and-naming.md:136-137`). New text: "; some docs also cite the documentation of the tools they run (Delve, wazero, Docker, staticcheck, errcheck, revive, golangci-lint), Linux man pages, two IETF RFCs and OWASP, and the best-practice catalogs also cite two ranked style guides (Google's and Uber's) and an engineering post."

## Notes, not fixed
- Both fixes rest on text other groups are editing right now (uncommitted): the concurrency catalog's Scope and `GB-C6`/`GB-C7` re-run rows (go-sync group) and the revive references in `code-style-and-naming.md`. If those edits are reverted, revert the matching clause here.
- `knowledge/index.md:22` still says "from the Go project's own sources (…)"; pre-existing summary wording, not raised in the review, left as is.
- A PostToolUse Edit hook reported "blocking error … No stderr output" after each edit; the edits were applied (checked with `git diff` and `Select-String`).

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: "knowledge validate: 696 docs, 66 deep dives, 187 indexes (legacy docs skipped) — 2026-12-02 … PASS (5 warning(s))". Same five warnings as before (KD-6 `ai-agents/graph-engineering-study-guide.md`, four DD-4 in `documentation/` and `software-design/`), none in the owned files.
