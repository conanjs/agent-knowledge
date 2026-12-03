// Calling user code while holding a lock: a callback that locks the same Mutex never returns.
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::Duration;
struct Registry { names: Mutex<Vec<String>> }
impl Registry {
    fn add(&self, n: &str) { self.names.lock().unwrap().push(n.to_string()); }
    fn for_each_locked(&self, mut f: impl FnMut(&str)) { for n in self.names.lock().unwrap().iter() { f(n); } }
    fn for_each_snapshot(&self, mut f: impl FnMut(&str)) { let snap = self.names.lock().unwrap().clone(); for n in &snap { f(n); } }
    fn try_lock_state(&self) -> &'static str { match self.names.try_lock() { Ok(_) => "free", Err(std::sync::TryLockError::WouldBlock) => "WouldBlock (held by this same call chain)", Err(_) => "poisoned" } }
}
fn run(name: &str, snapshot: bool) {
    let r = Arc::new(Registry { names: Mutex::new(vec!["a".into(), "b".into()]) });
    let (tx, rx) = mpsc::channel();
    let r2 = r.clone();
    thread::spawn(move || {
        let cb = |n: &str| { if n == "a" { eprintln!("  inside the callback, try_lock says: {}", r2.try_lock_state()); r2.add("a-copy"); } };
        if snapshot { r2.for_each_snapshot(cb) } else { r2.for_each_locked(cb) }
        tx.send(()).unwrap();
    });
    match rx.recv_timeout(Duration::from_secs(2)) {
        Ok(()) => println!("{name}: finished, names = {:?}", r.names.lock().unwrap()),
        Err(_) => println!("{name}: no progress after 2 s (the thread is stuck in lock())"),
    }
}
fn main() { run("callback under the lock", false); run("callback on a snapshot", true); }
