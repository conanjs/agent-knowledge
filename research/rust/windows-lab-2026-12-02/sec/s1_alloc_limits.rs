use std::panic::catch_unwind;
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    match mode.as_str() {
        "with_capacity_max" => { let v: Vec<u8> = Vec::with_capacity(usize::MAX); println!("{}", v.capacity()); }
        "with_capacity_1tib" => { let v: Vec<u8> = Vec::with_capacity(1 << 40); println!("got capacity {}", v.capacity()); }
        "catch_unwind_overflow" => { let r = catch_unwind(|| { let v: Vec<u8> = Vec::with_capacity(usize::MAX); v.capacity() }); println!("catch_unwind(with_capacity(usize::MAX)) -> is_err = {}", r.is_err()); }
        "catch_unwind_1tib" => { let r = catch_unwind(|| { let v: Vec<u8> = Vec::with_capacity(1 << 40); v.capacity() }); println!("catch_unwind(with_capacity(1 TiB)) -> is_err = {}", r.is_err()); }
        "try_reserve_1tib" => { let mut v: Vec<u8> = Vec::new(); match v.try_reserve(1 << 40) { Ok(()) => println!("reserved"), Err(e) => println!("try_reserve(1 TiB) -> Err: {e} | {e:?}") } }
        "try_reserve_max" => { let mut v: Vec<u8> = Vec::new(); match v.try_reserve(usize::MAX) { Ok(()) => println!("reserved"), Err(e) => println!("try_reserve(usize::MAX) -> Err: {e} | {e:?}") } }
        "capped" => {
            // A length prefix read from untrusted input, then a capped pre-allocation.
            let header: [u8; 4] = [0xFF, 0xFF, 0xFF, 0xFF];
            let claimed = u32::from_be_bytes(header) as usize;
            const MAX_PREALLOC: usize = 1 << 20;
            let v: Vec<u8> = Vec::with_capacity(claimed.min(MAX_PREALLOC));
            println!("claimed length {claimed}, pre-allocated {}", v.capacity());
        }
        _ => unreachable!(),
    }
}