// Read-mostly configuration: RwLock<Config> held during work, RwLock<Arc<Config>> cloned out, ArcSwap.
use arc_swap::ArcSwap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};
use std::sync::{Arc, RwLock};
use std::thread;
use std::time::{Duration, Instant};
use synclab::load_avg;
struct Config { version: u64, table: Vec<u64> }
impl Config { fn new(v: u64) -> Self { Config { version: v, table: vec![v; 4096] } } }
fn work(c: &Config) -> bool { // consistency check plus about a few µs of reading
    c.table.iter().all(|&x| x == c.version)
}
fn run(name: &str, read: Arc<dyn Fn() -> bool + Send + Sync>, write: Arc<dyn Fn(u64) -> Duration + Send + Sync>) {
    let stop = Arc::new(AtomicBool::new(false));
    let (reads, bad) = (Arc::new(AtomicU64::new(0)), Arc::new(AtomicU64::new(0)));
    let readers: Vec<_> = (0..6).map(|_| { let (stop, reads, bad, read) = (stop.clone(), reads.clone(), bad.clone(), read.clone()); thread::spawn(move || while !stop.load(Relaxed) { if !read() { bad.fetch_add(1, Relaxed); } reads.fetch_add(1, Relaxed); }) }).collect();
    let t = Instant::now();
    let (mut updates, mut max_wait) = (0u64, Duration::ZERO);
    while t.elapsed() < Duration::from_millis(100) { updates += 1; max_wait = max_wait.max(write(updates)); thread::sleep(Duration::from_millis(1)); }
    stop.store(true, Relaxed);
    for r in readers { r.join().unwrap(); }
    println!("{name:<34} reads/s = {:>9.0}  updates = {:>4}  slowest writer wait = {:>8.3} ms  inconsistent reads = {}", reads.load(Relaxed) as f64 / 2.0, updates, max_wait.as_secs_f64() * 1e3, bad.load(Relaxed));
}
fn main() {
    println!("load average at start: {}", load_avg());
    for round in 1..=3 {
        println!("round {round}");
        let a = Arc::new(RwLock::new(Config::new(0)));
        let (ra, wa) = (a.clone(), a.clone());
        run("RwLock<Config>, read guard held", Arc::new(move || work(&ra.read().unwrap())), Arc::new(move |v| { let t = Instant::now(); let mut g = wa.write().unwrap(); let w = t.elapsed(); *g = Config::new(v); w }));
        let b = Arc::new(RwLock::new(Arc::new(Config::new(0))));
        let (rb, wb) = (b.clone(), b.clone());
        run("RwLock<Arc<Config>>, Arc cloned", Arc::new(move || { let c = rb.read().unwrap().clone(); work(&c) }), Arc::new(move |v| { let new = Arc::new(Config::new(v)); let t = Instant::now(); let mut g = wb.write().unwrap(); let w = t.elapsed(); *g = new; w }));
        let c = Arc::new(ArcSwap::from_pointee(Config::new(0)));
        let (rc, wc) = (c.clone(), c.clone());
        run("ArcSwap<Config>, load()", Arc::new(move || work(&rc.load())), Arc::new(move |v| { let new = Arc::new(Config::new(v)); let t = Instant::now(); wc.store(new); t.elapsed() }));
    }
    println!("load average at end: {}", load_avg());
}
