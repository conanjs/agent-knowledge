# Lab: gRPC deadlines, cancellation, retries and status codes (T-134)

Run on 2026-12-04 (local, UTC+7; 2026-12-03 21:14 UTC) on Windows 11 Pro with Docker Desktop (Linux engine 29.9.2, linux/amd64), in plain Docker (no Kubernetes). Client and servers talk over loopback (`127.0.0.1`) inside one `golang:1.27.4` container.

## Versions and downloads

| Name | Version | Size | Note |
|---|---|---|---|
| `golang:1.27.4` image | go1.27.4 linux/amd64 (`out/00-versions.txt`) | 1.31 GB | Already pulled before the lab; not a new download. |
| Go modules from proxy.golang.org | `google.golang.org/grpc v1.85.0`, `google.golang.org/protobuf v1.36.12`, `golang.org/x/net v0.60.0`, `golang.org/x/sys v0.48.0`, `golang.org/x/text v0.42.0`, `google.golang.org/genproto/googleapis/rpc v0.0.0-20260817212433-ac3dfec99bb1` (see `go.mod`, `go.sum`) | 22,297,399 bytes in `/go/pkg/mod/cache/download` (the grpc v1.85.0 zip alone: 3,165,341 bytes); 110,064,862 bytes extracted | Kept in the Docker volume `d1-gomod`, removed at the end of the session. The download also fetched `go.mod` files of the wider module graph (`go list -m all`), not their code. |

## Files

- `main.go`: one binary with two roles. `lab server` serves `grpc.testing.TestService` (shipped inside the grpc-go module, so no `protoc` step); the `x-mode` request header picks the behaviour (`ok`, `slow` = 5 s of work in 100 ms steps that checks `ctx.Done()`, `chain` = wait 500 ms then call the next server with the same `ctx`, `fail-unavailable`, `fail-invalid`, `fail-internal`, `fail-twice`, `header-then-unavailable`). Every server line prints the `grpc-previous-rpc-attempts` header and the time left on the server's `ctx` deadline. `lab client` sets a deadline (`-timeout`), or cancels by hand (`-cancel-after`), and can load a service config (`-sc`) and wait-for-ready (`-wfr`).
- `sc-retry.json`: `retryPolicy` with `maxAttempts` 4, backoff 0.1 s to 1 s, multiplier 2, retryable `UNAVAILABLE` (the grpc.io Retry guide example).
- `sc-retry-max10.json`: the same with `maxAttempts` 10.
- `sc-retry-slow-backoff.json`: `maxAttempts` 5 with a fixed 1 s backoff.
- `run.sh`: builds the binary into `cache/` (git-ignored), starts `back` on 127.0.0.1:50051 and `front` on 127.0.0.1:50052 (front calls back), then runs each case; each file in `out/` holds the client line plus the server lines that case caused.
- `sources.md`: the pages read, with what each backs.

## Commands

From this folder, in Git Bash:

```sh
docker volume create d1-gomod
# once: create go.mod and go.sum
MSYS_NO_PATHCONV=1 docker run --rm -v d1-gomod:/go/pkg/mod -v "$(cygpath -w "$PWD"):/lab" -w /lab golang:1.27.4 \
  sh -c 'go mod init example.com/t134lab && go get google.golang.org/grpc@v1.85.0 && go mod tidy'
# the lab
MSYS_NO_PATHCONV=1 docker run --rm --name d1-grpc134 -v d1-gomod:/go/pkg/mod -v "$(cygpath -w "$PWD"):/lab" golang:1.27.4 sh /lab/run.sh
```

The whole run takes about 25 s. The first run wrote both servers' logs to one file on the Windows bind mount, and lines from the two processes overwrote each other; `run.sh` now keeps that log in the container's `/tmp` and copies it to `out/99-server-full.log`. The outputs below are from the second run.

## Outputs (`out/`)

| File | Case | Result |
|---|---|---|
| `00-versions.txt` | versions | go1.27.4, grpc v1.85.0, protobuf v1.36.12 |
| `02-smoke.txt` | one OK call, 2 s deadline | `code=OK`; front saw `deadline-remaining=1.99s` |
| `03-no-deadline-slow.txt` | no deadline, 5 s of work | server saw `deadline-remaining=none`; client waited ~5 s, `OK` |
| `04-deadline-chain.txt` | 2 s deadline, client → front (500 ms) → back (5 s) | front saw 2s left, back 1.5s; at 2 s the client got `DeadlineExceeded (4)`; front's downstream call ended `Canceled`, and both servers' `ctx.Err()` was `context canceled`; back stopped after 1.5s |
| `05-cancel-chain.txt` | no deadline, client `cancel()` at 1 s | client `Canceled (1)`; front downstream `Canceled`; back `stopped work after 500ms: ctx.Err()=context canceled` |
| `06-unavailable-no-policy.txt` | `UNAVAILABLE`, no service config | one server attempt; client `Unavailable (14)` |
| `07-unavailable-retry.txt` | `UNAVAILABLE` with `sc-retry.json` | 4 attempts (`grpc-previous-rpc-attempts` `-`, 1, 2, 3); client `max retries exhausted: failed after 4 attempts` |
| `08-fail-twice-retry.txt` | fails twice, then OK | 3 attempts; client `OK` |
| `09-invalid-argument-retry.txt` | `INVALID_ARGUMENT` with the policy | 1 attempt; `InvalidArgument (3)` |
| `10-internal-retry.txt` | `INTERNAL` with the policy | 1 attempt; `Internal (13)` |
| `11-committed-no-retry.txt` | headers sent, then `UNAVAILABLE` | 1 attempt; `Unavailable (14)` (committed) |
| `12-maxattempts-10.txt` | `maxAttempts` 10 | 5 attempts (previous-attempts up to 4); `failed after 5 attempts` |
| `13-deadline-caps-retries.txt` | 1 s backoff, 2.5 s deadline | 3 attempts; client `DeadlineExceeded (4)` at ~2.5 s |
| `14-no-server.txt` | nothing listening, no wait-for-ready | `Unavailable (14)` `connection refused` at once |
| `15-no-server-wfr.txt` | nothing listening, wait-for-ready, 2 s deadline | `DeadlineExceeded (4)` after ~2 s, message names the last connection error |
| `16-no-server-retry.txt` | nothing listening, retry policy | `Unavailable`, `failed after 4 attempts` |
| `99-server-full.log` | both servers' full log | |

`out/01-build.txt` is empty: `go build` printed nothing. The binary (`cache/lab`) and the fetched pages (`cache/src/`) are not committed.
