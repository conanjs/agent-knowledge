//! Lab server for knowledge/rust/async/building-an-async-http-service.md.
//! Configuration comes from environment variables (see README.md).

use std::{
    env,
    str::FromStr,
    sync::atomic::{AtomicU64, Ordering},
    time::Duration,
};

use axum::{
    Router,
    body::Bytes,
    extract::{Path, State},
    http::StatusCode,
    routing::{get, post},
};
use sqlx::{
    PgPool,
    postgres::{PgConnectOptions, PgPoolOptions},
};
use tower::ServiceBuilder;
use tower_http::{limit::RequestBodyLimitLayer, timeout::TimeoutLayer};

static SEQ: AtomicU64 = AtomicU64::new(1);

/// Prints one numbered server event, so the order of events is visible without timestamps.
macro_rules! log {
    ($($arg:tt)*) => {{
        let n = SEQ.fetch_add(1, Ordering::SeqCst);
        println!("[server {n:02}] {}", format!($($arg)*));
    }};
}

fn env_u64(name: &str, default: u64) -> u64 {
    env::var(name)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

#[derive(Clone)]
struct AppState {
    pool: PgPool,
}

/// Logs when a handler future is dropped before it finished: that is what cancellation looks like.
struct DropProbe {
    what: String,
    finished: bool,
}

impl DropProbe {
    fn new(what: String) -> Self {
        Self {
            what,
            finished: false,
        }
    }
}

impl Drop for DropProbe {
    fn drop(&mut self) {
        if !self.finished {
            log!("{}: handler future dropped before it finished", self.what);
        }
    }
}

type HandlerError = (StatusCode, String);

fn db_error(what: &str, e: sqlx::Error) -> HandlerError {
    log!("{what}: error: {e}");
    (StatusCode::INTERNAL_SERVER_ERROR, format!("{e}\n{e:?}\n"))
}

fn main() {
    let workers = env_u64("WORKERS", 0) as usize;
    let mut builder = tokio::runtime::Builder::new_multi_thread();
    if workers > 0 {
        builder.worker_threads(workers);
    }
    let runtime = builder.enable_all().build().expect("runtime");
    runtime.block_on(run(workers));
}

async fn run(workers: usize) {
    let listen = env::var("LISTEN").unwrap_or_else(|_| "127.0.0.1:3000".into());
    let pool_max = env_u64("POOL_MAX", 5) as u32;
    let acquire_ms = env_u64("ACQUIRE_TIMEOUT_MS", 1000);
    let timeout_ms = env_u64("REQUEST_TIMEOUT_MS", 5000);
    let body_limit = env_u64("BODY_LIMIT", 1024) as usize;
    let statement_timeout_ms = env_u64("STATEMENT_TIMEOUT_MS", 0);

    let mut options = PgConnectOptions::from_str(&env::var("DATABASE_URL").expect("DATABASE_URL"))
        .expect("DATABASE_URL")
        .application_name("async-http-lab");
    if statement_timeout_ms > 0 {
        // A startup parameter: PostgreSQL itself cancels any statement that runs longer.
        options = options.options([("statement_timeout", statement_timeout_ms)]);
    }
    let pool = PgPoolOptions::new()
        .max_connections(pool_max)
        .acquire_timeout(Duration::from_millis(acquire_ms))
        .connect_with(options)
        .await
        .expect("connect");

    let app = Router::new()
        .route("/health", get(health))
        .route("/slow/{ms}", get(slow))
        .route("/block/{ms}", get(block))
        .route("/spawn-blocking/{ms}", get(spawn_blocking))
        .route("/upload", post(upload))
        .route("/db/sleep/{secs}", get(db_sleep))
        .route("/db/stats", get(db_stats))
        .route("/users/{id}", get(user_checked))
        .route("/runtime/users/{id}", get(user_runtime))
        .route("/runtime/bad-column", get(runtime_bad_column))
        .route("/runtime/bad-type/{id}", get(runtime_bad_type))
        .layer(
            ServiceBuilder::new()
                .layer(TimeoutLayer::with_status_code(
                    StatusCode::REQUEST_TIMEOUT,
                    Duration::from_millis(timeout_ms),
                ))
                .layer(RequestBodyLimitLayer::new(body_limit)),
        )
        .with_state(AppState { pool: pool.clone() });

    let listener = tokio::net::TcpListener::bind(&listen).await.expect("bind");
    log!(
        "listening on {} (workers={}, pool max={pool_max}, acquire_timeout={acquire_ms} ms, request timeout={timeout_ms} ms, body limit={body_limit} bytes, statement_timeout={statement_timeout_ms} ms)",
        listener.local_addr().expect("local_addr"),
        if workers == 0 {
            "default".to_string()
        } else {
            workers.to_string()
        },
    );

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("serve");

    log!("axum::serve returned: every connection is closed");
    pool.close().await;
    log!("pool closed, exiting");
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c().await.expect("ctrl_c handler");
        "ctrl_c"
    };
    #[cfg(unix)]
    let other = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("SIGTERM handler")
            .recv()
            .await;
        "SIGTERM"
    };
    #[cfg(windows)]
    let other = async {
        tokio::signal::windows::ctrl_break()
            .expect("ctrl_break handler")
            .recv()
            .await;
        "CTRL_BREAK"
    };
    // ONLY_CTRL_C=1 reproduces a common bug: no SIGTERM handler, so `docker stop` cannot
    // trigger the graceful path.
    let name = if env::var_os("ONLY_CTRL_C").is_some() {
        ctrl_c.await
    } else {
        tokio::select! {
            n = ctrl_c => n,
            n = other => n,
        }
    };
    log!("shutdown signal received ({name}): stop accepting, let in-flight requests finish");
}

async fn health() -> &'static str {
    log!("GET /health served");
    "ok\n"
}

async fn slow(Path(ms): Path<u64>) -> String {
    let mut probe = DropProbe::new(format!("GET /slow/{ms}"));
    log!("GET /slow/{ms} started");
    tokio::time::sleep(Duration::from_millis(ms)).await;
    probe.finished = true;
    log!("GET /slow/{ms} finished");
    format!("slept {ms} ms\n")
}

async fn block(Path(ms): Path<u64>) -> String {
    log!("GET /block/{ms} started: std::thread::sleep on a runtime worker thread");
    std::thread::sleep(Duration::from_millis(ms));
    log!("GET /block/{ms} finished");
    format!("blocked a worker for {ms} ms\n")
}

async fn spawn_blocking(Path(ms): Path<u64>) -> String {
    log!("GET /spawn-blocking/{ms} started: std::thread::sleep inside spawn_blocking");
    tokio::task::spawn_blocking(move || std::thread::sleep(Duration::from_millis(ms)))
        .await
        .expect("blocking task");
    log!("GET /spawn-blocking/{ms} finished");
    format!("blocked a blocking-pool thread for {ms} ms\n")
}

async fn upload(body: Bytes) -> String {
    log!("POST /upload received {} bytes", body.len());
    format!("received {} bytes\n", body.len())
}

async fn db_sleep(
    State(state): State<AppState>,
    Path(secs): Path<f64>,
) -> Result<String, HandlerError> {
    let what = format!("GET /db/sleep/{secs}");
    let mut probe = DropProbe::new(what.clone());
    log!(
        "{what}: started (pool size={}, idle={})",
        state.pool.size(),
        state.pool.num_idle()
    );
    let result = sqlx::query("SELECT pg_sleep($1)")
        .bind(secs)
        .execute(&state.pool)
        .await;
    probe.finished = true;
    result.map_err(|e| db_error(&what, e))?;
    log!("{what}: finished");
    Ok(format!("slept {secs} s in PostgreSQL\n"))
}

async fn db_stats(State(state): State<AppState>) -> String {
    format!(
        "pool size={} idle={}\n",
        state.pool.size(),
        state.pool.num_idle()
    )
}

#[derive(Debug)]
#[allow(dead_code)]
struct User {
    id: i32,
    name: String,
    email: Option<String>,
}

/// Compile-time checked: query_as! asks PostgreSQL (or .sqlx) for the column types at build time.
async fn user_checked(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<String, HandlerError> {
    let user = sqlx::query_as!(User, "SELECT id, name, email FROM users WHERE id = $1", id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|e| db_error("GET /users", e))?;
    Ok(format!("{user:?}\n"))
}

/// Runtime query: the same SQL, checked only when it runs.
async fn user_runtime(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<String, HandlerError> {
    let row: Option<(i32, String, Option<String>)> =
        sqlx::query_as("SELECT id, name, email FROM users WHERE id = $1")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| db_error("GET /runtime/users", e))?;
    Ok(format!("{row:?}\n"))
}

/// Runtime query with a misspelled column: compiles, fails when called.
async fn runtime_bad_column(State(state): State<AppState>) -> Result<String, HandlerError> {
    let rows: Vec<(i32, String)> = sqlx::query_as("SELECT id, nmae FROM users")
        .fetch_all(&state.pool)
        .await
        .map_err(|e| db_error("GET /runtime/bad-column", e))?;
    Ok(format!("{rows:?}\n"))
}

/// Runtime query decoding a nullable column into String: compiles, fails on a NULL row.
async fn runtime_bad_type(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<String, HandlerError> {
    let row: Option<(i32, String, String)> =
        sqlx::query_as("SELECT id, name, email FROM users WHERE id = $1")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| db_error("GET /runtime/bad-type", e))?;
    Ok(format!("{row:?}\n"))
}

#[cfg(feature = "bad-column")]
#[allow(dead_code)]
async fn compile_bad_column(pool: &PgPool) {
    let _ = sqlx::query!("SELECT id, nmae FROM users")
        .fetch_all(pool)
        .await;
}

#[cfg(feature = "bad-type")]
#[allow(dead_code)]
struct UserStrict {
    id: i32,
    name: String,
    email: String,
}

#[cfg(feature = "bad-type")]
#[allow(dead_code)]
async fn compile_bad_type(pool: &PgPool) {
    let _ = sqlx::query_as!(UserStrict, "SELECT id, name, email FROM users")
        .fetch_all(pool)
        .await;
}

#[cfg(feature = "new-query")]
#[allow(dead_code)]
async fn compile_new_query(pool: &PgPool) {
    let _ = sqlx::query!("SELECT count(*) AS n FROM users")
        .fetch_one(pool)
        .await;
}
