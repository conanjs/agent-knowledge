//! The `worker` binary.
//!   worker relay-once   [--crash-after-publish]
//!   worker consume-once [--max N] [--naive] [--crash-before-ack]
//!   worker run          [--stop-on-stdin]     relay + consumer + job until stopped
use envcfg::Vars;
use redisbus::Bus;
use std::process::ExitCode;
use std::time::Duration;
use tokio::time::{MissedTickBehavior, interval};
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;
use worker::{Crash, WorkerConfig, consume_once, low_stock_job, relay_once};

#[tokio::main]
async fn main() -> ExitCode {
    let cfg = match WorkerConfig::load(&Vars::from_process_env()) {
        Ok(cfg) => cfg,
        Err(problems) => {
            eprint!("worker: not started. {problems}");
            return ExitCode::from(2);
        }
    };
    let args: Vec<String> = std::env::args().skip(1).collect();
    let has = |flag: &str| args.iter().any(|a| a == flag);
    let max = args.iter().position(|a| a == "--max").and_then(|i| args.get(i + 1)).and_then(|v| v.parse().ok()).unwrap_or(10_usize);
    let crash = Crash {
        after_publish: has("--crash-after-publish"),
        before_ack: has("--crash-before-ack"),
    };

    let result = async {
        let pool = db::connect(&cfg.db).await.map_err(|e| format!("database: {e}"))?;
        let mut bus = Bus::connect(&cfg.redis.url).await.map_err(|e| format!("redis: {e}"))?;
        match args.first().map(String::as_str) {
            Some("relay-once") => relay_once(&pool, &mut bus, &cfg, crash).await.map(|n| println!("relay: {n} event(s) published and marked")),
            Some("consume-once") => consume_once(&pool, &mut bus, &cfg, max, 500, has("--naive"), crash)
                .await
                .map(|n| println!("consumer: {n} entry(ies) handled and acknowledged")),
            Some("run") => run(pool, cfg.clone(), has("--stop-on-stdin")).await,
            _ => Err("usage: worker relay-once|consume-once|run".to_owned()),
        }
    }
    .await;
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("worker: {e}");
            ExitCode::FAILURE
        }
    }
}

/// Three loops, one cancellation token, one tracker: the same three-step
/// shutdown as the HTTP binary, without any HTTP.
async fn run(pool: sqlx::PgPool, cfg: WorkerConfig, stop_on_stdin: bool) -> Result<(), String> {
    let token = CancellationToken::new();
    let tracker = TaskTracker::new();

    // loop 1: relay, on a timer
    let (p, c, t) = (pool.clone(), cfg.clone(), token.clone());
    tracker.spawn(async move {
        let mut bus = Bus::connect(&c.redis.url).await.expect("redis");
        let mut tick = interval(Duration::from_millis(c.loops.relay_every_ms));
        tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
        loop {
            tokio::select! {
                () = t.cancelled() => break,
                _ = tick.tick() => if let Err(e) = relay_once(&p, &mut bus, &c, Crash::default()).await { eprintln!("relay: {e}") },
            }
        }
        println!("worker: relay loop ended");
    });

    // loop 2: consumer, blocking read with a short timeout so it notices the token
    let (p, c, t) = (pool.clone(), cfg.clone(), token.clone());
    tracker.spawn(async move {
        let mut bus = Bus::connect(&c.redis.url).await.expect("redis");
        while !t.is_cancelled() {
            if let Err(e) = consume_once(&p, &mut bus, &c, 10, 200, false, Crash::default()).await {
                eprintln!("consumer: {e}");
            }
        }
        println!("worker: consumer loop ended");
    });

    // loop 3: scheduled job
    let (p, c, t) = (pool.clone(), cfg.clone(), token.clone());
    tracker.spawn(async move {
        let mut tick = interval(Duration::from_millis(c.loops.job_every_ms));
        tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
        let mut runs = 0;
        loop {
            tokio::select! {
                () = t.cancelled() => break,
                _ = tick.tick() => {
                    runs += 1;
                    match low_stock_job(&p, &c).await {
                        Ok(n) => println!("job: run {runs}: {n} item(s) below {} in stock", c.inventory.low_stock_below),
                        Err(e) => eprintln!("job: {e}"),
                    }
                }
            }
        }
        println!("worker: job loop ended after {runs} run(s)");
    });

    tracker.close();
    stop_signal(stop_on_stdin).await;
    println!("worker: stop requested");
    token.cancel();
    let waited = tokio::time::timeout(Duration::from_secs(5), tracker.wait()).await;
    println!("worker: all loops ended: {}", waited.is_ok());
    pool.close().await;
    Ok(())
}

async fn stop_signal(stop_on_stdin: bool) {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    let stdin_line = async {
        if stop_on_stdin {
            use tokio::io::AsyncBufReadExt;
            let mut line = String::new();
            let _ = tokio::io::BufReader::new(tokio::io::stdin()).read_line(&mut line).await;
        } else {
            std::future::pending::<()>().await;
        }
    };
    tokio::select! {
        () = ctrl_c => {},
        () = stdin_line => {},
    }
}
