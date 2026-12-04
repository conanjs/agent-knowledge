// T-200 R2: ../src/c03_overflow_const.rs unchanged, built with each overflow-checks setting.
const fn add_one(x: u8) -> u8 { x + 1 }
const BOOM: u8 = add_one(255);
fn main() { println!("{BOOM}"); }
