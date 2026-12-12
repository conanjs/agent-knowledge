use std::sync::Mutex;

pub fn bad_lock(m: &Mutex<u32>) -> u32 {
    let _ = m.lock();
    0
}
