// Unbounded vs bounded std channels: queue depth and peak memory when the producer is faster.
use std::sync::atomic::{AtomicI64, Ordering::Relaxed};
use std::sync::{mpsc, Arc};
use std::thread;
use std::time::{Duration, Instant};
use synclab::{ms, peak_rss_kib};
fn spin(d: Duration) { let t = Instant::now(); while t.elapsed() < d { std::hint::spin_loop(); } }
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let n = 200_000;
    let depth = Arc::new(AtomicI64::new(0));
    let max_depth = Arc::new(AtomicI64::new(0));
    let rss0 = peak_rss_kib();
    let t = Instant::now();
    let consume = |rx_recv: &mut dyn FnMut() -> Option<Box<[u8; 1024]>>, depth: &AtomicI64| { let mut got = 0; while let Some(m) = rx_recv() { depth.fetch_sub(1, Relaxed); spin(Duration::from_micros(2)); got += m[0] as usize; } got };
    let total = match mode.as_str() {
        "unbounded" => {
            let (tx, rx) = mpsc::channel::<Box<[u8; 1024]>>();
            let (d, m) = (depth.clone(), max_depth.clone());
            let p = thread::spawn(move || for _ in 0..n { let v = d.fetch_add(1, Relaxed) + 1; m.fetch_max(v, Relaxed); tx.send(Box::new([1u8; 1024])).unwrap(); });
            let mut r = || rx.recv().ok(); let got = consume(&mut r, &depth); p.join().unwrap(); got
        }
        "bounded" => {
            let (tx, rx) = mpsc::sync_channel::<Box<[u8; 1024]>>(64);
            let (d, m) = (depth.clone(), max_depth.clone());
            let p = thread::spawn(move || for _ in 0..n { let v = d.fetch_add(1, Relaxed) + 1; m.fetch_max(v, Relaxed); tx.send(Box::new([1u8; 1024])).unwrap(); });
            let mut r = || rx.recv().ok(); let got = consume(&mut r, &depth); p.join().unwrap(); got
        }
        _ => unreachable!(),
    };
    println!("{mode:<9}: {total} messages of 1 KiB, max queued = {:>6}, peak RSS grew by {:>7} KiB, time {}", max_depth.load(Relaxed), peak_rss_kib() - rss0, ms(t.elapsed()));
}
