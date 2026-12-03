// 100 "requests" of 50 ms: no limit, Semaphore(10), buffer_unordered(10), JoinSet with a cap of 10.
use futures::stream::{self, StreamExt};
use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::Semaphore;
use tokio::task::JoinSet;
struct Gauge { now: AtomicUsize, max: AtomicUsize }
impl Gauge { fn new() -> Arc<Self> { Arc::new(Gauge { now: AtomicUsize::new(0), max: AtomicUsize::new(0) }) } }
async fn request(g: Arc<Gauge>) { let n = g.now.fetch_add(1, SeqCst) + 1; g.max.fetch_max(n, SeqCst); tokio::time::sleep(Duration::from_millis(50)).await; g.now.fetch_sub(1, SeqCst); }
#[tokio::main]
async fn main() {
    let g = Gauge::new(); let t = Instant::now();
    let hs: Vec<_> = (0..100).map(|_| tokio::spawn(request(g.clone()))).collect();
    for h in hs { h.await.unwrap(); }
    println!("no limit            : max in flight = {:>3}, total = {:?}", g.max.load(SeqCst), t.elapsed());
    let g = Gauge::new(); let sem = Arc::new(Semaphore::new(10)); let t = Instant::now();
    let mut hs = Vec::new();
    for _ in 0..100 { let permit = sem.clone().acquire_owned().await.unwrap(); let g = g.clone(); hs.push(tokio::spawn(async move { request(g).await; drop(permit); })); }
    for h in hs { h.await.unwrap(); }
    println!("Semaphore(10)       : max in flight = {:>3}, total = {:?}", g.max.load(SeqCst), t.elapsed());
    let g = Gauge::new(); let t = Instant::now();
    stream::iter(0..100).map(|_| request(g.clone())).buffer_unordered(10).collect::<Vec<()>>().await;
    println!("buffer_unordered(10): max in flight = {:>3}, total = {:?}", g.max.load(SeqCst), t.elapsed());
    let g = Gauge::new(); let t = Instant::now(); let mut set = JoinSet::new();
    for _ in 0..100 { while set.len() >= 10 { set.join_next().await.unwrap().unwrap(); } set.spawn(request(g.clone())); }
    while let Some(r) = set.join_next().await { r.unwrap(); }
    println!("JoinSet, cap of 10  : max in flight = {:>3}, total = {:?}", g.max.load(SeqCst), t.elapsed());
}
