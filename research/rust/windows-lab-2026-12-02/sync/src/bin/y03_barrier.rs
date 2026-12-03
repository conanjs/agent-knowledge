// Barrier: no thread starts phase k+1 before every thread has finished phase k.
use std::sync::{Arc, Barrier, Mutex};
use std::thread;
use std::time::{Duration, Instant};
fn main() {
    let n = 4;
    let phases = 3;
    let barrier = Arc::new(Barrier::new(n));
    let log = Arc::new(Mutex::new(Vec::<(usize, usize, &'static str, Duration)>::new())); // (phase, thread, event, time)
    let t0 = Instant::now();
    let hs: Vec<_> = (0..n).map(|id| { let (b, log) = (barrier.clone(), log.clone()); thread::spawn(move || {
        for p in 0..phases {
            log.lock().unwrap().push((p, id, "start", t0.elapsed()));
            thread::sleep(Duration::from_millis(10 + 15 * ((id + p) % n) as u64)); // uneven work
            log.lock().unwrap().push((p, id, "end", t0.elapsed()));
            if b.wait().is_leader() { println!("phase {p}: leader is thread {id}, at {:?}", t0.elapsed()); }
        }
    }) }).collect();
    for h in hs { h.join().unwrap(); }
    let log = log.lock().unwrap();
    let mut violations = 0;
    for p in 1..phases {
        let last_end_prev = log.iter().filter(|e| e.0 == p - 1 && e.2 == "end").map(|e| e.3).max().unwrap();
        let first_start = log.iter().filter(|e| e.0 == p && e.2 == "start").map(|e| e.3).min().unwrap();
        if first_start < last_end_prev { violations += 1; }
        println!("phase {}: last end {:?} <= first start of phase {} {:?}", p - 1, last_end_prev, p, first_start);
    }
    println!("violations = {violations}");
}
