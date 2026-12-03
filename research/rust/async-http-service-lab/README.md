# Rust async HTTP service lab: axum, tower-http, sqlx and PostgreSQL

The lab behind `knowledge/rust/async/building-an-async-http-service.md` (tracker item T-121). One axum server on Tokio with a sqlx PostgreSQL pool shows, with a request and its exact output for each:
1. a request timeout and a body-size limit through tower-http layers;
2. a handler that blocks a worker thread, against the same work in `spawn_blocking`;
3. a pool that runs out of connections (`acquire_timeout`);
4. a request cancelled mid-query (by the timeout layer, and by a client that disconnects), what happens to its connection, and `statement_timeout` as the fix;
5. graceful shutdown on Ctrl+C (Windows) and SIGTERM (Linux), including `docker stop` with and without a SIGTERM handler;
6. compile-time checked queries (`query_as!` with `.sqlx` offline data) against runtime queries.

## Versions and machine

| Item | Value |
|---|---|
| Rust | 1.100.0 (`rustc 1.100.0 (0ef1bc386 2026-11-09)`), edition 2024; MSVC host `x86_64-pc-windows-msvc`, and the official image `rust:1.100.0` (`rust@sha256:e84068000361bf3d4a5ba2b7647f62893528b1eb9f847d7a23b493f5ce8ea254`, Debian 13, linux/amd64) |
| Crates (`Cargo.lock`) | tokio 1.54.1, axum 0.8.9 (axum-core 0.5.6, hyper 1.13.0, hyper-util 0.1.21), tower 0.5.3, tower-http 0.7.1, sqlx 0.9.1 (sqlx-core, sqlx-postgres, sqlx-macros 0.9.1) |
| sqlx-cli | 0.9.1, `cargo install sqlx-cli@0.9.1 --locked --no-default-features --features postgres` |
| PostgreSQL | 18.3, `postgres:18.3` (`postgres@sha256:7e32e9833a6fb1c92c32552794cb6ed569d51b445a54907d35fc112ef39684db`), container `r1203-b2-t121-pg` on network `r1203-b2-t121-net`, published on `127.0.0.1:55421` |
| curl | 8.22.0 (Windows, Schannel); 8.14.1 in the image |
| Machine | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB, Docker Desktop 29.9.2 (linux/amd64 engine), PowerShell 7.6.9, Git Bash 2.56.0 |
| Runs | 2026-12-03 UTC: `out/run-windows-native.txt` 03:10:54–03:11:37, `out/compile-checks-windows-native.txt` 03:11:38–03:12:40, `out/run-linux-amd64.txt` 03:19:43–03:21:38 |

Native results are labelled "Windows 11 x64 native (Smart App Control off)"; container results name the image and digest above. Other jobs shared the machine, so no timing or load number is recorded here (see "Not covered").

## How to run

```powershell
# 1. PostgreSQL 18.3 and the schema
docker network create r1203-b2-t121-net
docker run -d --name r1203-b2-t121-pg --network r1203-b2-t121-net -p 127.0.0.1:55421:5432 `
  -e POSTGRES_USER=lab -e POSTGRES_PASSWORD=labpw -e POSTGRES_DB=lab postgres:18.3
Get-Content setup.sql | docker exec -i r1203-b2-t121-pg psql -U lab -d lab -v ON_ERROR_STOP=1

# 2. Native build (the query macros check against the live database), then the runtime checks
$env:CARGO_TARGET_DIR = "$env:TEMP\async-http-lab-bin"
$env:DATABASE_URL = 'postgres://lab:labpw@127.0.0.1:55421/lab'
cargo +1.100.0 build
Remove-Item Env:DATABASE_URL
pwsh -File run-windows.ps1 -Bin "$env:TEMP\async-http-lab-bin\debug" *> out\run-windows-native.txt

# 3. Compile-time checks and .sqlx (needs sqlx-cli; writes .sqlx into this folder)
pwsh -File compile-checks.ps1 -SqlxCliBin <folder with cargo-sqlx.exe> *> out\compile-checks-windows-native.txt

# 4. linux/amd64: offline build with --network none, then the same checks with SIGTERM and docker stop
bash run-linux.sh > out/run-linux-amd64.txt 2>&1
```

`run-windows.ps1` starts each server in its own hidden console (`cmd /c` through ShellExecute) and stops it with `send-ctrl-c.exe`, which attaches to that console and sends `CTRL_C_EVENT`. A Ctrl+C sent with `GenerateConsoleCtrlEvent` cannot be limited to one process group and reaches every process on the console, so sending it to a server that shared the caller's console would also stop the caller. `run-linux.sh` uses volumes `r1203-b2-t121-cargo` and `r1203-b2-t121-target` and containers `r1203-b2-t121-rs` and `r1203-b2-t121-svc`, and removes the containers at the end. It starts the three requests of the pool check with one `docker exec`: in an earlier run they were started by three separate `docker exec -d` calls on a busy machine, the third request began after the first had given its connection back, and all three got `200`.

Clean-up: `docker rm -f r1203-b2-t121-pg`, `docker network rm r1203-b2-t121-net`, `docker volume rm r1203-b2-t121-cargo r1203-b2-t121-target`.

## Layout

| Path | What it is |
|---|---|
| `Cargo.toml`, `Cargo.lock` | The crate; features `bad-column`, `bad-type` and `new-query` each compile one deliberately wrong query |
| `src/main.rs` | The server. Settings from environment variables: `DATABASE_URL`, `LISTEN` (default `127.0.0.1:3000`), `WORKERS` (runtime worker threads; default: one per core), `POOL_MAX` (5), `ACQUIRE_TIMEOUT_MS` (1000), `REQUEST_TIMEOUT_MS` (5000), `BODY_LIMIT` (1024 bytes), `STATEMENT_TIMEOUT_MS` (0, off), `ONLY_CTRL_C` (set: no SIGTERM or Ctrl+Break handler). Every event is printed as `[server NN] ...`, numbered, so the order shows without timestamps |
| `src/bin/send-ctrl-c.rs` | Windows helper: `send-ctrl-c <pid>` delivers Ctrl+C to the console of `<pid>` (standard library FFI to kernel32, no extra crate) |
| `src/bin/load.rs` | Load client for `quiet-wave.ps1`: N concurrent HTTP/1.1 GETs, then a tally of status lines and latency percentiles |
| `.sqlx/` | Query data written by `cargo sqlx prepare` (one file: the `query_as!` in `user_checked`) |
| `setup.sql` | The `users` table (nullable `email`) and two rows |
| `run-windows.ps1`, `run-linux.sh`, `compile-checks.ps1` | The checks above |
| `quiet-wave.ps1` | Load matrix for a quiet machine (see "Not covered") |
| `out/` | The three outputs the doc cites |

Routes: `/health`; `/slow/{ms}` (`tokio::time::sleep`); `/block/{ms}` (`std::thread::sleep` in the handler); `/spawn-blocking/{ms}`; `POST /upload` (`Bytes` extractor); `/db/sleep/{secs}` (`SELECT pg_sleep($1)` through the pool); `/db/stats` (`pool.size()`, `pool.num_idle()`); `/users/{id}` (`query_as!`); `/runtime/users/{id}`, `/runtime/bad-column`, `/runtime/bad-type/{id}` (`query_as` checked only at run time).

## Results (2026-12-03)

The responses and server logs were the same natively on Windows and in the container, apart from the signal name in the log (`ctrl_c` against `SIGTERM`) and backend pids.

| Check | Result |
|---|---|
| Request timeout 1 s, `GET /slow/3000` | `HTTP/1.1 408 Request Timeout`, `content-length: 0`; log `handler future dropped before it finished` |
| Body limit 1024, 2000 bytes with `Content-Length` | `413`, body `length limit exceeded` |
| The same body, chunked | `413`, body `Failed to buffer the request body: length limit exceeded` |
| `WORKERS=1`, `/health` during `/block/2000` | served after `GET /block/2000 finished` |
| `WORKERS=1`, `/health` during `/spawn-blocking/2000` | served before `GET /spawn-blocking/2000 finished` |
| `POOL_MAX=2 ACQUIRE_TIMEOUT_MS=1000`, three `pg_sleep(3)` | two `200`; one `500` with `pool timed out while waiting for an open connection` / `PoolTimedOut` |
| `POOL_MAX=1`, request timeout 2 s, `pg_sleep(8)` | `408`; the backend stays `active` / `PgSleep`; `pool size=1 idle=0`; the next request gets `PoolTimedOut`; after the query ends the same backend is `idle` and back in the pool (`idle=1`) |
| `POOL_MAX=1`, client disconnects (`curl --max-time 1`), `pg_sleep(6)` | the handler future is dropped; the same picture as the row above |
| `STATEMENT_TIMEOUT_MS=1500`, `pg_sleep(8)` | `500`, `canceling statement due to statement timeout` (code `57014`); the connection is idle at once and the next request succeeds |
| Ctrl+C / SIGTERM during `/slow/3000` | log: signal, `GET /slow/3000 finished`, `axum::serve returned`, `pool closed`; the request gets `200`; a new request is refused (`curl: (7)`) |
| The same, request timeout 2 s, `/slow/6000` | the request gets `408`; shutdown follows without waiting 6 s |
| `docker stop -t 10`, server as PID 1 with a SIGTERM handler | exit code 0; the in-flight request gets `200` |
| `docker stop -t 3`, `ONLY_CTRL_C=1` | exit code 137; the in-flight request gets `curl: (52) Empty reply from server`; the log has no shutdown line |
| `query!` with column `nmae` | compile error `error returned from database: column "nmae" does not exist at line 3829` |
| `query_as!` into `email: String` | compile error `E0277`, `From<Option<std::string::String>>` not implemented for `String` |
| Runtime `query_as` with `nmae` / `email` as `String` | compiles; `500` with the same database error / `unexpected null; try decoding as an Option` on the `NULL` row |
| Builds | see the table in the doc's Verify 6; `cargo build --offline --locked` with `SQLX_OFFLINE=true` in `--network none` built the crate from the `.sqlx` written on Windows |

`at line 3829` and `at line 3443` are lines of PostgreSQL's own source files (`parse_relation.c`, `postgres.c`), which sqlx's `Display` for a database error appends.

## Not covered

- **Load and latency.** How pool size and `acquire_timeout` change the share of `PoolTimedOut` answers and the latency under 200 concurrent requests needs a quiet machine. `quiet-wave.ps1` runs 200 concurrent `GET /db/sleep/0.1` for `POOL_MAX` 5 and 20 against `ACQUIRE_TIMEOUT_MS` 1000 and 5000; it was run once for correctness only, and its numbers are not recorded.
- HTTP/2, TLS (the lab connects to PostgreSQL without TLS), and connection poolers such as PgBouncer.
- Other databases, and sqlx migrations.
- arm64: the runs are x86-64 only.
