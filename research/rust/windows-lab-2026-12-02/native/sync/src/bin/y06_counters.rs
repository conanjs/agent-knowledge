// 8 threads x 5,000,000 increments: Mutex, atomic, per-thread then merge; adjacent vs padded per-thread atomics.
use crossbeam_utils::CachePadded;
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::sync::Mutex;
use std::thread;
use std::time::Instant;
use synclab::{load_avg, ms};
const T: usize = 8;
const N: u64 = 5_000_000;
fn main() {
    println!("load average at start: {}", load_avg());
    println!("size_of AtomicU64 = {}, CachePadded<AtomicU64> = {}", std::mem::size_of::<AtomicU64>(), std::mem::size_of::<CachePadded<AtomicU64>>());
    for round in 1..=3 {
        let m = Mutex::new(0u64); let t = Instant::now();
        thread::scope(|s| for _ in 0..T { s.spawn(|| for _ in 0..N { *m.lock().unwrap() += 1; }); });
        let a_mutex = t.elapsed(); assert_eq!(*m.lock().unwrap(), T as u64 * N);
        let a = AtomicU64::new(0); let t = Instant::now();
        thread::scope(|s| for _ in 0..T { s.spawn(|| for _ in 0..N { a.fetch_add(1, Relaxed); }); });
        let a_atomic = t.elapsed(); assert_eq!(a.load(Relaxed), T as u64 * N);
        let total = AtomicU64::new(0); let t = Instant::now();
        thread::scope(|s| for _ in 0..T { s.spawn(|| { let mut local = 0u64; for _ in 0..N { local = std::hint::black_box(local + 1); } total.fetch_add(local, Relaxed); }); });
        let a_local = t.elapsed(); assert_eq!(total.load(Relaxed), T as u64 * N);
        let slots: [AtomicU64; T] = std::array::from_fn(|_| AtomicU64::new(0)); let t = Instant::now();
        thread::scope(|s| for i in 0..T { let slot = &slots[i]; s.spawn(move || for _ in 0..N { slot.fetch_add(1, Relaxed); }); });
        let a_adjacent = t.elapsed();
        let padded: [CachePadded<AtomicU64>; T] = std::array::from_fn(|_| CachePadded::new(AtomicU64::new(0))); let t = Instant::now();
        thread::scope(|s| for i in 0..T { let slot = &padded[i]; s.spawn(move || for _ in 0..N { slot.fetch_add(1, Relaxed); }); });
        let a_padded = t.elapsed();
        println!("round {round}: Mutex<u64> {} | AtomicU64 shared {} | local + 1 merge {} | per-thread atomics adjacent {} | per-thread atomics CachePadded {}", ms(a_mutex), ms(a_atomic), ms(a_local), ms(a_adjacent), ms(a_padded));
    }
    println!("load average at end: {}", load_avg());
}
