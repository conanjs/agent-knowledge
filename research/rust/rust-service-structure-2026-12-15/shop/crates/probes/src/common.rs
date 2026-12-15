//! Shared helpers of the lab drivers: fresh databases, seeding, child processes.
use inventory::Item;
use sqlx::postgres::PgPoolOptions;
use sqlx::{Connection, PgConnection, PgPool};
use std::path::PathBuf;
use std::process::Stdio;
use std::time::{Duration, Instant};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};

pub const PG_HOST: &str = "127.0.0.1:56432";
pub const REDIS_URL: &str = "redis://127.0.0.1:56479/";
pub const API_ADDR: &str = "127.0.0.1:56480";
pub const MOCK_ADDR: &str = "127.0.0.1:56481";

/// The lab container's throwaway credentials (see scripts/infra_up.sh).
pub fn db_url(database: &str) -> String {
    format!("postgres://postgres:lab@{PG_HOST}/{database}")
}

/// Drops and recreates one database, runs the service's migrations, returns a pool.
pub async fn fresh_db(name: &str, max_connections: u32, acquire_timeout_ms: u64) -> PgPool {
    let mut admin = PgConnection::connect(&db_url("postgres")).await.expect("connect to the lab PostgreSQL (run scripts/infra_up.sh)");
    sqlx::query(sqlx::AssertSqlSafe(format!("DROP DATABASE IF EXISTS {name} WITH (FORCE)")))
        .execute(&mut admin)
        .await
        .expect("drop database");
    sqlx::query(sqlx::AssertSqlSafe(format!("CREATE DATABASE {name}"))).execute(&mut admin).await.expect("create database");
    let pool = PgPoolOptions::new()
        .max_connections(max_connections)
        .acquire_timeout(Duration::from_millis(acquire_timeout_ms))
        .connect(&db_url(name))
        .await
        .expect("connect to the new database");
    db::MIGRATOR.run(&pool).await.expect("migrations");
    pool
}

pub async fn seed_items(pool: &PgPool) {
    let mut conn = pool.acquire().await.expect("connection");
    for (sku, name, price, stock) in [("A-1", "Desk lamp", 1250_i64, 5_i32), ("B-2", "Notebook", 400, 50), ("C-3", "Stapler", 899, 2)] {
        inventory::add_item(
            &mut conn,
            &Item {
                sku: sku.into(),
                name: name.into(),
                unit_price_cents: price,
                stock,
            },
        )
        .await
        .expect("seed item");
    }
}

pub async fn stock_of(pool: &PgPool, sku: &str) -> i32 {
    let mut conn = pool.acquire().await.expect("connection");
    inventory::find_item(&mut conn, sku).await.expect("find item").map_or(-1, |i| i.stock)
}

/// target/debug/<name>[.exe] of this workspace.
pub fn bin(name: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../target/debug")
        .join(format!("{name}{}", std::env::consts::EXE_SUFFIX))
}

/// A child process started with ONLY the variables given (plus SystemRoot,
/// which Windows needs to open sockets). Its output is printed with a prefix.
pub struct Proc {
    pub child: Child,
    stdin: Option<ChildStdin>,
    started: Instant,
}

impl Proc {
    pub fn spawn(name: &str, args: &[&str], vars: &[(&str, String)]) -> Self {
        let mut cmd = Command::new(bin(name));
        cmd.args(args).env_clear().stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).kill_on_drop(true);
        if let Ok(root) = std::env::var("SystemRoot") {
            cmd.env("SystemRoot", root);
        }
        for (k, v) in vars {
            cmd.env(k, v);
        }
        let mut child = cmd.spawn().unwrap_or_else(|e| panic!("start {name}: {e} (build the workspace first)"));
        let stdin = child.stdin.take();
        let tag = name.to_owned();
        let out = child.stdout.take().expect("stdout");
        let t1 = tag.clone();
        tokio::spawn(async move {
            let mut lines = BufReader::new(out).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                println!("    [{t1} stdout] {line}");
            }
        });
        let err = child.stderr.take().expect("stderr");
        tokio::spawn(async move {
            let mut lines = BufReader::new(err).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                println!("    [{tag} stderr] {line}");
            }
        });
        Self {
            child,
            stdin,
            started: Instant::now(),
        }
    }

    /// Writes one line to the child's standard input (the lab's stop signal).
    pub async fn stop(&mut self) {
        if let Some(mut stdin) = self.stdin.take() {
            let _ = stdin.write_all(b"stop\n").await;
            let _ = stdin.flush().await;
        }
    }

    /// Waits for the exit; `None` if it did not exit in time (then it is killed).
    pub async fn wait_exit(&mut self, max: Duration) -> Option<i32> {
        match tokio::time::timeout(max, self.child.wait()).await {
            Ok(Ok(status)) => {
                tokio::time::sleep(Duration::from_millis(100)).await; // let the output tasks print the last lines
                status.code()
            }
            _ => {
                let _ = self.child.kill().await;
                None
            }
        }
    }

    pub fn elapsed_ms(&self) -> u128 {
        self.started.elapsed().as_millis()
    }
}

/// The variables a correctly configured `api` needs.
pub fn api_vars(database: &str) -> Vec<(&'static str, String)> {
    vec![
        ("HTTP_LISTEN", API_ADDR.to_owned()),
        ("DB_URL", db_url(database)),
        ("ACMEPAY_BASE_URL", format!("http://{MOCK_ADDR}")),
        ("ACMEPAY_API_KEY", "sk_test_lab_0123456789".to_owned()),
    ]
}

/// The variables a correctly configured `worker` needs.
pub fn worker_vars(database: &str, stream: &str) -> Vec<(&'static str, String)> {
    vec![("DB_URL", db_url(database)), ("REDIS_URL", REDIS_URL.to_owned()), ("REDIS_STREAM", stream.to_owned())]
}

/// Polls GET /health until the server answers.
pub async fn wait_ready(http: &reqwest::Client) -> bool {
    for _ in 0..100 {
        if let Ok(r) = http.get(format!("http://{API_ADDR}/health")).send().await {
            if r.status().is_success() {
                return true;
            }
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    false
}

/// Sends one request and prints the status line, content type and body.
pub async fn show(http: &reqwest::Client, label: &str, method: &str, path: &str, content_type: Option<&str>, body: &str) -> u16 {
    let url = format!("http://{API_ADDR}{path}");
    let mut req = match method {
        "POST" => http.post(url),
        _ => http.get(url),
    };
    if let Some(ct) = content_type {
        req = req.header("content-type", ct);
    }
    if method == "POST" {
        req = req.body(body.to_owned());
    }
    println!("-- {label}");
    let shown = if body.len() > 160 {
        format!("{}... ({} bytes)", &body[..60], body.len())
    } else {
        body.to_owned()
    };
    println!("   > {method} {path}  {shown}");
    match req.send().await {
        Ok(resp) => {
            let status = resp.status();
            let ct = resp.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("-").to_owned();
            let text = resp.text().await.unwrap_or_default();
            println!("   < {} {}  [{ct}]", status.as_u16(), status.canonical_reason().unwrap_or(""));
            println!("   < {}", text.trim_end());
            status.as_u16()
        }
        Err(e) => {
            println!("   < request failed: {e}");
            0
        }
    }
}

pub fn order_json(id: i64, customer: &str, sku: &str, quantity: u32) -> String {
    format!(r#"{{"order_id":{id},"customer":"{customer}","sku":"{sku}","quantity":{quantity}}}"#)
}
