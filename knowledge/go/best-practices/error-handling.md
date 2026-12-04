---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-11-30 and 2026-12-01, linux/arm64 in the golang:1.27.4 image; review re-run of 2026-12-02 on linux/amd64", "errors.AsType: Go ≥ 1.26", "errcheck v1.30.0, staticcheck 2026.2.2 (v0.8.2)"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [go, golang, best-practices, errors, error-wrapping, errcheck, staticcheck, io-eof, sentinel-errors, context, cancellation, panic, recover, regexp, custom-error-types]
ranked-sources: true
---

# Go best practices: error handling

## Summary
**TL;DR:** Eight practices for producing, wrapping and checking errors in Go, each run in Go 1.27.4. The two costliest mistakes in the lab were silent: a buffered write to a full disk returned `nil` because `Flush`'s error was dropped ✅[^lab], and a gzip file whose `Close` error was deferred away came back truncated while the function reported success ✅[^lab]. The least known one breaks the standard library: an `io.Reader` that wraps `io.EOF` turned a clean `io.ReadAll` into an error, because callers compare `io.EOF` with `==` ✅[^lab] ✅[^io-pkg].
**Use this when:** you write or review Go code that returns, wraps, logs or inspects errors, writes files or streams, implements `io.Reader` or a `WalkDir` callback, distinguishes timeouts from failures, recovers panics, or defines an error type.
**Not this doc:** how `error`, `%w`, `errors.Is`/`As`/`AsType`/`Join` work → `go/errors/errors-and-wrapping.md`; panics and `recover` → `go/errors/panic-and-recover.md`; handling an error once and library versus application errors across languages → `error-handling/handle-errors-once.md`, `error-handling/library-vs-application-errors.md`; error-message style for variables and types → `go/best-practices/code-style-and-naming.md`.

## Scope
The catalog covers eight practices, `GB-E1` to `GB-E8`. Every behaviour marked with the lab note ran in the `golang:1.27.4` image (Go 1.27.4, linux/arm64, `go 1.27.4` in `go.mod`), with errcheck v1.30.0 and staticcheck 2026.2.2 (v0.8.2) for the lint checks ✅[^lab].

How to read the **Applies** column: `always` (use it by default), `library` (only in packages other code imports), `service` (only in long-running programs).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Wrapping | Returning a new error that adds context and keeps the original reachable for `errors.Is`/`As` | Putting a letter in a new envelope with a note on it, without opening the letter |
| Sentinel error | A package-level error value callers compare against, such as `io.EOF` | A specific colour of flag that means one thing |
| Control sentinel | A sentinel whose job is to steer the caller, not to report a failure (`io.EOF`, `fs.SkipDir`) | A "road ends here" sign rather than an accident report |
| Linter | A program that reads code and reports suspicious patterns | A proof-reader who knows the house style |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| `errors.Is`/`errors.AsType` instead of `==`, type assertions or message text | `go/errors/errors-and-wrapping.md` |
| `%w` only for errors you support as API; `%v` otherwise | `go/errors/errors-and-wrapping.md` |
| `errors.Is(err, fs.ErrNotExist)` instead of `os.IsNotExist` (the lab confirmed `os.IsNotExist` is false on a wrapped error ✅[^lab]) | `go/standard-library/files-and-filesystems.md` |
| Return `nil` literally, never a typed nil pointer, as an `error` | `go/methods-interfaces/interfaces.md` (`GB-E8` adds the lint check) |
| Panic only for programmer errors; recover at the top of each goroutine you start | `go/errors/panic-and-recover.md` |
| Handle an error once: log it or return it, not both | `error-handling/handle-errors-once.md` |
| `log.Fatal`/`os.Exit` only in `main` | `go/standard-library/log-and-slog.md`, `go/standard-library/command-line-programs.md` |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-E1` | Calls whose error result is ignored: `w.Flush()`, `enc.Encode(v)`, `defer f.Close()` on a written file, `err` reassigned before it is read | Check every error; run errcheck and staticcheck in CI (continuous integration) | always | Writing to `/dev/full` returned `nil` with the errors dropped and `no space left on device` when checked; errcheck named the three dropped errors, staticcheck only the overwritten `err` (SA4006), `go vet` nothing ✅[^lab] |
| `GB-E2` | `fmt.Errorf("failed to …: %w", err)` at every layer, the same path repeated | Add only what the caller does not know, once per layer; `%w` at the end; lower-case, no final punctuation | always | Repetitive chain 175 bytes with the path three times; one fact per layer 101 bytes; both still matched `fs.ErrNotExist` ✅[^lab] ✅[^rerun] |
| `GB-E3` | `defer zw.Close()` on a gzip, zip or file writer you produced output with, or a dropped `Flush` error on a `bufio.Writer` | Return the `Close` (or `Flush`) error (named result and a deferred check, or `errors.Join`) | always | With a 10-byte quota, the deferred-close version returned `nil` and left an unreadable file; the checked versions returned `quota exceeded` ✅[^lab] |
| `GB-E4` | An `io.Reader` or `fs.WalkDirFunc` that wraps `io.EOF`, `fs.SkipDir` or `fs.SkipAll` | Return control sentinels unwrapped | library | Wrapped `io.EOF`: `io.ReadAll` and `io.Copy` returned an error and `Scanner.Err()` was non-nil; wrapped `fs.SkipDir` aborted the walk ✅[^lab] |
| `GB-E5` | Every error from an outbound call logged as a failure and alerted on | Classify with `errors.Is(err, context.Canceled)` and `context.DeadlineExceeded` before logging | service | Errors arrived wrapped in `*url.Error`: `==` was false, `errors.Is` true, for a deadline, a cancel and `Client.Timeout` ✅[^lab] |
| `GB-E6` | `regexp.MustCompile`, `template.Must` and other `Must…` helpers on input that arrives at run time | `Must…` only for constants at package level; `Compile` and return the error for anything else | always | `MustCompile` on user input panicked the program; a bad constant pattern was reported by staticcheck SA1000 and failed `go test` at package initialization ✅[^lab] |
| `GB-E7` | `recover()` at a goroutine or request boundary that logs only the panic value | Log or attach `debug.Stack()` together with the value | service | The value alone: 1 line; with `debug.Stack()`: 15 lines naming `main.job.third` at `main.go:12` ✅[^lab] |
| `GB-E8` | An error type that wraps another error, or mixes value and pointer receivers | Give wrapping types `Unwrap`; use pointer receivers on error types and match with `errors.AsType[*T]` | always | Without `Unwrap`, `errors.Is(err, fs.ErrNotExist)` was false; mixed receivers made `errors.As` miss; vet `errorsas` and staticcheck SA4023 caught two of the mistakes ✅[^lab] |

## Lookup notes

### `GB-E1` Check every error, and let tools find the ones you missed
**Prefer:**
```go
if err := json.NewEncoder(w).Encode(r); err != nil { return fmt.Errorf("encode report: %w", err) }
if err := w.Flush(); err != nil { return fmt.Errorf("flush report: %w", err) }
_ = os.Remove(tmp) // best effort: the file may already be gone
```
**Avoid:** `json.NewEncoder(w).Encode(r)`, `w.Flush()`, `return nil`.
**Why:** errcheck reports calls whose returned error is neither assigned nor explicitly discarded with `_`, except a built-in list of standard-library calls that almost never fail, such as `fmt.Println` and `bytes.Buffer` writes (`-excludeonly` turns that list off) ✅[^errcheck] ✅[^errcheck-excludes]; staticcheck SA4006 reports a value assigned to a variable that is overwritten before it is read ✅[^staticcheck].
**Evidence:** saving a report to `/dev/full` through `bufio` and `json`: the unchecked version returned `<nil>`; the checked one returned `flush report: write /dev/full: no space left on device`. `go vet ./...` reported nothing; `errcheck ./...` listed `defer f.Close()`, `json.NewEncoder(w).Encode(r)` and `w.Flush()` (exit 1); `errcheck -blank` also listed the deliberate `_ = os.Remove(tmp)`; staticcheck reported `this value of err is never used (SA4006)` and SA4017 for a discarded call without side effects ✅[^lab].
**Exceptions:** an explicit `_ =` with a comment saying why the error does not matter; `Close` on a file you only read (see `go/standard-library/files-and-filesystems.md`).
**Check it:** errcheck (pinned) or golangci-lint's `errcheck` linter in CI; wiring is in `go/best-practices/tooling-and-ci.md`.
**Mechanism:** `go/errors/errors-and-wrapping.md`.

### `GB-E2` One fact per layer
**Prefer:**
```go
return fmt.Errorf("load settings for tenant %q: %w", tenant, err) // the path is already in err
```
**Avoid:** `fmt.Errorf("failed to load settings from %s: %w", path, err)` above a layer that also says `failed to read file %s`.
**Why:** each layer prefixes its own context, so a message that repeats what the wrapped error says grows with every layer; staticcheck ST1005 follows the Go Code Review Comments rule that error strings are not capitalized and do not end with punctuation, because they are usually printed after other context ✅[^staticcheck].
**Evidence:** the repetitive chain was `failed to start server: failed to load settings from /etc/app/settings.json: failed to read file /etc/app/settings.json: open /etc/app/settings.json: no such file or directory` (175 bytes in a re-run ✅[^rerun], the path three times); one fact per layer gave `start server: load settings for tenant "t-42": open /etc/app/settings.json: no such file or directory` (101 bytes); both matched `fs.ErrNotExist`. With `%w` at the front, the message read backwards: `open settings.json: no such file or directory: load settings: start server`. staticcheck flagged `errors.New("Config file missing.")` twice under ST1005 (capital letter, final period) and `fmt.Errorf("Failed to load config: %w", err)` once ✅[^lab].
**Exceptions:** an error that leaves your process (an API response) needs a message written for that audience, not the wrapped chain.
**Check it:** staticcheck ST1005; read one full error from a log and count repeats.
**Mechanism:** `go/errors/errors-and-wrapping.md`.

### `GB-E3` Return the `Close` error of anything you wrote
**Prefer:**
```go
func writeGzip(w io.Writer, data []byte) (err error) {
	zw := gzip.NewWriter(w)
	defer func() {
		if cerr := zw.Close(); cerr != nil && err == nil {
			err = fmt.Errorf("close gzip: %w", cerr)
		}
	}()
	_, err = zw.Write(data)
	return err
}
```
**Why:** for compressors, `Close` writes the last block and the footer; a `bufio.Writer` has no `Close`, and its buffered bytes reach the underlying writer only through `Flush` ✅[^bufio-pkg]. A dropped `Close` or `Flush` error means the output may be incomplete while the function says it succeeded.
**Evidence:** 1,000 bytes gzipped into a sink with a 10-byte quota: `defer zw.Close()` returned `<nil>`, the sink held 10 bytes, and reading back failed with `unexpected EOF`; the named-result version returned `close gzip: sink: quota exceeded`; the `errors.Join(write, close)` version returned `sink: quota exceeded`. With a 1 MiB quota all three wrote 50 bytes that read back as 1,000. errcheck flagged the `defer zw.Close()` line; staticcheck did not ✅[^lab].
**Exceptions:** readers: their `Close` error rarely matters.
**Check it:** errcheck reports `defer x.Close()`; review every deferred `Close` on a writer.
**Mechanism:** `go/standard-library/files-and-filesystems.md` (files), `go/standard-library/io-and-encoding-json.md` (`bufio.Writer.Flush`).

### `GB-E4` Return control sentinels unwrapped
**Prefer:** `return 0, io.EOF` from `Read`; `return fs.SkipDir` from a `WalkDirFunc`; `panic(http.ErrAbortHandler)` to abort a handler quietly.
**Avoid:** `return 0, fmt.Errorf("lineReader: %w", io.EOF)`; `return fmt.Errorf("skip %s: %w", path, fs.SkipDir)`.
**Why:** `io.EOF`'s documentation says `Read` must return `EOF` itself, not an error wrapping it, because callers test for `EOF` with `==` ✅[^io-pkg]. In the Go 1.27.4 source, `io.ReadAll`, `io.Copy`'s loop and `bufio.Scanner` compare with `==`, and `fs.WalkDir` compares with `err == SkipDir` ✅[^lab]. `net/http` recovers handler panics and stays quiet only when the value equals `ErrAbortHandler` ✅[^http-pkg].
**Evidence:** a reader returning a wrapped `io.EOF`: `io.ReadAll` returned the data and `err=lineReader: EOF` (with `errors.Is(err, io.EOF)` true), `io.Copy` returned `err=lineReader: EOF`, and `Scanner.Err()` was `lineReader: EOF`; with plain `io.EOF`, `ReadAll` returned `err=<nil>`. A walk callback returning a wrapped `SkipDir` ended the walk with `skip b-skip: skip this directory` after one file; unwrapped, it skipped one directory and visited the rest ✅[^lab].
**Exceptions:** an unexpected end of a structured stream is a real error: return `io.ErrUnexpectedEOF` (or wrap that), not `io.EOF`.
**Check it:** search `Read` methods and `WalkDir` callbacks for `%w` around `io.EOF`, `fs.SkipDir`, `fs.SkipAll`.
**Mechanism:** `go/standard-library/io-and-encoding-json.md`.

### `GB-E5` Tell cancellation and timeouts from failures
**Prefer:**
```go
switch {
case errors.Is(err, context.Canceled):
	return err // the caller gave up: not a failure, do not alert
case errors.Is(err, context.DeadlineExceeded):
	metrics.Timeouts.Inc(); return err // maybe retry: GB-O8 in go/best-practices/services-and-operations.md
default:
	logger.Error("fetch price", "err", err); return err
}
```
**Why:** `Canceled` is the error when a context is cancelled and `DeadlineExceeded` when its deadline passes ✅[^context-pkg]; libraries wrap them, so only `errors.Is` finds them.
**Evidence:** an HTTP call that hit a 50 ms deadline: `fetch price: Get "http://127.0.0.1:…": context deadline exceeded`, wrapped in a `*url.Error`; `err == context.DeadlineExceeded` false, `errors.Is` true. A cancelled call: `context canceled`, `==` false, `errors.Is` true. `Client.Timeout`: `context deadline exceeded (Client.Timeout exceeded while awaiting headers)`, `errors.Is(…, context.DeadlineExceeded)` true and `Timeout()` true. A refused connection matched neither ✅[^lab].
**Exceptions:** none; a context error is still returned, only its logging and alerting change.
**Check it:** search for `err == context.` and `strings.Contains(err.Error(), "deadline")`.
**Mechanism:** `go/concurrency/context-and-cancellation.md`.

### `GB-E6` `Must…` only for constants at package level
**Prefer:** `var orderRE = regexp.MustCompile(`^ord-[0-9]{6}$`)` at package level; `re, err := regexp.Compile(userFilter)` with the error returned for run-time patterns.
**Why:** `MustCompile` panics if the expression cannot be parsed, and exists to simplify the safe initialization of global variables ✅[^regexp-pkg]; a bad constant then fails at start-up, where it is cheap to find.
**Evidence:** `Compile` on the user pattern `ord-(` returned `` error parsing regexp: missing closing ): `ord-(` `` ✅[^rerun]; `MustCompile` on it panicked and the program exited with status 2. A package-level constant with a missing parenthesis was reported by staticcheck as `SA1000` before running, and `go test ./bad` failed with the panic in `lab/bad.init()` ✅[^lab].
**Exceptions:** tests, where a panic is a test failure.
**Check it:** staticcheck SA1000 (invalid regular expressions); search for `Must` calls inside functions.
**Mechanism:** `go/errors/panic-and-recover.md`.

### `GB-E7` Keep the stack when you recover
**Prefer:**
```go
defer func() {
	if v := recover(); v != nil {
		err = fmt.Errorf("job panicked: %v\n%s", v, debug.Stack())
	}
}()
```
**Why:** `debug.Stack` returns the stack trace of the calling goroutine ✅[^debug-pkg]; called in the deferred function during the panic, it still shows the frame that panicked.
**Evidence:** an index-out-of-range panic recovered at the job boundary: logging the value gave one line, `job panicked: runtime error: index out of range [2] with length 1`; with `debug.Stack()` the error had 15 lines, including `main.job.third(...)` at `/src/main.go:12` ✅[^lab].
**Exceptions:** an expected, typed panic used as control flow inside one package (rare); `http.ErrAbortHandler`.
**Check it:** every `recover()` in the code base logs or returns a stack.
**Mechanism:** `go/errors/panic-and-recover.md`.

### `GB-E8` Error types: `Unwrap` when wrapping, pointer receivers, `AsType`
**Prefer:**
```go
type QueryError struct{ Query string; Err error }
func (e *QueryError) Error() string { return "query " + e.Query + ": " + e.Err.Error() }
func (e *QueryError) Unwrap() error { return e.Err }

if qe, ok := errors.AsType[*QueryError](err); ok { … }
```
**Why:** `errors.Is` and `errors.As` follow the chain only through `Unwrap` methods ✅[^errors-pkg]; `As` matches an error whose concrete value is assignable to the target's type ✅[^errors-pkg], which for a struct or pointer target means the identical type, so a value-receiver type stored as a pointer (or the reverse) is missed.
**Evidence:** a type holding a cause without `Unwrap`: `errors.Is(err, fs.ErrNotExist)` false; with `Unwrap`: true. Value receiver, `error` holding `*RangeError`, target `RangeError`: `errors.As` false; the reverse also false. A function returning `*QuotaError` assigned to `error` with no problem: `err != nil` was true, and staticcheck reported `this comparison is always true (SA4023)`. Passing a non-pointer to `errors.As` failed `go vet` (`errorsas`) and therefore `go test`. `errors.AsType[QuotaError]` with a pointer-receiver `Error` did not compile: `QuotaError does not satisfy error (method Error has pointer receiver)` ✅[^lab].
**Exceptions:** small comparable error values used as sentinels (`errors.New`) need no type at all.
**Check it:** `go vet` (`errorsas`) and staticcheck SA4023 in CI.
**Mechanism:** `go/errors/errors-and-wrapping.md`, `go/methods-interfaces/interfaces.md`.

## Takeaways
- Check every error, and run errcheck and staticcheck in CI: `go vet` does not report dropped errors. [rule-candidate]
- Return the `Close` error of every writer you produced output with. [rule-candidate]
- Return `io.EOF` from `Read` methods and `fs.SkipDir` or `fs.SkipAll` from `WalkDir` callbacks unwrapped, and panic with `http.ErrAbortHandler` itself. [rule-candidate]
- Classify `context.Canceled` and `DeadlineExceeded` with `errors.Is` before logging an error as a failure. [rule-candidate]
- Add one fact per wrapping layer; keep `Must…` for package-level constants; log `debug.Stack()` when recovering.
- Give wrapping error types `Unwrap` and pointer receivers, and match them with `errors.AsType[*T]`.

## Verification status
- Verified: 38 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-11-30 and 2026-12-01, with errcheck v1.30.0 and staticcheck 2026.2.2 (v0.8.2) installed through the module proxy; the `==` comparisons were read with `grep` in `/usr/local/go/src/io/io.go`, `bufio/scan.go` and `io/fs/walk.go` of that image. Programs, scripts and outputs: `research/go/lab-2026-11/errors-testing/` (folders mapped in that lab's README.md). [^lab]
- Review re-run on 2026-12-02 — Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, image `golang:1.27.4` (digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, `go version go1.27.4 linux/amd64`), `--network none`: (1) the three wrapping layers of `GB-E2` printed `failed to start server: failed to load settings from /etc/app/settings.json: failed to read file /etc/app/settings.json: open /etc/app/settings.json: no such file or directory (175 bytes, ErrNotExist=true)`, and the one-fact chain 101 bytes with `ErrNotExist=true`; `wc -c` on the two strings as quoted in `GB-E2` gave 175 and 101; (2) `regexp.Compile("ord-(")` returned `` error parsing regexp: missing closing ): `ord-(` ``; (3) `grep '^func (b \*Writer)' bufio/bufio.go` in the image listed `Size`, `Reset`, `Flush`, `Available`, `AvailableBuffer`, `Buffered`, `Write`, `WriteByte`, `WriteRune`, `WriteString` and `ReadFrom`, and no `Close`. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- [Package errors](https://pkg.go.dev/errors) — Go team, Go 1.27. Rank 1. Backs: `GB-E8` (chain through `Unwrap`; `As` matches a concrete value assignable to the target). [^errors-pkg]
- [Package io](https://pkg.go.dev/io) — Go team, Go 1.27. Rank 1. Backs: Summary, `GB-E4` (`Read` must return `EOF` itself). [^io-pkg]
- [Package bufio](https://pkg.go.dev/bufio) — Go team, Go 1.27. Rank 1. Backs: `GB-E3` (`Writer.Flush` forwards buffered data; `Writer` has no `Close`). [^bufio-pkg]
- [Package net/http](https://pkg.go.dev/net/http) — Go team, Go 1.27. Rank 1. Backs: `GB-E4` (`ErrAbortHandler`). [^http-pkg]
- [Package context](https://pkg.go.dev/context) — Go team, Go 1.27. Rank 1. Backs: `GB-E5`. [^context-pkg]
- [Package regexp](https://pkg.go.dev/regexp) — Go team, Go 1.27. Rank 1. Backs: `GB-E6`. [^regexp-pkg]
- [Package runtime/debug](https://pkg.go.dev/runtime/debug) — Go team, Go 1.27. Rank 1. Backs: `GB-E7`. [^debug-pkg]
- [errcheck README.md at v1.30.0](https://github.com/kisielk/errcheck/blob/v1.30.0/README.md) — errcheck project, v1.30.0. Rank 1. Backs: `GB-E1` (checked calls, the built-in exclude list, `-excludeonly`). [^errcheck]
- [errcheck/excludes.go at v1.30.0](https://github.com/kisielk/errcheck/blob/v1.30.0/errcheck/excludes.go) — errcheck project, v1.30.0. Rank 1. Backs: `GB-E1` (`DefaultExcludedSymbols` lists `fmt.Println` and the `Write` methods of `bytes.Buffer`). [^errcheck-excludes]
- [Checks](https://staticcheck.dev/docs/checks/) — Staticcheck project, living. Rank 1. Backs: `GB-E1` (SA4006), `GB-E2` (ST1005). [^staticcheck]

## Related
- `go/errors/errors-and-wrapping.md` — the mechanics.
- `go/errors/panic-and-recover.md` — panics and recovery.
- `error-handling/handle-errors-once.md` — the cross-language rule.
- `go/best-practices/tooling-and-ci.md` — running errcheck and staticcheck in CI.
