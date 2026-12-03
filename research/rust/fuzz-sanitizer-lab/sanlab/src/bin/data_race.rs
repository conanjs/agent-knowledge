//! Two threads increment one u64 through a raw pointer that a wrapper
//! falsely marks `Send`: a data race. Run with `ok` to use an AtomicU64
//! instead (the control run).
use std::sync::atomic::{AtomicU64, Ordering};

struct SharedPtr(*mut u64);
// SAFETY: none. This impl is the bug: it lets two threads write the same
// u64 without synchronization.
unsafe impl Send for SharedPtr {}

const N: u64 = 10_000;

fn main() {
    let ok = std::env::args().nth(1).as_deref() == Some("ok");
    if ok {
        let counter = AtomicU64::new(0);
        std::thread::scope(|s| {
            for _ in 0..2 {
                s.spawn(|| {
                    for _ in 0..N {
                        counter.fetch_add(1, Ordering::Relaxed);
                    }
                });
            }
        });
        println!("atomic counter = {}", counter.load(Ordering::Relaxed));
        return;
    }
    let mut counter = 0u64;
    let (a, b) = (SharedPtr(&raw mut counter), SharedPtr(&raw mut counter));
    std::thread::scope(|s| {
        for p in [a, b] {
            s.spawn(move || {
                let p = p; // move the whole wrapper, not only its field
                for _ in 0..N {
                    unsafe { *p.0 += 1 };
                }
            });
        }
    });
    println!("racy counter = {counter} (expected {})", 2 * N);
}
