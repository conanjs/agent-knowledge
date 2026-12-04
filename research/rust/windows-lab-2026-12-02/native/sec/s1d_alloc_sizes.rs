// Where does each overcommit mode draw the line? try_reserve for a list of sizes (GiB), each in a fresh Vec.
// try_reserve returns Err instead of aborting, so one process can probe every size.
use std::hint::black_box;
fn main() {
    for gib in [1u64, 4, 8, 12, 16, 20, 24, 32, 1024] {
        let mut v: Vec<u8> = Vec::new();
        let r = v.try_reserve(black_box((gib << 30) as usize));
        black_box(v.as_ptr());
        println!("try_reserve({gib:>4} GiB) -> {}", if r.is_ok() { "Ok".to_string() } else { format!("Err ({})", r.unwrap_err()) });
    }
}