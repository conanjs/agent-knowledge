// T-76 follow-up on Windows: where between 32 GiB and 1 TiB does try_reserve start to fail, and is a granted
// reservation charged against the commit limit while it is held?
// probe <GiB>...   try_reserve each size in a fresh Vec (size and pointer through black_box), print Ok or Err
// hold <GiB> <s>   try_reserve that size, print the result, keep the Vec for <s> seconds, then exit
use std::hint::black_box;
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    match a[0].as_str() {
        "probe" => for g in &a[1..] {
            let gib: u64 = g.parse().unwrap();
            let mut v: Vec<u8> = Vec::new();
            let r = v.try_reserve(black_box((gib << 30) as usize));
            black_box(v.as_ptr());
            println!("try_reserve({gib:>4} GiB) -> {}", if r.is_ok() { "Ok" } else { "Err" });
        },
        "hold" => {
            let gib: u64 = a[1].parse().unwrap();
            let secs: u64 = a[2].parse().unwrap();
            let mut v: Vec<u8> = Vec::new();
            let r = v.try_reserve(black_box((gib << 30) as usize));
            black_box(v.as_ptr());
            println!("hold: try_reserve({gib} GiB) -> {}", if r.is_ok() { "Ok" } else { "Err" });
            std::thread::sleep(std::time::Duration::from_secs(secs));
            black_box(&v);
        }
        _ => unreachable!(),
    }
}
