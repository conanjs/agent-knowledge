// A waiter that waits 1 s for a flag: busy spin, spin + yield, blocking recv. CPU time and wake-up delay.
use std::sync::atomic::{AtomicBool, Ordering::{Acquire, Release}};
use std::sync::{mpsc, Arc};
use std::thread;
use std::time::{Duration, Instant};
use synclab::{cpu_time, ms};
fn main() {
    for mode in ["spin_loop", "yield_now", "blocking recv"] {
        let flag = Arc::new(AtomicBool::new(false));
        let (tx, rx) = mpsc::channel::<Instant>();
        let c0 = cpu_time();
        let f2 = flag.clone();
        let m = mode.to_string();
        let waiter = thread::spawn(move || {
            let woke = match m.as_str() {
                "spin_loop" => { while !f2.load(Acquire) { std::hint::spin_loop(); } Instant::now() }
                "yield_now" => { while !f2.load(Acquire) { thread::yield_now(); } Instant::now() }
                _ => { rx.recv().unwrap(); Instant::now() }
            };
            woke
        });
        thread::sleep(Duration::from_millis(50));
        let set = Instant::now();
        flag.store(true, Release);
        let _ = tx.send(set); // spinning waiters never read the channel
        let woke = waiter.join().unwrap();
        let cpu = cpu_time() - c0;
        println!("{mode:<14}: CPU time used while waiting 1 s = {:>8}, wake-up delay = {:?}", ms(cpu), woke.saturating_duration_since(set));
    }
}
