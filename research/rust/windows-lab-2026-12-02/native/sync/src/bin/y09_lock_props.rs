// Sizes, poisoning and static construction of std and parking_lot locks.
use std::mem::size_of;
use std::sync::{Arc, Mutex};
use std::thread;
static STD_LOG: Mutex<Vec<String>> = Mutex::new(Vec::new());
static PL_LOG: parking_lot::Mutex<Vec<String>> = parking_lot::Mutex::new(Vec::new());
fn main() {
    println!("size_of: std Mutex<()> = {}, std Mutex<u64> = {}, std RwLock<()> = {}, std Condvar = {}", size_of::<std::sync::Mutex<()>>(), size_of::<std::sync::Mutex<u64>>(), size_of::<std::sync::RwLock<()>>(), size_of::<std::sync::Condvar>());
    println!("size_of: parking_lot Mutex<()> = {}, Mutex<u64> = {}, RwLock<()> = {}, Condvar = {}", size_of::<parking_lot::Mutex<()>>(), size_of::<parking_lot::Mutex<u64>>(), size_of::<parking_lot::RwLock<()>>(), size_of::<parking_lot::Condvar>());
    STD_LOG.lock().unwrap().push("static std Mutex::new is const".into());
    PL_LOG.lock().push("static parking_lot Mutex::new is const".into());
    println!("{:?} {:?}", STD_LOG.lock().unwrap(), PL_LOG.lock());
    let s = Arc::new(Mutex::new(vec![1, 2, 3]));
    let s2 = s.clone();
    let _ = thread::spawn(move || { let mut g = s2.lock().unwrap(); g.push(4); panic!("worker failed mid-update"); }).join();
    let poisoned = s.lock().is_err(); // the temporary guard is dropped at the end of this statement
    let data = s.lock().unwrap_or_else(|e| e.into_inner()).clone();
    println!("std Mutex after a panic while locked: lock() is_err = {poisoned}, data via into_inner = {data:?}");
    let p = Arc::new(parking_lot::Mutex::new(vec![1, 2, 3]));
    let p2 = p.clone();
    let _ = thread::spawn(move || { let mut g = p2.lock(); g.push(4); panic!("worker failed mid-update"); }).join();
    println!("parking_lot Mutex after a panic while locked: lock() returns the data = {:?}", *p.lock());
}
