# Lab folder `review`: the reviewers' work folders of the Windows review (2026-12-02 and 2026-12-03)

Copied on 2026-12-03 from `D:\Company\labs-windows\review\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. `../README.md` describes the review (PR #51, Go best practices; PR #44, NestJS 12) and its passes; the reports, briefs and the Go follow-up lab are already in `..`, and the NestJS probes and outputs in `research/nestjs/review-lab-2026-12-02/`.

Runs: 2026-12-02, 09:00 to 17:02 UTC, and one NestJS fix on 2026-12-03 at 01:02 UTC (file times); Windows 11 Pro 10.0.26300 x64, linux/amd64 containers in passes 1 to 3, native runs in the follow-ups (Go 1.27.4, Node.js 24.22.1).

## What each work folder holds

| Folder | Pass | Backs (report in `..`) |
|---|---|---|
| `work-go-api-test-tooling/` (`apilab`, `cilab`, `salab`, `testlab`, `fixlab`, `verifylab`) | Review, fix and verify of the Go API, testing and tooling docs: the test modules, each `run.sh` and its `out.txt`, `install-tools.log` | `go-api-test-tooling*.md` |
| `work-go-indexes/` | The Go index docs' snippets `t2` to `t10` and `run.sh` | `go-indexes*.md` |
| `work-go-perf-errors-style/` | The performance, errors and style probes (`perf/`, `errs/`, `json*/`, `style/`) | `go-perf-errors-style*.md` |
| `work-go-security-stdlib/` | The security and standard-library lab (`lab/`, `fix/`, `verify/`, `fipstest/`, `urls.sh`) | `go-security-stdlib*.md` |
| `work-go-sync/` | The synchronization lab (`lab/`: benchmarks, race, leak, deadlock, ticker and HTTP probes with their `out-*.txt`), `atomicasm/` | `go-sync*.md` |
| `work-go-followup/` | The native follow-up programs (`f*`, `n*`, `p*`) and `out/`; the rest is in `../go-followup-lab/` | `go-followup.md` |
| `work-nest-overview/`, `work-nest-fundamentals/`, `work-nest-fundamentals-verify/`, `work-nest-concurrency/`, `work-nest-concurrency-fix/`, `work-nest-concurrency-verify/`, `work-nest-sync/` | The NestJS review, fix and verify passes: lab sources, `package.json` and lock files, scripts, outputs (`out-fix/`) | `nest-*.md` |
| `work-nest-followup/` | The native follow-up: `run-native.ps1`, `run-probes.ps1`, the lock files of each probe project, the `npm` version notes, `verify-before-commit*.txt`; the probes and outputs are in `research/nestjs/review-lab-2026-12-02/` | `nest-followup.md` |
| `first-session-docs.patch` | A diff of two knowledge docs (`ai-agents/claude-code-usage-reference.md`, `js-runtime/windows-home-links-and-modes.md`) from the first session on this machine, kept in the folder | |

## Files

- Programs and scripts, as plain files (274): Go sources, `go.mod`/`go.sum`, `run.sh` scripts, NestJS TypeScript sources and `package.json`, PowerShell runners, the patch.
- `out.tar.gz` (79 files, 856 KB unpacked): every output (`out*.txt`, `*.log`, coverage data, golden files, `npm` notes), the lock files and `tsconfig` files; paths as in the lab folder.

Already in the repository, byte for byte, so not copied again (348 files): `BRIEF-W.md`, `FIX-BRIEF-W.md` and `reports/*.md` (in `..`), the NestJS probe projects (in `research/nestjs/review-lab-2026-12-02/` and `research/nestjs/reliability-lab-2026-12-03/`), the Go follow-up files in `../go-followup-lab/`, and Go lab files of `research/go/lab-2026-11/`.

How to re-run: each `run.sh` runs inside the container image its report names (`golang:1.27.4` for Go); the follow-ups run natively (`work-nest-followup/run-native.ps1`, `run-probes.ps1`; `go run` in each `work-go-followup/` folder).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `node_modules/` of the NestJS projects (52,679 files, 389 MB) | Package caches | `npm ci` in each project |
| `dist/` of the NestJS projects (66 files, 288 KB) and the other build files (18 files) | Build output (compiled JavaScript) | `npm run build` (`tsc`) in each project |
| `work-go-followup/bin/` (`golangci-lint.exe`, `staticcheck.exe`, `errcheck.exe`, 85 MB), `work-go-api-test-tooling/salab/bin/` (10 MB), `work-go-sync/lab/bin/` (11 files, 44 MB), the `.exe` files of `work-go-followup/` (10 files, 32 MB), the Linux binaries of `fixlab/p` and `verifylab/w` (4 files, 12 MB), two `.o` files | Built tools and programs | `go install` of each tool at the version in its report; `go build` in each folder (the reports give the commands) |
| `.git/` folders of the Go test modules (184 files, 170 KB) | Git metadata the lab scripts create | The `run.sh` scripts run `git init` again |
| `work-go-security-stdlib/verify/web/`, `work-nest-fundamentals-verify/fetch/` (except `docs-commit.json`), `work-nest-overview/src/`, `work-nest-fundamentals/upstream-v12.6.3/`, `work-nest-followup/sources/` (107 files, 5.5 MB) | Saved third-party pages and source files (go.dev, the NestJS docs repository, NestJS 12.6.3 and Node.js sources); the repository keeps no saved pages | The reports give each URL and commit |
