//! Reads a heap value through a raw pointer after the Box that owned it was
//! dropped. Run with `ok` to read before the drop (the control run).
fn main() {
    let ok = std::env::args().nth(1).as_deref() == Some("ok");
    let b = Box::new(42u64);
    let p: *const u64 = &*b;
    if ok {
        println!("value = {}", unsafe { std::ptr::read(p) });
    }
    drop(b);
    if !ok {
        let x = unsafe { std::ptr::read_volatile(p) };
        println!("value after free = {x}");
    }
}
