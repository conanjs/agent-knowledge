// One shared Receiver behind a Mutex (the Rust Book pool) vs a multi-consumer channel.
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::Instant;
use synclab::{load_avg, ms};
const JOBS: u64 = 1_000_000;
const WORKERS: usize = 8;
fn main() {
    println!("load average at start: {}", load_avg());
    for round in 1..=3 {
        // A: Arc<Mutex<mpsc::Receiver>>
        let (tx, rx) = mpsc::channel::<u64>();
        let rx = Arc::new(Mutex::new(rx));
        let t = Instant::now();
        let hs: Vec<_> = (0..WORKERS).map(|_| { let rx = rx.clone(); thread::spawn(move || { let mut n = 0u64; let mut s = 0u64; loop { let job = rx.lock().unwrap().recv(); match job { Ok(j) => { s = s.wrapping_add(j); n += 1; } Err(_) => return (n, s) } } }) }).collect();
        for j in 0..JOBS { tx.send(j).unwrap(); }
        drop(tx);
        let res: Vec<(u64, u64)> = hs.into_iter().map(|h| h.join().unwrap()).collect();
        let el = t.elapsed();
        println!("round {round} Arc<Mutex<Receiver>>  : {}  jobs per worker {:?}", ms(el), res.iter().map(|r| r.0).collect::<Vec<_>>());
        // B: crossbeam-channel (multi-producer, multi-consumer)
        let (tx, rx) = crossbeam_channel::unbounded::<u64>();
        let t = Instant::now();
        let hs: Vec<_> = (0..WORKERS).map(|_| { let rx = rx.clone(); thread::spawn(move || { let mut n = 0u64; let mut s = 0u64; for j in rx { s = s.wrapping_add(j); n += 1; } (n, s) }) }).collect();
        for j in 0..JOBS { tx.send(j).unwrap(); }
        drop(tx);
        let res2: Vec<(u64, u64)> = hs.into_iter().map(|h| h.join().unwrap()).collect();
        let el = t.elapsed();
        println!("round {round} crossbeam unbounded    : {}  jobs per worker {:?}", ms(el), res2.iter().map(|r| r.0).collect::<Vec<_>>());
        assert_eq!(res.iter().map(|r| r.0).sum::<u64>(), JOBS);
        assert_eq!(res2.iter().map(|r| r.0).sum::<u64>(), JOBS);
    }
    println!("load average at end: {}", load_avg());
}
