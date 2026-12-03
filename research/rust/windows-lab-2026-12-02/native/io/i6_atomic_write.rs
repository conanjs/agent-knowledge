// I7 natively on Windows: io/i6_atomic_write.rs of the lab with two changes: the folder is the second argument
// (the original hard-codes /tmp/atomic), and reads whose open or read failed are counted and printed.
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};
use std::sync::Arc;
use std::{fs, thread};
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let dir = std::env::args().nth(2).unwrap_or("/tmp/atomic".to_string()); let _ = fs::remove_dir_all(&dir); fs::create_dir_all(&dir).unwrap();
    let target = format!("{dir}/config.txt");
    let a = "a".repeat(64 * 1024); let b = "b".repeat(64 * 1024);
    fs::write(&target, &a).unwrap();
    let stop = Arc::new(AtomicBool::new(false));
    let (reads, torn, failed) = (Arc::new(AtomicU64::new(0)), Arc::new(AtomicU64::new(0)), Arc::new(AtomicU64::new(0)));
    let first_err = Arc::new(std::sync::Mutex::new(None::<String>));
    let reader = { let (stop, reads, torn, failed, first_err, target, a, b) = (stop.clone(), reads.clone(), torn.clone(), failed.clone(), first_err.clone(), target.clone(), a.clone(), b.clone());
        thread::spawn(move || while !stop.load(Relaxed) {
            match fs::read_to_string(&target) {
                Ok(s) => { reads.fetch_add(1, Relaxed); if s != a && s != b { torn.fetch_add(1, Relaxed); } }
                Err(e) => { failed.fetch_add(1, Relaxed); first_err.lock().unwrap().get_or_insert(e.to_string()); }
            }
        }) };
    for i in 0..2000 {
        let data = if i % 2 == 0 { &b } else { &a };
        match mode.as_str() {
            "fs_write" => fs::write(&target, data).unwrap(),
            "rename" => { let tmp = format!("{dir}/.config.txt.tmp"); fs::write(&tmp, data).unwrap(); fs::rename(&tmp, &target).unwrap(); }
            _ => unreachable!(),
        }
    }
    stop.store(true, Relaxed); reader.join().unwrap();
    println!("{mode:<8}: 2000 updates, {} reads, {} reads saw a partial or empty file; {} reads failed (first error: {:?})", reads.load(Relaxed), torn.load(Relaxed), failed.load(Relaxed), first_err.lock().unwrap());
}
