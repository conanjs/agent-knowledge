// A bounded blocking queue from one Mutex and two Condvars.
use std::collections::VecDeque;
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
struct Bounded<T> { q: Mutex<VecDeque<T>>, not_empty: Condvar, not_full: Condvar, cap: usize, max_seen: AtomicUsize, producer_waits: AtomicUsize }
impl<T> Bounded<T> {
    fn new(cap: usize) -> Self { Bounded { q: Mutex::new(VecDeque::with_capacity(cap)), not_empty: Condvar::new(), not_full: Condvar::new(), cap, max_seen: AtomicUsize::new(0), producer_waits: AtomicUsize::new(0) } }
    fn push(&self, v: T) {
        let mut q = self.q.lock().unwrap();
        if q.len() == self.cap { self.producer_waits.fetch_add(1, Relaxed); }
        q = self.not_full.wait_while(q, |q| q.len() == self.cap).unwrap();
        q.push_back(v);
        self.max_seen.fetch_max(q.len(), Relaxed);
        drop(q);
        self.not_empty.notify_one();
    }
    fn pop(&self) -> T {
        let mut q = self.not_empty.wait_while(self.q.lock().unwrap(), |q| q.is_empty()).unwrap();
        let v = q.pop_front().unwrap();
        drop(q);
        self.not_full.notify_one();
        v
    }
}
fn main() {
    let q = Arc::new(Bounded::<Option<u64>>::new(4));
    let producers: Vec<_> = (0..2).map(|p| { let q = q.clone(); thread::spawn(move || for i in 0..50_000u64 { q.push(Some(p * 1_000_000 + i)); }) }).collect();
    let consumers: Vec<_> = (0..2).map(|_| { let q = q.clone(); thread::spawn(move || { let (mut n, mut s) = (0u64, 0u64); while let Some(v) = q.pop() { n += 1; s += v; } (n, s) }) }).collect();
    for p in producers { p.join().unwrap(); }
    for _ in 0..2 { q.push(None); } // one stop marker per consumer
    let res: Vec<(u64, u64)> = consumers.into_iter().map(|c| c.join().unwrap()).collect();
    let expected: u64 = (0..50_000u64).sum::<u64>() * 2 + 1_000_000 * 50_000;
    println!("received {} items, sum ok = {}, max length seen = {}, producer waits = {}", res.iter().map(|r| r.0).sum::<u64>(), res.iter().map(|r| r.1).sum::<u64>() == expected, q.max_seen.load(Relaxed), q.producer_waits.load(Relaxed));
}
