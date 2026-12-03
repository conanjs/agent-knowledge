// Read-only access from 8 threads: std Mutex vs std RwLock vs parking_lot, short and long critical sections.
use std::collections::HashMap;
use std::thread;
use std::time::Instant;
use synclab::{load_avg, ms};
const T: usize = 8;
fn main() {
    println!("load average at start: {}", load_avg());
    let map: HashMap<u64, u64> = (0..1024).map(|i| (i, i * 2)).collect();
    let short_ops = 1_000_000u64; let long_ops = 5_000u64;
    for round in 1..=3 {
        let sm = std::sync::Mutex::new(map.clone()); let sr = std::sync::RwLock::new(map.clone());
        let pm = parking_lot::Mutex::new(map.clone()); let pr = parking_lot::RwLock::new(map.clone());
        macro_rules! bench { ($ops:expr, $body:expr) => {{ let body = $body; let t = Instant::now(); thread::scope(|s| for k in 0..T { s.spawn(move || { let mut acc = 0u64; for i in 0..$ops { acc = acc.wrapping_add(body(i + k as u64)); } std::hint::black_box(acc); }); }); t.elapsed() }}; }
        let short = [
            ("std Mutex", bench!(short_ops, |i: u64| *sm.lock().unwrap().get(&(i % 1024)).unwrap())),
            ("std RwLock", bench!(short_ops, |i: u64| *sr.read().unwrap().get(&(i % 1024)).unwrap())),
            ("parking_lot Mutex", bench!(short_ops, |i: u64| *pm.lock().get(&(i % 1024)).unwrap())),
            ("parking_lot RwLock", bench!(short_ops, |i: u64| *pr.read().get(&(i % 1024)).unwrap())),
        ];
        let long = [
            ("std Mutex", bench!(long_ops, |_i: u64| sm.lock().unwrap().values().sum::<u64>())),
            ("std RwLock", bench!(long_ops, |_i: u64| sr.read().unwrap().values().sum::<u64>())),
            ("parking_lot Mutex", bench!(long_ops, |_i: u64| pm.lock().values().sum::<u64>())),
            ("parking_lot RwLock", bench!(long_ops, |_i: u64| pr.read().values().sum::<u64>())),
        ];
        println!("round {round} short (1 lookup, 8 x {short_ops}): {}", short.iter().map(|(n, d)| format!("{n} {}", ms(*d))).collect::<Vec<_>>().join(" | "));
        println!("round {round} long (sum of 1024 values, 8 x {long_ops}): {}", long.iter().map(|(n, d)| format!("{n} {}", ms(*d))).collect::<Vec<_>>().join(" | "));
    }
    println!("load average at end: {}", load_avg());
}
