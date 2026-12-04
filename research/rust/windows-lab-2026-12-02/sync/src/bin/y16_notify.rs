// A wake-up sent before anyone waits: std Condvar loses it, tokio Notify::notify_one keeps one permit.
use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;
use tokio::sync::Notify;
use tokio::time::timeout;
#[tokio::main(flavor = "current_thread")]
async fn main() {
    let pair = (Mutex::new(false), Condvar::new());
    pair.1.notify_one(); // nobody waits yet
    let (_g, r) = pair.1.wait_timeout(pair.0.lock().unwrap(), Duration::from_millis(300)).unwrap();
    println!("std Condvar: notify_one before wait, then wait_timeout(300 ms) -> timed_out = {}", r.timed_out());
    let state = Arc::new((Mutex::new(false), Condvar::new()));
    *state.0.lock().unwrap() = true; state.1.notify_one();
    let (_g, r) = state.1.wait_timeout_while(state.0.lock().unwrap(), Duration::from_millis(300), |ready| !*ready).unwrap();
    println!("std Condvar with a flag: wait_timeout_while(!ready) -> timed_out = {}", r.timed_out());
    let n = Notify::new();
    n.notify_one();
    println!("tokio Notify: notify_one before notified().await -> {:?}", timeout(Duration::from_millis(300), n.notified()).await.map(|_| "woke at once"));
    let n = Notify::new();
    n.notify_one(); n.notify_one();
    let first = timeout(Duration::from_millis(300), n.notified()).await.is_ok();
    let second = timeout(Duration::from_millis(300), n.notified()).await.is_ok();
    println!("tokio Notify: two notify_one, then two waits -> first woke = {first}, second woke = {second}");
    let n = Notify::new();
    n.notify_waiters();
    println!("tokio Notify: notify_waiters before notified().await -> {:?}", timeout(Duration::from_millis(300), n.notified()).await.map(|_| "woke").map_err(|_| "timed out"));
}
