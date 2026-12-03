# Follow-up: the 14 findings the fix pass did not apply (PR #51), 2026-12-02

The fix pass left 14 findings unapplied (`go-*-fixes.md`, "Not applied"). This pass gathered the evidence for each one on
the Windows machine and then applied the fix, added the scope the finding asked for, or kept the text and recorded why.
V asked for it in chat on 2026-12-02.

## Machine, toolchain and rules
- **Native runs:** Windows 11 Pro 10.0.26300 x64, Intel i7-10750H, labelled "Windows 11 x64 native, Go 1.27.4".
  Smart App Control was off, so binaries built on this machine ran natively. Earlier the same day they were blocked
  while it was on, which is why the review ran every lab in containers.
- **Go:** the official `go1.27.4.windows-amd64.zip` from go.dev/dl, at
  `%LOCALAPPDATA%\Programs\go-lab\1.27.4`. Its SHA-256 `178ab98950ac69ab25069307dc6ade79f3816e414cce95b4da166a115cde1e7e`
  matched the value in `https://go.dev/dl/?mode=json&include=all`. `go version` printed `go1.27.4 windows/amd64`.
  `GOTOOLCHAIN=local`, except for N15, where the go command downloaded the official go1.21.13 and go1.22.0 toolchains for
  windows/amd64 and checked them against the Go checksum database.
- **cgo natively:** `go env CGO_ENABLED` printed `0`, because no C compiler is installed. So `-race` and cgo checks ran in
  the container.
- **Tools:** pinned at the versions the docs name and built natively with `go install`: golangci-lint v2.15.0 (built with
  go1.27.4), staticcheck 2026.2.2 (v0.8.2) and errcheck v1.30.0.
- **Linux comparisons:** `golang:1.27.4`, index digest `sha256:6c84d962…bd5`. The first lab's image was pulled by its
  digest `golang@sha256:205c7636d74e0ffbe3d007162df7d74f859f5a8c8322dfb9f907977686c126cf`. Containers were named
  `kbrevw-go-followup-*`, ran with `--rm` and `--network none`, and none are left.
- **Programs and outputs:** `go-followup-lab/`, one folder per finding, with the outputs in `go-followup-lab/out/`.
  The docs cite them through a new local-artifact reference, `[^followup]`, in each doc that uses them.
- **Timing:** none of the 14 findings needs a timing, and no doc claim below rests on one. One optional benchmark is
  prepared under "Quiet-pass timing commands".
- **KB-13:** no correct content was removed. The one removed unit, the 35 analyzer names in
  `static-analysis-and-linters.md`, is a true duplicate and is now linked (F19).

## Result per finding

| # | Finding | Group | Outcome |
|---|---|---|---|
| 1 | P6 open-coded defer conditions | go-perf-errors-style | extended |
| 2 | F14 `-s` implies `-w` | go-api-test-tooling | applied |
| 3 | F15 (second half) `-tags netgo,osusergo` | go-api-test-tooling | extended |
| 4 | F19 duplicated analyzer lists (KB-8) | go-api-test-tooling | applied (vet list linked) |
| 5 | F10 re-run of the original lint file | go-api-test-tooling | unchanged (native evidence added) |
| 6 | G5 lab programs not in the repository | go-security-stdlib | unchanged (digest checked) |
| 7 | N5 153 certificates | go-security-stdlib | applied, in a corrected form |
| 8 | N8 API tokens with SHA-256 | go-security-stdlib | applied (source found) |
| 9 | N10 `curl -s` prints the body | go-security-stdlib | unchanged |
| 10 | N12 Kubernetes probe semantics | go-security-stdlib | applied (Rank 1 source) |
| 11 | N13 `crypto/mldsa` | go-security-stdlib | extended |
| 12 | N14 `tls.MLKEM1024` opt-in since Go 1.27 | go-security-stdlib | extended |
| 13 | N15 `(?<name>re)` since Go 1.22 | go-security-stdlib | extended |
| 14 | F6 learning-path exercises for the new docs | go-indexes | extended |

Totals: 5 applied, 6 extended, 3 unchanged.

### 1. P6 · `performance-and-memory.md` `GB-P12` · extended
- **Finding:** "Move the body into a function so each `defer` is open-coded" is necessary but not sufficient. The fix pass
  kept the text because it was correct and the other conditions were additions.
- **Ran:**
  - Read the go1.27.4 compiler source:
    - `ssagen/ssa.go:396-432`: `hasOpenDefers` needs `base.Flag.N == 0`, and is off under `instrumentEnterExit` (race), with
      a result parameter not on the stack, and when `NumReturns*NumDefers > 15`.
    - `ssa.go:1712-1721`: `-d=defer` prints `open-coded`, `stack-allocated` or `heap-allocated` from that decision.
    - `walk/stmt.go:110-119`: a loop `defer` turns off open coding for the function.
    - `walk/assign.go:239`: `NumReturns` counts walked `return` statements.
  - Native programs `p6`, `p6b` and `p6c` built with `-gcflags=-d=defer`, and with `-gcflags='-N -d=defer'`;
    `testing.AllocsPerRun(1000, …)`.
  - `go build -race` natively, and `-race -gcflags=-d=defer` in `golang:1.27.4`.
- **Result:**

  | Case | `-d=defer` | Allocations |
  |---|---|---|
  | 1 `defer` | open-coded | 0 |
  | 8 defers | open-coded | 0 |
  | 9 defers | stack-allocated | 0 |
  | 1 `defer` at the top and 1 in a loop | top: stack-allocated; loop: heap-allocated | 1 (1 iteration), 10 (10) |
  | 2 defers × 7 returns (14), `switch` | open-coded | 0 |
  | 2 defers × 8 returns (16), `if` chain | stack-allocated | not measured |
  | 3 defers × 6 returns (18) | stack-allocated | not measured |
  | 1 `defer` × 16 bare returns | stack-allocated | not measured |
  | 2 defers × 8 returns, `switch x` whose cases return the constants 0 to 6 | **open-coded** (counter-case) | 0 |
  | the same with a tagless `switch` returning `y + k` | stack-allocated | not measured |
  | named result whose address escapes | stack-allocated | 1 (the result) |
  | any function built with `-N` | stack-allocated | the same as without `-N` |
  | any function built with `-race` (container) | stack-allocated | the same |

  - Natively, `-race` gave `go: -race requires cgo; enable cgo by setting CGO_ENABLED=1`.
  - The `switch` of constant results is a counter-case to a plain reading of returns × defers > 15. The compiler most
    likely rewrites that `switch` before it counts the returns. That cause was not confirmed, so the doc states only
    what was seen. (Verify pass: confirmed, see "Verify pass" below.)
- **Change:**
  - Why: the extra conditions ✅`[^walkstmt-src]` ✅`[^ssa-src]` (new Rank 1 references), and the fact that a defer that
    is not open-coded is stack-allocated and allocated nothing ✅`[^followup]`.
  - Evidence: the native table, including the counter-case, plus the container `-race` result.
  - Check it: also look for `stack-allocated defer`.
  - Catalog row: "is open-coded" became "can be open-coded (`GB-P12` lists the other conditions)".
  - Count 72 → 76.

### 2. F14 · `tooling-and-ci.md` `GB-L8` · applied
- **Finding:** `-s` implies `-w`, so `-s` alone gives the same binary. The fix pass kept the text because it was not wrong.
- **Ran:**
  - `go doc cmd/link` natively: "-s Omit the symbol table and debug information. Implies the -w flag, which can be negated
    with -w=0."
  - The `f14` program built five ways. Its own `debug/pe` reader counted the `.debug_*` sections and the COFF symbols.
- **Result:**

  | Build | Bytes | `.debug_*` sections | COFF symbols |
  |---|---|---|---|
  | plain | 2,909,696 | 8 | 3,031 |
  | `-s` | 1,939,456 | 0 | 0 |
  | `-s -w` | 1,939,456 | 0 | 0 |
  | `-w` | 2,077,184 | 0 | 3,031 |
  | `-s -w=0` | 2,771,968 | 8 | 0 |

  - `go tool nm` printed `no symbols` for the `-s` and `-s -w` builds.
  - Those two files differ in 605 bytes; `go version -m` shows the two `-ldflags` settings, and `go tool buildid` two
    different build IDs.
- **Change:**
  - Why now says that `-s` implies `-w`, which `-w=0` negates ✅`[^link-doc]`, and gives the native sizes
    ✅`[^followup]`.
  - The `-s -w` recommendation and the first lab's numbers are kept.
  - The `[^link-doc]` Backs line was extended.

### 3. F15 (second half) · `tooling-and-ci.md` `GB-L9` · extended
- **Finding:** the doc does not mention that `-tags netgo,osusergo` keeps a cgo build static. The fix pass treated this as
  scope.
- **Ran:**
  - In `golang:1.27.4` with `CGO_ENABLED=1`, a program that calls `net.LookupHost` and `user.Current`, built four ways and
    checked with `ldd` (`f15/run.sh`).
  - `go doc net` and `go doc os/user` (the `netgo` and `osusergo` paragraphs).
- **Result:**
  - Plain build: `libc.so.6`.
  - `-tags netgo` alone: `libc.so.6`.
  - `-tags netgo,osusergo`: `not a dynamic executable`. It still resolved `[127.0.0.1 ::1]` and found the user;
    `go version -m` recorded `-tags=netgo,osusergo` and `CGO_ENABLED=1`.
  - `CGO_ENABLED=0`: static.
- **Change:**
  - Catalog row (Practice and Evidence), Lookup note Evidence and Why, and the takeaway.
  - New Rank 1 references `[^net-pkg]` and `[^user-pkg]`.
  - Not added: natively, Go disables cgo when no C compiler is found (`CGO_ENABLED=0` here). That is outside `GB-L9`,
    which is about Linux images.

### 4. F19 · `static-analysis-and-linters.md:50` · applied (vet list linked)
- **Finding:** KB-8. The vet, `go test` and fixer lists repeat `go/tooling/go-command-and-build-reference.md`. The fix pass
  applied nits only when they were wrong.
- **Ran:** natively, `go tool vet help`, `go help test` and `go tool fix help`, compared with both docs
  (`out/f19-native.txt`).
- **Result:**
  - 35 vet analyzers, in the same names and order as both docs.
  - The `go test` subset: the same 11.
  - 26 fixers.
- **Change:**
  - The 35-name list was replaced by the count, "all run by default", and a link to the reference doc's
    "`go vet` analyzers" table, which also gives each analyzer's purpose. KB-13 reason: a true duplicate, now linked.
  - Added: "the same 35 names on Windows 11 x64 native" ✅`[^followup]`.
  - Kept: the 11-name `go test` row, because it is short and the doc's Problem and Edge cases depend on it (KB-8 allows a
    short summary next to the link), and the `go fix` row, which already lists only examples.

### 5. F10 · `tooling-and-ci.md:92`, `static-analysis-and-linters.md:95` · unchanged (native evidence added)
- **Finding:** "golangci-lint reported 4 issues" with no staticcheck issue could not be reproduced, because the first
  lab's file is not saved. The fix pass kept the 4 and added the rebuilt-file result.
- **Ran:**
  - Searched this machine for the first lab's programs: only the reviewer's rebuilds under
    `D:\Company\labs-windows\review\` exist. The Mac lab files are not here.
  - Ran the rebuilt `lint.go` natively with the pinned tools (`f10`, `out/f10-native.txt`).
- **Result:**
  - `go vet`: exit 0.
  - errcheck: the 3 dropped errors.
  - staticcheck: SA4006 and SA4017.
  - golangci-lint: `5 issues: errcheck: 3, ineffassign: 1, staticcheck: 1`, and 6 with `uniq-by-line: false`.
  - These are the same as the linux/amd64 re-run.
- **Change:**
  - The original "4 issues" stays: it was measured, and the file it ran on is lost.
  - One sentence in each doc says that the native build gave the same 5 and 6 issues ✅`[^followup]`.
  - To settle the 4, the first lab's `lint.go` is needed from the Mac.

### 6. G5 · `[^lab]` in all four security-group docs · unchanged (digest checked)
- **Finding:** the lab programs and raw outputs behind `[^lab]` are not in the repository, and the digest `205c7636…`
  could not be checked.
- **Ran:**
  - `docker buildx imagetools inspect golang@sha256:205c7636…126cf`: an OCI index on Docker Hub, linux/amd64 manifest
    `sha256:2cd7e1eb…ac61`.
  - Annotations: `org.opencontainers.image.version 1.27.4-trixie`, `created 2026-11-10T18:19:29Z`.
  - Pulled it by digest.
- **Result:**
  - The digest is real: an earlier build of the same `golang:1.27.4` tag. The tag now resolves to `6c84d962…`.
  - The programs are not on this machine, so they cannot be committed from here.
- **Change:**
  - No doc text changed.
  - This pass's own programs and outputs are committed under `go-followup-lab/`, so every new `[^followup]` claim can be
    re-run.
  - Still open for the PR author: commit the first lab's programs and outputs from the Mac.

### 7. N5 · `security.md:123` `GB-X6` · applied, in a corrected form
- **Finding:** 153 certificates; the review saw 148 on digest `6c84d962…`. The fix pass kept the 153 and blamed a later
  build of the tag.
- **Ran:**
  - The first lab's own digest, `205c7636…`, as linux/amd64 and as linux/arm64 (emulated), plus `6c84d962…`.
  - In each: `dpkg-query -W ca-certificates`, `grep -c "BEGIN CERTIFICATE" /etc/ssl/certs/ca-certificates.crt`, and a
    Go 1.27.4 program printing `len(x509.SystemCertPool().Subjects())` (`n5`, `out/n5-*.txt`).
- **Result:**
  - Both architectures of the first lab's image: `ca-certificates 20250419+deb13u1`, 148 PEM blocks.
  - `SystemCertPool`: 148 in both image builds.
  - So the fix pass's explanation (a later build) is wrong. The 153 is not the image's own count, and its cause in the
    first lab was not found.
- **Change:**
  - The 153 is kept (measured in that lab) ✅`[^lab]`.
  - Added: the same digest gives 148 on both architectures, as does the later build ✅`[^followup]`; the cause of the
    5 extra certificates was not found; check the count in the image you ship.

### 8. N8 (`security.md` part) · `security.md:86` `GB-X2` Exceptions · applied (source found)
- **Finding:** "API tokens with 128+ random bits can use a fast hash such as SHA-256" had no source.
- **Ran:** opened NIST SP 800-63B-4 (https://pages.nist.gov/800-63-4/sp800-63b.html; title, date and DOI from
  csrc.nist.gov/pubs/sp/800/63/b/4/final: "Digital Identity Guidelines: Authentication and Authenticator Management",
  July 2025).
- **Result:** Sec. 3.1.2.2 Look-Up Secret Verifiers says:
  - "All look-up secrets SHALL be stored in a hashed form using an approved hashing function."
  - Those shorter than 112 bits "SHALL be stored in a salted and hashed form using a suitable password hashing scheme".
- **Change:**
  - The sentence is kept. Added: NIST sets the same split for look-up secrets ✅`[^nist-63b]` (new Rank 1 reference).
  - The doc says "look-up secrets", because NIST does not name API tokens.

### 9. N10 · `services-and-operations.md:142` `GB-O5` Check it · unchanged
- **Finding:** `curl -s` prints the body, not the status code.
- **Ran:** the native `n10` program, with an own `ServeMux` for the public port and `DefaultServeMux` with `net/http/pprof`
  and `expvar`. Probed with `curl.exe` 8.22.0 (Windows).
- **Result:**
  - Public port, `/debug/vars` and `/debug/pprof/`: `curl -s` printed `404 page not found`;
    `-o NUL -w '%{http_code}'` printed `404`.
  - `DefaultServeMux`: `200` on both paths.
- **Change:** none. The check works as written, because Go's mux answers 404 with that body.

### 10. N12 · `services-and-operations.md:156` `GB-O6` Why · applied (Rank 1 source)
- **Finding:** a Kubernetes claim with no source.
- **Ran:** opened https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/ ("Liveness,
  Readiness, and Startup Probes").
- **Result:**
  - For liveness: "the kubelet restarts that container".
  - For readiness: "the EndpointSlice controller removes the Pod's IP address from the EndpointSlices of all Services that
    match the Pod".
- **Change:** both mechanisms added with ✅`[^k8s-probes]` (new Rank 1 reference). The KB link is kept.

### 11. N13 · `crypto-and-tls.md` job-to-package map · extended
- **Finding:** Go 1.27's `crypto/mldsa` is missing.
- **Ran:**
  - Opened go.dev/doc/go1.27: "The new crypto/mldsa package implements the post-quantum ML-DSA signature scheme specified
    in FIPS 204"; "crypto/tls now supports ML-DSA signatures in TLS 1.3".
  - `go doc crypto/mldsa`.
  - The native `n13` program.
- **Result:** ML-DSA-65 signature of 3,309 bytes; `Verify` returned `<nil>`; after one flipped bit it returned
  `mldsa: invalid signature`.
- **Change:**
  - Sign row of the map.
  - How it works item 5 ✅`[^go127]` ✅`[^followup]`; new `[^go127]` reference.
  - `applies-to`.
  - `learning-path.md`: a new Go 1.27 row in the release map ✅`[^7]`.

### 12. N14 · `crypto-and-tls.md:114` Edge case · extended
- **Finding:** `tls.MLKEM1024` exists only since Go 1.27 and is opt-in.
- **Ran:** go.dev/doc/go1.27 ("The MLKEM1024 key exchange is now supported. It can be enabled by adding it to
  Config.CurvePreferences."), and the native `n14` program (`httptest` TLS server and client).
- **Result:**

  | Server `CurvePreferences` | Client `CurvePreferences` | Result |
  |---|---|---|
  | default | default | TLS 1.3, `X25519MLKEM768` |
  | default | `[MLKEM1024]` | `remote error: tls: handshake failure` |
  | `[MLKEM1024 X25519]` | `[MLKEM1024]` | TLS 1.3, `MLKEM1024` |
  | `[MLKEM1024]` | default | `remote error: tls: handshake failure` |

- **Change:** How it works item 4; the Edge-case Why now says "since Go 1.27, used only when listed in
  `CurvePreferences`, on both sides"; `applies-to`.

### 13. N15 · `regexp.md:33`, `:53`, `applies-to` · extended
- **Finding:** `(?<name>re)` arrived in Go 1.22, and both rows depend on the version.
- **Ran:**
  - The native `n15` program under go1.21.13, go1.22.0 and go1.27.4.
  - Read `src/regexp/syntax/doc.go` in both downloaded toolchains, and on GitHub at the tags go1.21.13 and go1.22.0.
  - go.dev/doc/go1.22 does not mention regexp.
- **Result:**
  - go1.21.13: `(?<year>…)` and `(?<!a)b` both gave `invalid or unsupported Perl syntax: (?<`.
  - go1.22.0 and go1.27.4: `(?<year>…)` worked; `(?<!a)b` gave `invalid named capture`.
  - `doc.go` lists `(?<name>re)` from go1.22.0 on.
- **Change:**
  - `applies-to` adds "Go ≥ 1.22" for both behaviours.
  - The lookbehind row's Why adds "since Go 1.22" and the Go 1.21.13 error ✅`[^syntax-122-src]` ✅`[^followup]`.
  - The named-groups header says `(?<month>…)` needs Go 1.22.
  - New Rank 1 reference: `doc.go` at go1.22.0, which also links go1.21.13.
  - The fix pass's objection (only a Rank 6 issue) no longer applies: the source file at the release tag is Rank 1.

### 14. F6 · `learning-path.md` stages 7, 10, 11 · extended
- **Finding:** the exercises and self-checks of these stages did not cover the docs that PR #51 appended to them.
- **Ran:** native checks of what each new exercise relies on:
  - `f6vet`: `go vet ./...` reported `result of fmt.Sprintf call not used` and `passes lock by value`, exit 1, while
    `go test ./...` printed `ok`, exit 0.
  - `f6`: `$1x` → `", "`, `${1}x` → `"annx, bobx"`; `NewGCMWithRandomNonce` → `NonceSize=0 Overhead=28`, a 5-byte
    message sealed to 33 bytes, two seals differ.
- **Change:** one exercise and one self-check clause in each of stages 7, 10 and 11. Each answer is in the stage's new
  doc (`static-analysis-and-linters.md`, `regexp.md`, `crypto-and-tls.md`). Count 39 → 40 because of the new N13 release
  row.

## Related items seen, not in the 14
- `go/tooling/go-command-and-build-reference.md:16` still says "26 `go fix` modernizers", and `:53` does not say that
  `-s` implies `-w`. That file is not part of PR #51, so it was not edited. Natively, `go tool fix help` lists 26
  fixers, among them `buildtag`, `hostport`, `inline` and `plusbuild`, which are not modernizers.
- `tooling-and-ci.md:76` (`GB-L2` Prefer) still shows a bare `goimports … -l .` "in CI"; the verify pass added the
  gate form to Check it. Not changed here. (Fixed in the verify pass of this follow-up, below.)
- The cross-item for `go/standard-library/net-http.md` is pre-existing and outside PR #51.

## Counts and front matter
- Verification status (✅ in the body, 0 ⚠️):

  | Doc | Before | After |
  |---|---|---|
  | `performance-and-memory.md` | 72 | 76 |
  | `tooling-and-ci.md` | 50 | 57 |
  | `static-analysis-and-linters.md` | 43 | 45 |
  | `security.md` | 54 | 56 |
  | `services-and-operations.md` | 58 | 59 |
  | `crypto-and-tls.md` | 49 | 55 |
  | `regexp.md` | 37 | 39 |
  | `learning-path.md` | 39 | 40 |

- `last-verified` and `last-updated` stay 2026-12-02.
- Each doc that cites a native or follow-up run gained an `applies-to` note.
- No new front-matter keys.

## Quiet-pass timing commands (optional, not run)
No doc claim needs them. They measure how much open coding saves, which `GB-P12` does not claim. Run them alone on a
quiet machine, from `go-followup-lab/p6` in PowerShell with the native Go 1.27.4 on `PATH`:

```powershell
$env:GOTOOLCHAIN = 'local'
go test -run '^$' -bench . -count 10 -benchtime 1s | Tee-Object p6-bench.txt
```

- Expected run time: about 70 s (5 benchmarks × 10 runs × about 1.2 s, plus the build).
- Compare `BenchmarkEight` (8 defers, open-coded) with `BenchmarkNine` (9 defers, stack-allocated).
  `BenchmarkReturns7` and `BenchmarkReturns8` are both open-coded (`returns8` is the `switch` counter-case above), so
  they are no open-coded against stack-allocated pair. To measure the return-count rule, first add a variant with an
  `if` chain, like `ifs8` in `p6b`.
- Smoke test today (`-benchtime=1x`, not a timing): all five ran.
- **Ran on 2026-12-03**, alone on a quiet machine, Windows 11 x64 native (Smart App Control off), Go 1.27.4: output
  `go-followup-lab/out/p6-bench-native.txt` (60.951 s). `BenchmarkEight` 19.90–20.83 ns/op, `BenchmarkNine`
  140.9–147.8 ns/op; `BenchmarkReturns7` 5.926–6.319 and `BenchmarkReturns8` 6.175–6.408 (both open-coded, as above).
  Recorded in `performance-and-memory.md` `GB-P12` as `[^quiet]`.

## Checks
- `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: PASS, with the same 5 warnings as before
  (KD-6 and 4 × DD-4 in unrelated docs).
- `pnpm run verify-before-commit`: see the commit message.

## Verify pass (2026-12-03)
A fresh agent checked only what commit `a658cea` changed, plus the `GB-L2` Prefer line.

- **Re-run, all matched:** natively (Go 1.27.4) `p6`, `p6b`, `p6c`, `f14`, `n13`, `n14`, `f6`, `f6vet`; in containers
  `f15`, and `n5` on the first lab's digest for linux/amd64 and linux/arm64. The one difference: the `-s` and `-s -w`
  binaries of `f14` differed in 603 bytes when built in another folder, not 605.
- **Sources opened, all matched:** the go1.27.4 compiler source (`ssagen/ssa.go`, `walk/stmt.go`, `walk/walk.go`,
  `walk/assign.go`), `go doc` for `cmd/link`, `net`, `os/user`, `crypto/mldsa` and `crypto/tls`, `go tool vet help`,
  `go help test`, go.dev/doc/go1.27, NIST SP 800-63B-4 Sec. 3.1.2.2 (and its CSRC page, "Date Published: July 2025"),
  the Kubernetes probes page, `regexp/syntax/doc.go` at go1.21.13 and go1.22.0, and `crypto/tls/common.go` at go1.26.0
  (no pure `MLKEM1024` there).
- **F19 (KB-13):** a true duplicate. The reference doc's "`go vet` analyzers" table has the same 35 names, each with its
  purpose, under "all run by default".
- **Fixed:**
  - `performance-and-memory.md` `GB-P12`:
    - Evidence said `-N` and `-race` made "every `defer`" stack-allocated. The loop's `defer` stayed heap-allocated
      (`out/p6-native.txt`, `out/p6-linux-race.txt`), so it now says "every `defer` outside the loop".
    - The counter-case cause is confirmed: `walk/switch.go` `tryLookupTable` replaces the cases of an integer `switch`
      whose bodies are a single `return <int constant>` with a lookup table and one `return`, so fewer returns are
      counted ✅`[^switch-src]`.
    - "A `defer` not open-coded and not in a loop is stack-allocated" now cites `escape/call.go`, which marks a
      top-level `defer` `EscNever` to "force stack allocation of defer record" ✅`[^escape-src]`.
    - Count 76 → 79.
  - `tooling-and-ci.md`:
    - `GB-L2` Prefer: `out=$(go tool goimports -local <module path> -l .) && test -z "$out"`, with the reason it keeps
      standard error out of `$out` ✅`[^rerun]` ✅`[^followup]`. The run (`gl2/gl2.sh`, `out/gl2-linux.txt`) showed
      that the `GB-L1` form with `2>&1` fails a clean tree on an empty module cache, because `go run` and `go tool`
      print `go: downloading` lines.
    - `GB-L9`: `-tags netgo,osusergo` gives a static binary only when `net` and `os/user` are the program's only cgo
      users; the catalog row and the takeaway now say so.
    - The `[^followup]` entry records the 603-byte rebuild and the goimports gate run (4).
    - Count 57 → 59.
  - `security.md` `[^followup]` entry: the creation date 2026-11-10 belongs to the image's linux/amd64 and linux/arm64
    manifests, not to the index, which has no annotations.
- **Personal data:** none in the diff or the lab outputs. The lab folder holds only sources, `go.mod` files, configs and
  text outputs.
