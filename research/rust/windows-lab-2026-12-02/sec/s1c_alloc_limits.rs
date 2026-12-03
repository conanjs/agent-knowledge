use std::hint::black_box;
use std::panic::catch_unwind;
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    match mode.as_str() {
        "with_capacity_1tib" => { let v: Vec<u8> = Vec::with_capacity(black_box(1 << 40)); black_box(v.as_ptr()); println!("got capacity {}", v.capacity()); }
        "with_capacity_2pow62" => { let v: Vec<u8> = Vec::with_capacity(black_box(1 << 62)); black_box(v.as_ptr()); println!("got capacity {}", v.capacity()); }
        "catch_unwind_2pow62" => { let r = catch_unwind(|| { let v: Vec<u8> = Vec::with_capacity(black_box(1 << 62)); black_box(v.as_ptr()); v.capacity() }); println!("catch_unwind returned is_err = {}", r.is_err()); }
        "try_reserve_1tib" => { let mut v: Vec<u8> = Vec::new(); let r = v.try_reserve(black_box(1 << 40)); black_box(v.as_ptr()); println!("try_reserve(2^40) -> {r:?}"); }
        "try_reserve_2pow62" => { let mut v: Vec<u8> = Vec::new(); let r = v.try_reserve(black_box(1 << 62)); black_box(v.as_ptr()); match r { Ok(()) => println!("reserved"), Err(e) => println!("try_reserve(2^62) -> Err: {e} | {e:?}") } }
        _ => unreachable!(),
    }
}