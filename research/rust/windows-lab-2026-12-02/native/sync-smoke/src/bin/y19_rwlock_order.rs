// Reader A holds the lock, writer W queues at 50 ms, reader B asks at 100 ms: who goes first?
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
fn main() {
    // std::sync::RwLock with OS threads
    let lock = Arc::new(std::sync::RwLock::new(0u32));
    let log = Arc::new(Mutex::new(Vec::<String>::new()));
    let t0 = Instant::now();
    let a = { let (l, log) = (lock.clone(), log.clone()); std::thread::spawn(move || { let _g = l.read().unwrap(); log.lock().unwrap().push(format!("{:>4} ms A got read", t0.elapsed().as_millis())); std::thread::sleep(Duration::from_millis(300)); log.lock().unwrap().push(format!("{:>4} ms A releases", t0.elapsed().as_millis())); }) };
    std::thread::sleep(Duration::from_millis(50));
    let w = { let (l, log) = (lock.clone(), log.clone()); std::thread::spawn(move || { let mut g = l.write().unwrap(); log.lock().unwrap().push(format!("{:>4} ms W got write", t0.elapsed().as_millis())); *g += 1; std::thread::sleep(Duration::from_millis(100)); }) };
    std::thread::sleep(Duration::from_millis(50));
    let try_b = lock.try_read().is_ok();
    let b = { let (l, log) = (lock.clone(), log.clone()); std::thread::spawn(move || { let _g = l.read().unwrap(); log.lock().unwrap().push(format!("{:>4} ms B got read", t0.elapsed().as_millis())); }) };
    for h in [a, w, b] { h.join().unwrap(); }
    println!("std::sync::RwLock (Linux futex): try_read while W waits = {try_b}"); for l in log.lock().unwrap().iter() { println!("  {l}"); }
    // tokio::sync::RwLock with tasks
    let rt = tokio::runtime::Builder::new_multi_thread().enable_all().build().unwrap();
    rt.block_on(async {
        let lock = Arc::new(tokio::sync::RwLock::new(0u32));
        let log = Arc::new(Mutex::new(Vec::<String>::new()));
        let t0 = Instant::now();
        let a = { let (l, log) = (lock.clone(), log.clone()); tokio::spawn(async move { let _g = l.read().await; log.lock().unwrap().push(format!("{:>4} ms A got read", t0.elapsed().as_millis())); tokio::time::sleep(Duration::from_millis(300)).await; log.lock().unwrap().push(format!("{:>4} ms A releases", t0.elapsed().as_millis())); }) };
        tokio::time::sleep(Duration::from_millis(50)).await;
        let w = { let (l, log) = (lock.clone(), log.clone()); tokio::spawn(async move { let mut g = l.write().await; log.lock().unwrap().push(format!("{:>4} ms W got write", t0.elapsed().as_millis())); *g += 1; tokio::time::sleep(Duration::from_millis(100)).await; }) };
        tokio::time::sleep(Duration::from_millis(50)).await;
        let try_b = lock.try_read().is_ok();
        let b = { let (l, log) = (lock.clone(), log.clone()); tokio::spawn(async move { let _g = l.read().await; log.lock().unwrap().push(format!("{:>4} ms B got read", t0.elapsed().as_millis())); }) };
        for h in [a, w, b] { h.await.unwrap(); }
        println!("tokio::sync::RwLock: try_read while W waits = {try_b}"); for l in log.lock().unwrap().iter() { println!("  {l}"); }
    });
}
