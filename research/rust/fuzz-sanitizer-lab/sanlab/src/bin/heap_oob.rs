//! Out-of-bounds heap read through a raw pointer. Run with the argument
//! `ok` to read the last valid element instead (the control run).
use std::hint::black_box;

fn main() {
    let ok = std::env::args().nth(1).as_deref() == Some("ok");
    let v: Vec<u32> = vec![10, 20, 30, 40];
    let p = v.as_ptr();
    let idx = black_box(if ok { 3 } else { 4 }); // 4 is one past the end
    let x = unsafe { *p.add(idx) };
    println!("v[{idx}] = {x}");
}
