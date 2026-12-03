// 8 threads x 500,000 increments over 100,000 keys: one Mutex<HashMap>, 64 shards, DashMap.
use dashmap::DashMap;
use std::collections::HashMap;
use std::hash::{BuildHasher, RandomState};
use std::sync::Mutex;
use std::thread;
use std::time::Instant;
use synclab::{load_avg, ms};
const T: u64 = 8; const OPS: u64 = 500_000; const KEYS: u64 = 100_000; const SHARDS: usize = 64;
fn key(t: u64, i: u64) -> u64 { (t * 7_919 + i * 104_729) % KEYS }
fn main() {
    println!("load average at start: {}", load_avg());
    for round in 1..=3 {
        let one = Mutex::new(HashMap::<u64, u64>::new()); let t = Instant::now();
        thread::scope(|s| for th in 0..T { let one = &one; s.spawn(move || for i in 0..OPS { *one.lock().unwrap().entry(key(th, i)).or_insert(0) += 1; }); });
        let d_one = t.elapsed(); let sum_one: u64 = one.lock().unwrap().values().sum();
        let hasher = RandomState::new();
        let shards: Vec<Mutex<HashMap<u64, u64>>> = (0..SHARDS).map(|_| Mutex::new(HashMap::new())).collect(); let t = Instant::now();
        thread::scope(|s| for th in 0..T { let (shards, hasher) = (&shards, &hasher); s.spawn(move || for i in 0..OPS { let k = key(th, i); let idx = (hasher.hash_one(k) as usize) % SHARDS; *shards[idx].lock().unwrap().entry(k).or_insert(0) += 1; }); });
        let d_sharded = t.elapsed(); let sum_sh: u64 = shards.iter().map(|m| m.lock().unwrap().values().sum::<u64>()).sum();
        let dm: DashMap<u64, u64> = DashMap::new(); let t = Instant::now();
        thread::scope(|s| for th in 0..T { let dm = &dm; s.spawn(move || for i in 0..OPS { *dm.entry(key(th, i)).or_insert(0) += 1; }); });
        let d_dash = t.elapsed(); let sum_dm: u64 = dm.iter().map(|e| *e.value()).sum();
        assert!(sum_one == T * OPS && sum_sh == T * OPS && sum_dm == T * OPS);
        println!("round {round}: one Mutex<HashMap> {} | 64 x Mutex<HashMap> {} | DashMap (default shards) {}", ms(d_one), ms(d_sharded), ms(d_dash));
    }
    println!("load average at end: {}", load_avg());
}
