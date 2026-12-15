//! Configuration: one typed struct per owner, composed per binary, loaded from
//! a map; then what the two binaries do with a broken environment.
use crate::common::{MOCK_ADDR, Proc, REDIS_URL, api_vars, db_url, fresh_db, show, wait_ready};
use api::config::AppConfig;
use envcfg::Vars;
use std::time::Duration;
use worker::WorkerConfig;

pub async fn run() {
    println!("== 1. a complete set of variables, passed as a literal list (no process environment involved)");
    let good = Vars::from_pairs([
        ("HTTP_LISTEN", "127.0.0.1:56480".to_owned()),
        ("DB_URL", db_url("rsvc_config")),
        ("ORDERS_MAX_QUANTITY", "25".to_owned()),
        ("ACMEPAY_BASE_URL", format!("http://{MOCK_ADDR}")),
        ("ACMEPAY_API_KEY", "sk_test_lab_0123456789".to_owned()),
        ("REDIS_URL", REDIS_URL.to_owned()),
    ]);
    match AppConfig::load(&good) {
        Ok(cfg) => println!("api    -> {cfg:#?}"),
        Err(e) => println!("api    -> {e}"),
    }
    match WorkerConfig::load(&good) {
        Ok(cfg) => println!("worker -> {cfg:?}"),
        Err(e) => println!("worker -> {e}"),
    }

    println!("== 2. five problems at once: one missing, two malformed, one out of range, one empty secret");
    let bad = Vars::from_pairs([
        ("HTTP_LISTEN", "localhost:eighty"),
        ("ORDERS_MAX_QUANTITY", "0"),
        ("ACMEPAY_BASE_URL", "http://127.0.0.1:56481"),
        ("ACMEPAY_API_KEY", ""),
        ("ACMEPAY_TIMEOUT_MS", "soon"),
    ]);
    match AppConfig::load(&bad) {
        Ok(_) => println!("api    -> loaded?!"),
        Err(e) => print!("api    -> {e}"),
    }
    println!("-- the same variables for the worker, which composes other sections");
    match WorkerConfig::load(&bad) {
        Ok(_) => println!("worker -> loaded?!"),
        Err(e) => print!("worker -> {e}"),
    }

    println!("== 3. the real api binary with DB_URL missing and HTTP_LISTEN malformed");
    let vars = vec![
        ("HTTP_LISTEN", "localhost:eighty".to_owned()),
        ("ACMEPAY_BASE_URL", format!("http://{MOCK_ADDR}")),
        ("ACMEPAY_API_KEY", "sk_test_lab_0123456789".to_owned()),
    ];
    let mut api = Proc::spawn("api", &[], &vars);
    let code = api.wait_exit(Duration::from_secs(10)).await;
    println!("   exit code {code:?} after {} ms; no port was opened, no request was served", api.elapsed_ms());

    println!("== 4. the real api binary, complete configuration, plus one handler that calls std::env::var when a request arrives");
    let _pool = fresh_db("rsvc_config", 2, 3_000).await;
    let mut api = Proc::spawn("api", &["--stop-on-stdin"], &api_vars("rsvc_config"));
    let http = reqwest::Client::new();
    println!("   api ready: {}", wait_ready(&http).await);
    show(&http, "first request to the handler that reads PAYMENTS_WEBHOOK_SECRET itself", "GET", "/lab/late-env", None, "").await;
    tokio::time::sleep(Duration::from_millis(100)).await;
    api.stop().await;
    println!("   api exit code: {:?}", api.wait_exit(Duration::from_secs(10)).await);
}
