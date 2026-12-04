# Go best-practices lab, 2026-11-30 to 2026-12-01

The programs, scripts and raw outputs behind the `[^lab]` footnotes of the Go docs added in PR #51. They ran on a
macOS arm64 host in Docker, mostly with `--network none`, in `golang:1.27.4` pulled as
`golang@sha256:205c7636d74e0ffbe3d007162df7d74f859f5a8c8322dfb9f907977686c126cf` (built 2026-11-10; the
`golang:1.27.4` tag now resolves to a later build, so pull by digest to reproduce). Tools were installed once through
the module proxy into a volume: golangci-lint v2.15.0, staticcheck 2026.2.2, errcheck v1.30.0, benchstat, and
goimports and stringer from `golang.org/x/tools` v0.53.0. Container conventions are in `knowledge/go/lab-setup.md`.

Committed on 2026-12-03 (tracker T-165) from the lab's working folder on the Mac, which until then was the only copy.

## Folder → docs

| Folder | Backs `[^lab]` in |
|---|---|
| `errors-testing/` | `knowledge/go/best-practices/error-handling.md`, `testing.md` |
| `performance/` | `knowledge/go/best-practices/performance-and-memory.md` |
| `security/` | `knowledge/go/best-practices/security.md`, `knowledge/go/standard-library/crypto-and-tls.md` |
| `services-stdlib/` | `knowledge/go/best-practices/services-and-operations.md`, `knowledge/go/standard-library/regexp.md` |
| `style-api/` | `knowledge/go/best-practices/code-style-and-naming.md`, `package-and-api-design.md` |
| `sync-deep-dive/` | `knowledge/go/concurrency/synchronization-deep-dive.md`, `knowledge/go/best-practices/concurrency-and-synchronization.md` |
| `tooling/` | `knowledge/go/best-practices/tooling-and-ci.md`, `knowledge/go/tooling/static-analysis-and-linters.md` |

Each example folder holds its program (`main.go`, `*_test.go`, `go.mod`), the script that ran it (`run.sh`,
`lab.sh`) and its output (`out.txt` or similar). Scripts that used an absolute path to the working folder now find it
from their own location.

## What was left out, and why

- Built binaries (analyzer binaries, compiled `*.test` files) and binary profiles (`*.out` gzip profiles from
  `sync-deep-dive/k-profile/`): rebuilt by the scripts.
- The module proxy cache under `security/proxy/` and the nested git repository of `tooling/05-ci/app/.git`.
- Saved copies of web pages and Go sources used while writing (`*/sources/`, `security/sources-txt/`,
  `sync-deep-dive/go-src/`): the docs cite those pages and the Go source at tag `go1.27.4` instead.

## 2026-12-03 re-run (F10)

`tooling/06-golangci/rerun-2026-12-03.txt`: the original `sample/main.go`, re-run offline with the same image digest
and tool binaries, gave golangci-lint `4 issues: errcheck: 3, ineffassign: 1` as the docs say, and `6 issues` with
`staticcheck: 2` when `issues.uniq-by-line` is `false`. Standalone staticcheck reports SA4006 and SA4017, both at
`main.go:60`, the line ineffassign already reports, so golangci-lint's default one-issue-per-line rule hides them.
The Windows review's rebuilt file had the `TrimSpace` call on its own line, which is why it reported 5 issues
(`research/_audit/windows-review-2026-12-02/go-followup.md`, item 5).
