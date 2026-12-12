// Both std::fmt::Write and std::io::Write imported: fine for String (fmt only) and Vec<u8> (io only).
use std::fmt::Write as _;
use std::io::Write as _;

fn main() {
    let mut s = String::new();
    write!(s, "fmt:{}", 1).unwrap();
    let mut v: Vec<u8> = Vec::new();
    write!(v, "io:{}", 2).unwrap();
    println!("String={s:?} Vec<u8>={:?}", std::str::from_utf8(&v).unwrap());
}
