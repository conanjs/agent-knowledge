// Expected: compile error E0080, overflow while evaluating a constant.
const fn add_one(x: u8) -> u8 { x + 1 }
const BOOM: u8 = add_one(255);
fn main() { println!("{BOOM}"); }
