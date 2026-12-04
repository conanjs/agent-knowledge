// T-200 R2: the overflow written directly in a const initializer, with no const fn in between.
const X: u8 = 255 + 1;
fn main() { println!("{X}"); }
