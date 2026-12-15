---
schema: knowledge-doc/v1
type: how-to
topic: rust/async
status: verified
applies-to: ["Rust 1.100.0, edition 2024", "tokio 1.54.1, axum 0.8.9 (hyper 1.13.0, hyper-util 0.1.21), tower 0.5.3, tower-http 0.7.1, sqlx 0.9.1, versions from Cargo.lock", "PostgreSQL 18.3 (postgres:18.3 image)", "Windows 11 x64 native (Smart App Control off), x86_64-pc-windows-msvc", "linux/amd64 in the rust:1.100.0 image"]
last-verified: 2026-12-03
last-updated: 2026-12-16
tags: [rust, async, tokio, axum, hyper, tower, tower-http, sqlx, postgresql, http-server, graceful-shutdown, sigterm, docker-stop, request-timeout, body-limit, connection-pool, acquire-timeout, statement-timeout, cancellation, spawn-blocking, query-macros, sqlx-offline]
---

# Building an async HTTP service with axum, Tokio and sqlx

## Summary
**TL;DR:** Bind a `tokio::net::TcpListener`, pass it with an axum `Router` to `axum::serve(...).with_graceful_shutdown(signal)`, keep a sqlx `PgPool` in the router's state, and bound every wait: tower-http's `TimeoutLayer` (408) and `RequestBodyLimitLayer` (413) for requests, `acquire_timeout` for the pool (`pool timed out while waiting for an open connection`), and PostgreSQL's own `statement_timeout` for queries. The last one matters because dropping a request future does not stop its query: in the lab the pooled connection stayed busy until PostgreSQL finished the query, on Windows and on Linux. Listen for SIGTERM as well as Ctrl+C, or `docker stop` kills the server with requests in flight (exit code 137). Check SQL at build time with `query!`/`query_as!` and commit the `.sqlx` query data, so builds need no database.
**Use this when:** you build or review a Rust HTTP service on Tokio with a PostgreSQL pool; requests hang or end in 408, 413 or `PoolTimedOut`; you choose `max_connections` and `acquire_timeout` for a burst of requests; a shutdown cuts requests off; or a CI or Docker build fails inside a `query!` macro.
**Not this doc:** futures, `spawn`, `select!` and cancellation in general → `rust/async/tokio-runtime-tasks-and-cancellation.md`; why blocking stalls any async runtime → `concurrency/blocking-in-async-runtimes.md`; stopping background tasks with `CancellationToken` and `TaskTracker` → `rust/best-practices/async-tasks-and-coordination.md` (RB-A3); a protocol other than HTTP on `tokio::net`, with an accept loop and framing → the Tokio tutorial's I/O and framing chapters ✅[^io] ✅[^framing]; PostgreSQL timeouts and locks in depth → `postgresql/locking-deep-dive.md`. Load and latency are covered only for one burst of 200 requests against the pool (Verify 7).

## Goal & prerequisites
**End state:** one binary that serves HTTP on Tokio with these properties, each shown in Verify with the lab's exact output:

| Property | Mechanism | Seen as |
|---|---|---|
| A request cannot run forever | `tower_http::timeout::TimeoutLayer` | `408 Request Timeout`, empty body |
| A body cannot exceed the limit | `tower_http::limit::RequestBodyLimitLayer` | `413 Payload Too Large` |
| The wait for a database connection is bounded | `PgPoolOptions::acquire_timeout` | `pool timed out while waiting for an open connection` |
| A query cannot hold a connection forever | PostgreSQL `statement_timeout`, sent as a startup option | `canceling statement due to statement timeout` |
| Blocking code does not stall other requests | `tokio::task::spawn_blocking` | `/health` answers while the blocking call runs |
| Stopping lets in-flight requests finish | `with_graceful_shutdown` with Ctrl+C and SIGTERM | the in-flight request gets `200`, new connections are refused |
| SQL is checked when the code compiles | `query_as!` with `.sqlx` query data | a wrong column or type is a compile error |

**Analogy:** the service is a restaurant. The listener is the front door; the pool is a fixed number of tables; `acquire_timeout` is how long a guest waits for a table before being sent away; the request timeout is the waiter's deadline; graceful shutdown locks the door at closing time while seated guests finish. A cancelled request is a guest who walks out after ordering: the kitchen (PostgreSQL) still cooks the dish and the table stays taken until it is served, unless the kitchen has its own rule (`statement_timeout`).

**Needs:**

| Item | Version used | Notes |
|---|---|---|
| Rust | 1.100.0, MSVC host on Windows; the `rust:1.100.0` image on linux/amd64 | edition 2024 |
| Crates | tokio 1.54.1, axum 0.8.9 (hyper 1.13.0, hyper-util 0.1.21), tower 0.5.3, tower-http 0.7.1, sqlx 0.9.1 | the versions in the lab's `Cargo.lock` ✅[^lab] |
| sqlx-cli | 0.9.1: `cargo install sqlx-cli@0.9.1 --locked --no-default-features --features postgres` | only for `cargo sqlx prepare` (step 8) |
| PostgreSQL | 18.3, `postgres:18.3` image | any server the service can reach |
| curl | 8.22.0 on Windows, 8.14.1 in the image | for Verify |

sqlx 0.9 is the current line: 0.9.0 was released on 2026-05-06 and 0.9.1 on 2026-11-17, after 0.8.6 of 2025-05-19, and the 0.9 cycle supports Rust 1.94.0 and later ✅[^changelog].

## Steps
The Rust snippets are shortened from the lab's `src/main.rs`: fewer routes, and `?` where the lab calls `expect`.

1. **Create the crate and add the dependencies** (`Cargo.toml` of the lab ✅[^lab]):
   ```toml
   [dependencies]
   axum = "0.8"
   sqlx = { version = "0.9.1", default-features = false, features = ["runtime-tokio", "postgres", "macros"] }
   tokio = { version = "1.54", features = ["full"] }
   tower = "0.5"
   tower-http = { version = "0.7", features = ["timeout", "limit"] }
   ```
   sqlx's default features are `any`, `macros`, `migrate` and `json`; `macros` brings the query macros and their offline support, and `runtime-tokio` selects the runtime ✅[^sqlx-toml]. No TLS feature is enabled here, so connections are plain TCP; for TLS add `tls-rustls` or `tls-native-tls` ✅[^sqlx-toml].

2. **Create the schema the macros check against** (`setup.sql` of the lab ✅[^lab]), and point `DATABASE_URL` at the database:
   ```sql
   CREATE TABLE users (
       id    int  GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
       name  text NOT NULL,
       email text            -- nullable on purpose: query! maps it to Option<String>
   );
   INSERT INTO users (name, email) VALUES ('user-one', 'one@example.com'), ('user-two', NULL);
   ```

3. **Build the pool with a bound on every wait:**
   ```rust
   let mut options = PgConnectOptions::from_str(&env::var("DATABASE_URL")?)?
       .application_name("async-http-lab");
   if statement_timeout_ms > 0 {
       options = options.options([("statement_timeout", statement_timeout_ms)]);
   }
   let pool = PgPoolOptions::new()
       .max_connections(pool_max)
       .acquire_timeout(Duration::from_millis(acquire_ms))
       .connect_with(options)
       .await?;
   ```
   - `max_connections` caps how many connections the pool keeps; its default is 10 ✅[^pool-opts] ✅[^pool-src].
   - `acquire_timeout` caps the whole wait inside `Pool::acquire()`: waiting for a permit, testing an idle connection (on by default, `test_before_acquire`) and opening a new connection; its default is 30 s ✅[^pool-opts] ✅[^pool-src].
   - `connect_with` opens at least one connection before it returns, so a wrong URL fails at start-up; `connect_lazy` opens none ✅[^pool-opts].
   - `options` adds startup options to every connection, with `statement_timeout` as the documented example ✅[^pg-opts]. PostgreSQL then aborts any statement that runs longer; a value without unit is milliseconds and 0, the default, turns it off ✅[^st].
   - `application_name` names the connections, which makes them easy to find in `pg_stat_activity` ✅[^pg-opts].

4. **Build the router with state, routes and tower layers:**
   ```rust
   let app = Router::new()
       .route("/health", get(health))
       .route("/upload", post(upload))
       .route("/db/sleep/{secs}", get(db_sleep))
       .route("/users/{id}", get(user_checked))
       .layer(
           ServiceBuilder::new()
               .layer(TimeoutLayer::with_status_code(StatusCode::REQUEST_TIMEOUT, Duration::from_millis(timeout_ms)))
               .layer(RequestBodyLimitLayer::new(body_limit)),
       )
       .with_state(AppState { pool: pool.clone() });
   ```
   - `{id}` captures one path segment for the `Path` extractor ✅[^router]. `with_state` supplies the state that handlers extract with `State`; it is global to every request the router receives ✅[^router].
   - `ServiceBuilder` runs its layers top to bottom, so the timeout wraps the body limit and the handler ✅[^mw].
   - tower-http's `TimeoutLayer` answers a late request with a status code and an empty body. tower's own `Timeout` turns lateness into an error instead, and an HTTP service that returns errors ends the connection without a response, which is why axum's middleware guide wraps it in `HandleErrorLayer` ✅[^timeout] ✅[^mw]. `TimeoutLayer::new` is deprecated since tower-http 0.6.7 in favour of `with_status_code` ✅[^timeout-layer].
   - `RequestBodyLimitLayer` answers 413 without calling the handler when `Content-Length` is over the limit; without that header it wraps the body, so reading past the limit fails, and a body that is never read raises no error ✅[^limit]. axum's own `DefaultBodyLimit` (2 MB) applies only to extractors that use it, such as `Bytes`, `String`, `Json` and `Form`, while `RequestBodyLimit` applies to every request ✅[^dbl].

5. **Keep blocking calls off the worker threads:**
   ```rust
   async fn spawn_blocking(Path(ms): Path<u64>) -> String {
       tokio::task::spawn_blocking(move || std::thread::sleep(Duration::from_millis(ms)))
           .await
           .expect("blocking task");
       format!("blocked a blocking-pool thread for {ms} ms\n")
   }
   ```
   `spawn_blocking` runs the closure on the runtime's blocking thread pool; a started closure cannot be aborted, and long-lived blocking loops belong on a dedicated `std::thread` ✅[^spawn-blocking]. The runtime side of this is in `rust/async/tokio-runtime-tasks-and-cancellation.md`.

6. **Write queries that the compiler checks:**
   ```rust
   #[derive(Debug)]
   struct User { id: i32, name: String, email: Option<String> }

   let user = sqlx::query_as!(User, "SELECT id, name, email FROM users WHERE id = $1", id)
       .fetch_optional(&state.pool)
       .await?;
   ```
   At build time the macro needs `DATABASE_URL` pointing at a database with the schema, or the saved `.sqlx` data ✅[^query]. It reads column types and nullability from the database, so the nullable `email` must be an `Option<String>` (Verify 6). `sqlx::query_as::<_, (i32, String, Option<String>)>("...")` with `.bind(id)` is the same query checked only when it runs.

7. **Serve, and shut down gracefully on Ctrl+C and SIGTERM:**
   ```rust
   let listener = tokio::net::TcpListener::bind(&listen).await?;
   axum::serve(listener, app).with_graceful_shutdown(shutdown_signal()).await?;
   pool.close().await;

   async fn shutdown_signal() {
       let ctrl_c = async { tokio::signal::ctrl_c().await.expect("ctrl_c handler") };
       #[cfg(unix)]
       let other = async {
           tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
               .expect("SIGTERM handler").recv().await;
       };
       #[cfg(windows)]
       let other = async {
           tokio::signal::windows::ctrl_break().expect("ctrl_break handler").recv().await;
       };
       tokio::select! { _ = ctrl_c => {}, _ = other => {} }
   }
   ```
   - `axum::serve` takes the Tokio listener and speaks HTTP/1 and HTTP/2; it has no configuration of its own, and hyper or hyper-util are the way to configure the server ✅[^serve].
   - When the signal future completes, `serve` stops its accept loop and drops the listener, tells each open connection to shut down gracefully (hyper's `graceful_shutdown`, which turns keep-alive off), and returns only after every connection task has ended ✅[^serve-src] ✅[^graceful] ✅[^hyper].
   - `tokio::signal::ctrl_c` is the portable Ctrl+C: SIGINT on Unix, `CTRL_C_EVENT` on Windows ✅[^ctrlc]. SIGTERM, which `docker stop` sends first, needs `signal::unix::signal(SignalKind::terminate())` ✅[^sigkind] ✅[^docker-stop]. Windows also has `ctrl_break`, `ctrl_close`, `ctrl_logoff` and `ctrl_shutdown` listeners ✅[^tokio-win].
   - Graceful shutdown waits for every in-flight request, so the request timeout of step 4 is also the longest a shutdown can take for a request that never ends on its own (Verify 5).
   - That wait did not cover an upgraded WebSocket connection in the one lab run of `rust/project-structure/service-transports-and-integrations.md` (section 3, axum 0.8.9), with the socket task's close branch switched off: `serve` returned while 1 socket task was still open, the program exited without waiting for it, and the client saw "Connection reset without closing handshake" ✅[^ws-lab], so such sockets need a shutdown signal of their own.
   - For a protocol other than HTTP, keep the same `TcpListener` and write the loop yourself: `accept`, then one spawned task per socket ✅[^io].

8. **Save the query data for builds without a database:**
   ```console
   $ cargo install sqlx-cli@0.9.1 --locked --no-default-features --features postgres
   $ cargo sqlx prepare                 # needs DATABASE_URL and the database
   $ git add .sqlx                      # one query-<hash>.json per checked query
   $ SQLX_OFFLINE=true cargo build      # CI or Docker: never contacts a database
   $ cargo sqlx prepare --check         # CI: fails when .sqlx is out of date
   ```
   `prepare` writes `.sqlx` in the current directory, and `--check` exits non-zero when `.sqlx` no longer matches the queries or the schema ✅[^cli]. A set `DATABASE_URL` wins over `.sqlx`, so a stray `DATABASE_URL` or `.env` makes the build try the database; `SQLX_OFFLINE=true` forces the saved data ✅[^cli] ✅[^macros-src]. Queries behind a Cargo feature are saved only when that feature is on: `cargo sqlx prepare -- --all-targets --all-features` ✅[^cli].

## Verify
Every output below is from the lab in `research/rust/async-http-service-lab/`, run natively on Windows 11 x64 (Smart App Control off) ✅[^win] and in `rust:1.100.0` on linux/amd64 ✅[^linux]; both runs printed the same responses unless a check says otherwise. Server lines come from the server's numbered log (`[server NN]`), which shows the order of events without timestamps. `curl` was run with `-sS -w '[HTTP %{http_code}]\n'`, so the status code follows the body.

1. **Request timeout and body limit** (`REQUEST_TIMEOUT_MS=1000 BODY_LIMIT=1024`) ✅[^win] ✅[^linux]:
   ```console
   $ curl -i http://127.0.0.1:3000/slow/3000
   HTTP/1.1 408 Request Timeout
   content-length: 0
   $ curl -X POST --data-binary @body-500.bin http://127.0.0.1:3000/upload
   received 500 bytes
   [HTTP 200]
   $ curl -i -X POST --data-binary @body-2000.bin http://127.0.0.1:3000/upload
   HTTP/1.1 413 Payload Too Large
   length limit exceeded[HTTP 413]
   $ curl -i -X POST -H 'Transfer-Encoding: chunked' --data-binary @body-2000.bin http://127.0.0.1:3000/upload
   HTTP/1.1 413 Payload Too Large
   Failed to buffer the request body: length limit exceeded[HTTP 413]
   ```
   The server log shows `GET /slow/3000: handler future dropped before it finished`: the timeout cancels by dropping the handler. With `Content-Length` the layer itself answers (`length limit exceeded`); with a chunked body the `Bytes` extractor hits the limit while reading (`Failed to buffer the request body: ...`). Some header lines are left out above.

2. **Blocking handler against `spawn_blocking`**, on a runtime with one worker thread (`WORKERS=1`), `/health` sent 0.5 s after the slow request ✅[^win] ✅[^linux]:
   ```console
   [server 02] GET /block/2000 started: std::thread::sleep on a runtime worker thread
   [server 03] GET /block/2000 finished
   [server 04] GET /health served
   [server 05] GET /spawn-blocking/2000 started: std::thread::sleep inside spawn_blocking
   [server 06] GET /health served
   [server 07] GET /spawn-blocking/2000 finished
   ```
   With `std::thread::sleep` in the handler, `/health` was served only after the block ended; inside `spawn_blocking` it was served while the sleep was still running. The worker count was 1 to make the effect certain; with N workers, N blocked handlers stall the server the same way.

3. **Pool exhausted** (`POOL_MAX=2 ACQUIRE_TIMEOUT_MS=1000`), three concurrent `GET /db/sleep/3`, each holding a connection in `pg_sleep(3)` ✅[^win] ✅[^linux]: two answered `slept 3 s in PostgreSQL` with 200, and the one that found no free connection failed after the 1 s acquire timeout with
   ```console
   pool timed out while waiting for an open connection
   PoolTimedOut
   [HTTP 500]
   ```
   The first line is `sqlx::Error`'s `Display`, the second its `Debug` ✅[^error-src].

4. **A request cancelled mid-query** (`POOL_MAX=1 ACQUIRE_TIMEOUT_MS=1000 REQUEST_TIMEOUT_MS=2000`), `GET /db/sleep/8` ✅[^win] ✅[^linux]:
   ```console
   $ curl http://127.0.0.1:3000/db/sleep/8
   [HTTP 408]
   $ psql -c "SELECT pid, state, wait_event, query FROM pg_stat_activity WHERE application_name = 'async-http-lab'"
    pid | state  | wait_event |        query
   -----+--------+------------+---------------------
    341 | active | PgSleep    | SELECT pg_sleep($1)
   $ curl http://127.0.0.1:3000/db/stats
   pool size=1 idle=0
   $ curl http://127.0.0.1:3000/db/sleep/0
   pool timed out while waiting for an open connection
   (6 s later)
   $ psql -c "..."
    341 | idle  | ClientRead | SELECT pg_sleep($1)
   $ curl http://127.0.0.1:3000/db/stats
   pool size=1 idle=1
   $ curl http://127.0.0.1:3000/db/sleep/0
   slept 0 s in PostgreSQL
   ```
   The handler future was dropped at 2 s, but PostgreSQL kept running the query (`active`, `PgSleep` ✅[^activity]) and the pool's only connection stayed checked out, so the next request timed out waiting for it. After the query ended, the same backend (pid 341 on Windows, 493 on Linux) was `idle` and back in the pool. A client that disconnects (`curl --max-time 1` on `/db/sleep/6`) gave the same picture: hyper dropped the handler future (`handler future dropped before it finished` in the log), the backend stayed `active` with `pool size=1 idle=0`, and became `idle` and reusable when `pg_sleep(6)` ended.

   Why: dropping a `PoolConnection` spawns a task that returns it to the pool, and that task first pings the connection, because an executor future dropped mid-`.await` can leave it in an inconsistent state ✅[^conn-src]. On PostgreSQL the ping sends `Sync` and reads messages until every pending `ReadyForQuery` has arrived ✅[^pg-src], which is when the abandoned query ends. sqlx sends no cancel request; PostgreSQL cancels a running query only through a separate connection that carries a `CancelRequest` with the backend's key ✅[^cancel] ✅[^pg-src].

   **The fix**, `STATEMENT_TIMEOUT_MS=1500` with a 5 s request timeout ✅[^win] ✅[^linux]:
   ```console
   $ curl http://127.0.0.1:3000/db/sleep/8
   error returned from database: canceling statement due to statement timeout at line 3443
   Database(PgDatabaseError { severity: Error, code: "57014", message: "canceling statement due to statement timeout", ...
   [HTTP 500]
   $ curl http://127.0.0.1:3000/db/stats
   pool size=1 idle=1
   $ curl http://127.0.0.1:3000/db/sleep/0
   slept 0 s in PostgreSQL
   ```
   PostgreSQL stopped the statement after 1.5 s and the connection was free at once. Keep `statement_timeout` below the request timeout so the database gives up first.

5. **Graceful shutdown.** Natively on Windows, Ctrl+C sent to the server's console while `GET /slow/3000` was in flight ✅[^win]:
   ```console
   [server 02] GET /slow/3000 started
   [server 03] shutdown signal received (ctrl_c): stop accepting, let in-flight requests finish
   [server 04] GET /slow/3000 finished
   [server 05] axum::serve returned: every connection is closed
   [server 06] pool closed, exiting
   -- the in-flight request:
   slept 3000 ms
   [HTTP 200]
   -- a new request 0.5 s after the signal:
   curl: (7) Failed to connect to 127.0.0.1:3000 after 0 ms: Could not connect to server
   ```
   On Linux, `kill -TERM` gave the same sequence with `shutdown signal received (SIGTERM)` ✅[^linux]. With a 2 s request timeout and an in-flight `GET /slow/6000`, the shutdown did not wait 6 s: the timeout answered `408`, the log showed `handler future dropped before it finished`, then `axum::serve returned` ✅[^win] ✅[^linux].

   **`docker stop`**, with the server as PID 1 of its container ✅[^linux]:

   | Server listens for | `docker stop -t N` | Container exit code | In-flight request |
   |---|---|---|---|
   | Ctrl+C and SIGTERM | `-t 10` | 0 | `slept 3000 ms`, `[HTTP 200]` |
   | Ctrl+C only (`ONLY_CTRL_C=1`) | `-t 3` | 137 | `curl: (52) Empty reply from server`; the log ends at `GET /slow/6000 started`, with no shutdown line |

   `docker stop` sends SIGTERM, then SIGKILL when the grace period (10 s by default for Linux containers) ends ✅[^docker-stop]. Inside a PID namespace, PID 1 receives a signal sent from outside only if it has installed a handler for it, SIGKILL and SIGSTOP excepted ✅[^pidns], so a server with only a Ctrl+C handler ignores the SIGTERM and is killed (137 = 128 + 9).

6. **Checked against runtime queries**, natively on Windows ✅[^cc] and, for the offline build, on linux/amd64 ✅[^linux]:

   | Case | Checked (`query!` / `query_as!`) | Runtime (`query_as`) |
   |---|---|---|
   | Misspelled column `nmae` | Compile error: `error: error returned from database: column "nmae" does not exist at line 3829` | Compiles; the request fails: `error returned from database: column "nmae" does not exist at line 3829` |
   | Nullable `email` read as `String` | Compile error: ``error[E0277]: the trait bound `std::string::String: From<Option<std::string::String>>` is not satisfied`` | Compiles; fails only on a row with `NULL`: ``error occurred while decoding column 2: unexpected null; try decoding as an `Option` `` |
   | Correct query, user 2 | `Some(User { id: 2, name: "user-two", email: None })` | `Some((2, "user-two", None))` |

   `at line 3829` is the line in PostgreSQL's own source file (`parse_relation.c`) that raised the error, not a line of your SQL: sqlx's `Display` appends the server's `line` field ✅[^pg-err-src] ✅[^win].

   Build modes of the same crate, natively on Windows ✅[^cc]:

   | `DATABASE_URL` | `SQLX_OFFLINE` | `.sqlx` | Result |
   |---|---|---|---|
   | live database | unset | — | builds; `cargo sqlx prepare` wrote one file, `query-8395b656….json` (975 bytes) |
   | unset | `true` | present | builds |
   | unset | unset | present | builds |
   | a port where nothing listens | unset | present | `error: error communicating with database: No connection could be made because the target machine actively refused it. (os error 10061)` |
   | the same | `true` | present | builds |
   | unset | `true` | missing the query | ``error: `SQLX_OFFLINE=true` but there is no cached data for this query, run `cargo sqlx prepare` to update the query cache or unset `SQLX_OFFLINE` `` |

   `cargo sqlx prepare --check` passed (exit 0), and with the extra feature-gated query compiled in (`-- --features new-query`) failed with `error: prepare check failed: .sqlx is missing one or more queries; you should re-run sqlx prepare` (exit 1) ✅[^cc]. On linux/amd64, `cargo build --offline --locked` with `SQLX_OFFLINE=true` in a container started with `--network none` built the crate from the `.sqlx` written on Windows, and the feature-gated query failed there with the same message ✅[^linux].

7. **Load: pool size against `acquire_timeout`.** How pool size and `acquire_timeout` change the share of `PoolTimedOut` answers and the latency under 200 concurrent requests could not be measured during the runs above, because other jobs shared the machine; the lab's `quiet-wave.ps1` was run once then for correctness only. It ran again later, alone on the machine, with Windows reporting 16.2% CPU use just before ✅[^load]. For each setting it started the server with `REQUEST_TIMEOUT_MS=30000`, so the request timeout never fired, and the lab's `load` client sent 200 concurrent `GET /db/sleep/0.1`, one TCP connection each; every request holds a pooled connection for at least the 0.1 s of `pg_sleep(0.1)`. The client times each request from just before its TCP connect to the end of the response ✅[^lab] ✅[^load]:

   | `POOL_MAX` | `ACQUIRE_TIMEOUT_MS` | `200 OK` | `500`, `PoolTimedOut` | Wall time | p50 | p99 |
   |---|---|---|---|---|---|---|
   | 5 | 1000 | 71 | 129 | 1.62 s | 1.017 s | 1.611 s |
   | 5 | 5000 | 200 | 0 | 4.34 s | 2.246 s | 4.333 s |
   | 20 | 1000 | 162 | 38 | 1.29 s | 925 ms | 1.261 s |
   | 20 | 5000 | 200 | 0 | 1.47 s | 943 ms | 1.462 s |

   p50 and p99 are the latencies that 50% and 99% of the 200 requests stayed within; wall time runs from just before the first request to the end of the last response ✅[^lab].

   **Conditions.** One laptop (Intel Core i7-10750H, 12 logical CPUs, AC power), Windows 11 x64 native (Smart App Control off), one run per setting on 2026-12-03 at 06:39 UTC, so the spread between runs is unknown ✅[^load]. The server and the load client were the binaries of the runs above, a debug build: `cargo build` uses the `dev` profile, `opt-level = 0`, no optimizations ✅[^cargo-profiles]. The server ran one Tokio worker per CPU (`workers=default`), and PostgreSQL 18.3 ran in Docker Desktop, reached through `127.0.0.1:55421` ✅[^lab]. This check ran natively on Windows only; Linux, a release build, another machine or a database on another host was not measured.

   **What the server log shows.** The server numbers its events, so their order is known, though not their times ✅[^load]:

   | Setting | Events in order (handlers started, queries finished, `PoolTimedOut` answers) |
   |---|---|
   | 5 connections, 1000 ms | 166 started · 16 finished · 34 started · 25 finished · 120 timed out · 25 finished · 9 timed out · 5 finished |
   | 5 connections, 5000 ms | 168 started · 16 finished · 32 started · 184 finished |
   | 20 connections, 1000 ms | 177 started · 21 finished · 23 started · 98 finished · 38 timed out, with 2 finished among them · 41 finished |
   | 20 connections, 5000 ms | 165 started · 6 finished · 35 started · 194 finished |

   - The pool grew on demand from the one connection that `connect_with` opened (step 3): the first handlers logged `pool size=1`, and with `POOL_MAX=20` and 1000 ms the size went 1, 2, 3, 4, 5, 6, 13, 14, 20 over the first 22 handler starts ✅[^load]. While the pool is below `max_connections`, `acquire()` opens a new connection instead of waiting, and the default `min_connections` is 0 ✅[^pool-inner] ✅[^pool-src].
   - Most requests reached a handler at once, but not all: 165 to 177 handlers started before the first query finished, and the other 23 to 35 only after 6 to 21 queries had finished ✅[^load]. The lab does not show where the late ones waited.

   **Why these numbers.** The mechanism comes from the sqlx source; the per-turn times are averages derived from the table, not measured parts:
   1. **Each wait has its own deadline.** A handler calls `acquire()` when it starts, and its deadline is that moment plus `acquire_timeout` ✅[^pool-inner]. Waiters get connections first come, first served: `fair` is on by default ✅[^pool-src].
   2. **A turn costs more than the query.** Each request takes a connection with a ping (`test_before_acquire`, step 3), runs its query, and the connection goes back to the pool only after another ping (Verify 4) ✅[^pool-inner] ✅[^conn-src].
   3. **The floor and the measured drain time.** 200 requests over P connections need at least 200 ÷ P × 0.1 s: 4.0 s with 5 connections and 1.0 s with 20. With 5000 ms, where nothing timed out, they took 4.34 s and 1.47 s: on average 4.34 ÷ 40 = 0.109 s per turn of 5 connections, and 1.47 ÷ 10 = 0.147 s per turn of 20; both averages include opening the pool's other 4 or 19 connections at the start. Which part of the extra time went to pings, connection opening or the debug build was not measured.
   4. **The timeouts follow from the drain time.** The 166 (5 connections) or 177 (20 connections) requests whose handlers started before the first query finished reach their deadlines together, about 1.0 s later. By then a pool turning at those rates has served about 1.0 ÷ 0.109 × 5 = 46 of them with 5 connections and 1.0 ÷ 0.147 × 20 = 136 with 20, which leaves 166 − 46 = 120 and 177 − 136 = 41 to time out. The log shows 120 and 38. This is an estimate from averages, not a measurement.
   5. **Why 20 connections still lost 38 requests**, although 20 connections × 0.1 s fit 200 requests into 1.0 s: that floor assumes every connection exists from the first moment and starts its next query the instant the last one ends. The pool started with one connection, a turn took 0.147 s on average, and the deadline was exactly the floor, so the last turns came too late.
   6. **Why 5 connections served 71, more than 10 turns × 5 = 50 in 1 s.** The 34 handlers that started late had later deadlines, and the pool went on serving them until about 1.6 s, the wall time. The log fits this: 41 queries had finished when the 120 timed out, and with all 5 connections busy at that point that makes 46 early requests served (166 − 120 = 46); the other 71 − 46 = 25 successes were late requests, and the 9 late requests left over timed out at the end (25 + 9 = 34).
   7. **Latency is the place in the queue.** With 5000 ms nothing failed, and a request's latency was mostly its wait: the median waited about half the drain time (p50 2.246 s of 4.34 s) and the slowest nearly all of it (p99 4.333 s). With 5 connections and 1000 ms, 129 of 200 requests (65%) failed after waiting their full second, so the median request (1.017 s) was a failure. A shorter `acquire_timeout` turns waiting into errors and adds no capacity: the pool served 71 requests in 1.62 s instead of 200 in 4.34 s.

   To size `acquire_timeout` for a burst, compare it with the drain time: at least burst ÷ `max_connections` × the time each request holds a connection, plus what each turn adds. In this lab the drain took 1.09 times the floor with 5 connections (4.34 ÷ 4.0) and 1.47 times with 20 (1.47 ÷ 1.0).

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| ``use of deprecated associated function `tower_http::timeout::TimeoutLayer::new` `` | Deprecated since tower-http 0.6.7 ✅[^timeout-layer] | `TimeoutLayer::with_status_code(StatusCode::REQUEST_TIMEOUT, d)` |
| `408 Request Timeout` with an empty body | The `TimeoutLayer` limit passed; the handler future was dropped ✅[^timeout] ✅[^win] | Raise the limit for that route, or make the handler faster; database work it started may still run (next rows) |
| 413 `length limit exceeded` | `Content-Length` above `RequestBodyLimitLayer` ✅[^limit] ✅[^win] | Raise the limit, or send less |
| 413 `Failed to buffer the request body: length limit exceeded` | A body without `Content-Length` (chunked) passed the limit while the extractor read it ✅[^limit] ✅[^win] | The same; `DefaultBodyLimit` (2 MB) also applies to `Bytes`, `String`, `Json` and `Form` ✅[^dbl] |
| `pool timed out while waiting for an open connection` (`PoolTimedOut`) | Every connection stayed checked out for longer than `acquire_timeout` ✅[^pool-opts] ✅[^win]; under a burst, the queue takes longer to drain than `acquire_timeout` (Verify 7: 129 of 200 with 5 connections and 1 s) ✅[^load] | Shorter transactions, `statement_timeout`, a larger `max_connections` within the server's connection limit, fewer concurrent requests, or an `acquire_timeout` above the drain time (Verify 7) |
| The pool stays busy after requests time out or clients disconnect; `pg_stat_activity` shows `active` queries nobody waits for | Dropping the future does not cancel the query; the connection returns to the pool only after the query ends ✅[^conn-src] ✅[^pg-src] ✅[^win] | Set `statement_timeout` through `PgConnectOptions::options` (Verify 4) |
| `/health` and every other request stall while one handler runs | A blocking call (`std::thread::sleep`, blocking I/O, heavy CPU) on a worker thread ✅[^win] | Move it into `spawn_blocking` ✅[^spawn-blocking] |
| `docker stop` takes the whole grace period, exit code 137, in-flight requests cut off | No SIGTERM handler, and PID 1 ignores signals it has no handler for ✅[^pidns] ✅[^linux] | Listen for `SignalKind::terminate()` as well as `ctrl_c` (step 7) |
| Shutdown hangs | Graceful shutdown waits for every in-flight request ✅[^serve-src] | Keep the request timeout; it bounds the wait (Verify 5) |
| `error returned from database: ... at line 3829` | `line` is PostgreSQL's source line, not your SQL's ✅[^pg-err-src] | Read the message and the `hint` field (`Perhaps you meant to reference the column "users.name".`) ✅[^win] |
| ``unexpected null; try decoding as an `Option` `` | A nullable column decoded into a non-`Option` type ✅[^win] | Use `Option<T>`, or `query_as!`, which catches it at build time ✅[^cc] |
| Build fails in `query!` with `error communicating with database` | `DATABASE_URL` is set, so the macro goes to the database even with `.sqlx` present ✅[^cli] ✅[^cc] | Unset `DATABASE_URL`, or set `SQLX_OFFLINE=true` |
| ``error: `SQLX_OFFLINE=true` but there is no cached data for this query`` | A query was added or changed after the last `cargo sqlx prepare`, or sits behind a feature that `prepare` did not compile ✅[^macros-src] ✅[^cli] ✅[^cc] | Run `cargo sqlx prepare` again, with `-- --all-targets --all-features` for gated queries; commit `.sqlx` |
| `send-ctrl-c` style tools stop the wrong process on Windows | `CTRL_C_EVENT` cannot be limited to a process group: it reaches every process on the caller's console ✅[^gcce] | Run the server in its own console, as the lab's `run-windows.ps1` does, or listen for `ctrl_break` and send `CTRL_BREAK_EVENT` to its process group ✅[^gcce] ✅[^tokio-win] |

## Takeaways
- Put a limit on every wait: a request timeout layer, a body limit layer, `acquire_timeout` on the pool and `statement_timeout` on the database. [rule-candidate]
- Keep `statement_timeout` shorter than the request timeout: a dropped request future leaves its query running and its connection checked out. [rule-candidate]
- Compare `acquire_timeout` with the time the pool needs to work through a burst, burst ÷ `max_connections` × hold time plus overhead; a shorter timeout turns the excess into `PoolTimedOut` errors and adds no capacity (Verify 7).
- Listen for SIGTERM as well as Ctrl+C in any service that runs in a container. [rule-candidate]
- Use tower-http's `TimeoutLayer::with_status_code`, not tower's `Timeout`, unless you also add `HandleErrorLayer`.
- Move blocking calls into `spawn_blocking`; one blocked worker stalls every request scheduled on it.
- Prefer `query!`/`query_as!` and commit `.sqlx`; run `cargo sqlx prepare --check` in CI and build with `SQLX_OFFLINE=true`. [rule-candidate]

## Verification status
- Verified: 119 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- `research/rust/async-http-service-lab/` — the lab crate (`Cargo.toml`, `Cargo.lock`, `src/`, `.sqlx/`, `setup.sql`) and its scripts `run-windows.ps1`, `compile-checks.ps1`, `run-linux.sh` and `quiet-wave.ps1`; PostgreSQL 18.3 in the `postgres:18.3` image (`sha256:7e32e9833a6fb1c92c32552794cb6ed569d51b445a54907d35fc112ef39684db`), Docker Desktop 29.9.2, Intel Core i7-10750H, 2026-12-03. [^lab]
- `research/rust/async-http-service-lab/out/run-windows-native.txt` — runtime behaviours on Windows 11 x64 native (Smart App Control off), Rust 1.100.0 `x86_64-pc-windows-msvc`, curl 8.22.0, 2026-12-03 03:10–03:11 UTC. [^win]
- `research/rust/async-http-service-lab/out/compile-checks-windows-native.txt` — `query!` compile errors, `cargo sqlx prepare`, offline builds and `--check`, Windows 11 x64 native, Rust 1.100.0, sqlx-cli 0.9.1, 2026-12-03. [^cc]
- `research/rust/async-http-service-lab/out/run-linux-amd64.txt` — offline build with `--network none` and the runtime behaviours with SIGTERM and `docker stop`, linux/amd64 in `rust:1.100.0` (`rust@sha256:e84068000361bf3d4a5ba2b7647f62893528b1eb9f847d7a23b493f5ce8ea254`), 2026-12-03. [^linux]
- `research/rust/async-http-service-lab/out/quiet-wave-windows-native.txt`, `out/quiet-wave-cpu.txt` and `out/quiet-wave-server/` (the four server logs) — `pwsh -NoProfile -File quiet-wave.ps1 -Bin <debug dir>` with the debug binaries of the runs above (their source is the committed `src/`), PostgreSQL 18.3 recreated per the lab README, alone on the machine; Windows 11 x64 native (Smart App Control off), Intel Core i7-10750H, AC power, pwsh 7.6.9, 2026-12-03 06:39:07–06:39:18 UTC. [^load]
- `research/rust/rust-service-structure-2026-12-15/out/s3-websocket.txt` — a later lab (2026-12-15, Rust 1.100.1, axum 0.8.9, Windows 11 x64 native, one run): stopping the service with one WebSocket open, with and without a close branch in the socket task. [^ws-lab]
- [serve in axum](https://docs.rs/axum/0.8.9/axum/fn.serve.html) — axum 0.8.9 docs, 2026. Backs: takes a Tokio listener, HTTP/1 and HTTP/2, no configuration (hyper or hyper-util for that). [^serve]
- [Serve in axum::serve](https://docs.rs/axum/0.8.9/axum/serve/struct.Serve.html) — axum 0.8.9 docs, 2026. Backs: `with_graceful_shutdown` returns `Ok(())` only after the signal future completes. [^graceful]
- [axum src/serve/mod.rs](https://docs.rs/crate/axum/0.8.9/source/src/serve/mod.rs) — axum 0.8.9 source, 2026. Backs: on the signal the accept loop stops and the listener is dropped, each connection gets `graceful_shutdown`, and `serve` waits for every connection task. [^serve-src]
- [Connection in hyper::server::conn::http1](https://docs.rs/hyper/1.13.0/hyper/server/conn/http1/struct.Connection.html) — hyper 1.13.0 docs, 2026. Backs: `graceful_shutdown` starts a graceful shutdown of the connection (its source disables keep-alive). [^hyper]
- [axum::middleware](https://docs.rs/axum/0.8.9/axum/middleware/index.html) — axum 0.8.9 docs, 2026. Backs: `ServiceBuilder` runs layers top to bottom; fallible middleware such as tower's `TimeoutLayer` needs `HandleErrorLayer`. [^mw]
- [Router in axum](https://docs.rs/axum/0.8.9/axum/struct.Router.html) — axum 0.8.9 docs, 2026. Backs: `/{key}` captures, `with_state` supplies global state. [^router]
- [DefaultBodyLimit in axum::extract](https://docs.rs/axum/0.8.9/axum/extract/struct.DefaultBodyLimit.html) — axum 0.8.9 docs, 2026. Backs: 2 MB default for `Bytes`, `String`, `Json`, `Form`; local versus global `RequestBodyLimit`. [^dbl]
- [tower_http::timeout](https://docs.rs/tower-http/0.7.1/tower_http/timeout/index.html) — tower-http 0.7.1 docs, 2026. Backs: empty-body response with a status code; tower's error-based timeout ends the connection without a response. [^timeout]
- [TimeoutLayer in tower_http::timeout](https://docs.rs/tower-http/0.7.1/tower_http/timeout/struct.TimeoutLayer.html) — tower-http 0.7.1 docs, 2026. Backs: `new` deprecated since 0.6.7, `with_status_code`, 408 by default. [^timeout-layer]
- [tower_http::limit](https://docs.rs/tower-http/0.7.1/tower_http/limit/index.html) — tower-http 0.7.1 docs, 2026. Backs: 413 on `Content-Length` before the service runs; `Limited` body error without it; no error if the body is never read. [^limit]
- [spawn_blocking in tokio::task](https://docs.rs/tokio/1.54.1/tokio/task/fn.spawn_blocking.html) — Tokio 1.54.1 docs, 2026. Backs: blocking thread pool, cannot abort a started closure, dedicated threads for long-lived work. [^spawn-blocking]
- [ctrl_c in tokio::signal](https://docs.rs/tokio/1.54.1/tokio/signal/fn.ctrl_c.html) — Tokio 1.54.1 docs, 2026. Backs: portable Ctrl+C on Unix and Windows; the Unix handler stays for the life of the process. [^ctrlc]
- [SignalKind in tokio::signal::unix](https://docs.rs/tokio/1.54.1/tokio/signal/unix/struct.SignalKind.html) — Tokio 1.54.1 docs, 2026. Backs: `terminate()` is SIGTERM, `interrupt()` is SIGINT. [^sigkind]
- [tokio::signal::windows](https://docs.rs/tokio/1.54.1/tokio/signal/windows/index.html) — Tokio 1.54.1 docs, 2026. Backs: `ctrl_break`, `ctrl_c`, `ctrl_close`, `ctrl_logoff`, `ctrl_shutdown` through `SetConsoleCtrlHandler`. [^tokio-win]
- [I/O](https://tokio.rs/tokio/tutorial/io) — Tokio tutorial, living. Backs: `TcpListener` accept loop with one spawned task per socket. [^io]
- [Framing](https://tokio.rs/tokio/tutorial/framing) — Tokio tutorial, living. Backs: turning a byte stream into frames with a buffered connection. [^framing]
- [PoolOptions in sqlx::pool](https://docs.rs/sqlx/0.9.1/sqlx/pool/struct.PoolOptions.html) — sqlx 0.9.1 docs, 2026. Backs: `max_connections`, the phases `acquire_timeout` covers, `test_before_acquire` on by default, `connect` versus `connect_lazy`. [^pool-opts]
- [sqlx-core src/pool/options.rs](https://docs.rs/crate/sqlx-core/0.9.1/source/src/pool/options.rs) — sqlx-core 0.9.1 source, 2026. Backs: defaults `max_connections` 10 and `acquire_timeout` 30 s; `min_connections` 0; `fair` true, connections issued first come, first served (Verify 7). [^pool-src]
- [sqlx-core src/pool/inner.rs](https://docs.rs/crate/sqlx-core/0.9.1/source/src/pool/inner.rs) — sqlx-core 0.9.1 source, 2026. Backs: the acquire deadline counts from the call to `acquire()`; an idle connection is pinged before it is handed out when `test_before_acquire` is on; below `max_connections`, `acquire()` opens a new connection (Verify 7). [^pool-inner]
- [sqlx-core src/pool/connection.rs](https://docs.rs/crate/sqlx-core/0.9.1/source/src/pool/connection.rs) — sqlx-core 0.9.1 source, 2026. Backs: drop spawns the return to the pool, which pings first because a future dropped mid-`.await` can leave the connection inconsistent. [^conn-src]
- [sqlx-core src/error.rs](https://docs.rs/crate/sqlx-core/0.9.1/source/src/error.rs) — sqlx-core 0.9.1 source, 2026. Backs: the `PoolTimedOut` and database error messages. [^error-src]
- [sqlx-postgres src/connection/mod.rs](https://docs.rs/crate/sqlx-postgres/0.9.1/source/src/connection/mod.rs) — sqlx-postgres 0.9.1 source, 2026. Backs: `ping` writes `Sync` and waits for every pending `ReadyForQuery`; no cancel request is sent. [^pg-src]
- [sqlx-postgres src/error.rs](https://docs.rs/crate/sqlx-postgres/0.9.1/source/src/error.rs) — sqlx-postgres 0.9.1 source, 2026. Backs: `Display` appends ` at line {line}`, the source-code line where the server reported the error. [^pg-err-src]
- [PgConnectOptions in sqlx::postgres](https://docs.rs/sqlx/0.9.1/sqlx/postgres/struct.PgConnectOptions.html) — sqlx 0.9.1 docs, 2026. Backs: `options` startup key-value pairs with `statement_timeout` as the example; `application_name`. [^pg-opts]
- [query in sqlx](https://docs.rs/sqlx/0.9.1/sqlx/macro.query.html) — sqlx 0.9.1 docs, 2026. Backs: `DATABASE_URL` at build time or `.sqlx`; offline-mode steps. [^query]
- [sqlx-macros-core src/query/mod.rs](https://docs.rs/crate/sqlx-macros-core/0.9.1/source/src/query/mod.rs) — sqlx-macros-core 0.9.1 source, 2026. Backs: live database unless `SQLX_OFFLINE` is true; `.sqlx` looked up in `SQLX_OFFLINE_DIR`, the crate, then the workspace; the two error messages. [^macros-src]
- [sqlx-cli 0.9.1](https://docs.rs/crate/sqlx-cli/0.9.1) — sqlx-cli README, 2026. Backs: `prepare` writes `.sqlx`, `--check` for CI, `DATABASE_URL` takes precedence, `SQLX_OFFLINE=true`, `-- --all-targets --all-features`. [^cli]
- [sqlx Cargo.toml](https://docs.rs/crate/sqlx/0.9.1/source/Cargo.toml) — sqlx 0.9.1 manifest, 2026. Backs: default features, `macros`, `runtime-tokio`, the TLS features. [^sqlx-toml]
- [Profiles - The Cargo Book](https://doc.rust-lang.org/cargo/reference/profiles.html) — Rust project, living. Backs: `cargo build` uses the `dev` profile, `opt-level = 0` (Verify 7). [^cargo-profiles]
- [sqlx CHANGELOG](https://raw.githubusercontent.com/transact-rs/sqlx/main/CHANGELOG.md) — sqlx project, living. Backs: 0.9.0 and 0.9.1 release dates, the last 0.8.x, the 1.94.0 minimum. [^changelog]
- [statement_timeout, Client Connection Defaults](https://www.postgresql.org/docs/18/runtime-config-client.html) — PostgreSQL Global Development Group, version 18. Backs: aborts longer statements, milliseconds without unit, 0 disables. [^st]
- [The Cumulative Statistics System: pg_stat_activity](https://www.postgresql.org/docs/18/monitoring-stats.html) — PostgreSQL Global Development Group, version 18. Backs: `active` and `idle` states, the `query` column, the `PgSleep` and `ClientRead` wait events. [^activity]
- [Message Flow: Canceling Requests in Progress](https://www.postgresql.org/docs/18/protocol-flow.html) — PostgreSQL Global Development Group, version 18. Backs: a cancel goes over a new connection as `CancelRequest` with the backend's key data. [^cancel]
- [docker container stop](https://docs.docker.com/reference/cli/docker/container/stop/) — Docker, living. Backs: SIGTERM, then SIGKILL after the grace period; 10 s default for Linux containers. [^docker-stop]
- [pid_namespaces(7)](https://man7.org/linux/man-pages/man7/pid_namespaces.7.html) — Linux man-pages, living. Backs: init receives signals from an ancestor namespace only for installed handlers, SIGKILL and SIGSTOP excepted. [^pidns]
- [GenerateConsoleCtrlEvent function](https://learn.microsoft.com/en-us/windows/console/generateconsolectrlevent) — Microsoft, living. Backs: `CTRL_C_EVENT` cannot be limited to a process group; group 0 means every process on the caller's console; `CTRL_BREAK_EVENT` always calls handlers. [^gcce]

## Related
- `rust/async/tokio-runtime-tasks-and-cancellation.md` — runtime flavors, `spawn_blocking`, cancellation by dropping, `timeout`.
- `rust/best-practices/async-tasks-and-coordination.md` — shutting down background tasks in three steps (RB-A3), limiting in-flight work (RB-A1).
- `concurrency/blocking-in-async-runtimes.md` — blocking in async runtimes across languages.
- `postgresql/locking-deep-dive.md` — `statement_timeout`, `lock_timeout` and cancels on the server side.
