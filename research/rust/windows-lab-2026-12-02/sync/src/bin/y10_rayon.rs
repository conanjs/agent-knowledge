// CPU-bound map-reduce over 20,000,000 items: sequential, rayon par_iter, manual thread::scope chunks.
use rayon::prelude::*;
use std::thread;
use std::time::Instant;
use synclab::{load_avg, ms};
fn f(x: u64) -> u64 { let mut h = x.wrapping_mul(0x9E3779B97F4A7C15); for _ in 0..16 { h ^= h >> 29; h = h.wrapping_mul(0xBF58476D1CE4E5B9); } h % 1000 }
fn main() {
    let n = 20_000_000u64;
    println!("rayon::current_num_threads() = {}, available_parallelism = {}", rayon::current_num_threads(), thread::available_parallelism().unwrap());
    println!("load average at start: {}", load_avg());
    for round in 1..=3 {
        let t = Instant::now(); let a: u64 = (0..n).map(f).sum(); let d_seq = t.elapsed();
        let t = Instant::now(); let b: u64 = (0..n).into_par_iter().map(f).sum(); let d_par = t.elapsed();
        let t = Instant::now();
        let k = thread::available_parallelism().unwrap().get() as u64; let chunk = n / k;
        let c: u64 = thread::scope(|s| { let hs: Vec<_> = (0..k).map(|i| s.spawn(move || { let end = if i == k - 1 { n } else { (i + 1) * chunk }; (i * chunk..end).map(f).sum::<u64>() })).collect(); hs.into_iter().map(|h| h.join().unwrap()).sum() });
        let d_scope = t.elapsed();
        assert!(a == b && b == c);
        println!("round {round}: sequential {} | rayon par_iter {} | thread::scope {} chunks {}", ms(d_seq), ms(d_par), k, ms(d_scope));
    }
    println!("load average at end: {}", load_avg());
}
