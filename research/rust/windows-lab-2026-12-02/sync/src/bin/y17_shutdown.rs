// Graceful shutdown: Ctrl-C (SIGINT) -> CancellationToken -> workers clean up -> TaskTracker waits.
use std::time::{Duration, Instant};
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;
#[tokio::main]
async fn main() {
    let t0 = Instant::now();
    let at = move || format!("{:>5} ms", t0.elapsed().as_millis());
    let token = CancellationToken::new();
    let tracker = TaskTracker::new();
    for id in 0..3 {
        let token = token.child_token();
        tracker.spawn(async move {
            let mut ticks = 0u32;
            loop {
                tokio::select! {
                    _ = token.cancelled() => break,
                    _ = tokio::time::sleep(Duration::from_millis(100)) => ticks += 1,
                }
            }
            tokio::time::sleep(Duration::from_millis(50 * (id + 1))).await; // flush buffers, close connections
            println!("{} worker {id} stopped after {ticks} ticks", at());
        });
    }
    tracker.close();
    println!("{} running; waiting for SIGINT", at());
    tokio::signal::ctrl_c().await.unwrap();
    println!("{} SIGINT received: cancelling", at());
    token.cancel();
    match tokio::time::timeout(Duration::from_secs(5), tracker.wait()).await {
        Ok(()) => println!("{} all {} tasks finished; exiting", at(), 3),
        Err(_) => println!("{} timed out waiting for tasks", at()),
    }
}
