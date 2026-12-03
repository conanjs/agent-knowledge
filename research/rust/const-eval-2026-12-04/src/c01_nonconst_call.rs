// Expected: compile error E0015, a const fn may only call const fns.
fn not_const(x: u32) -> u32 { x + 1 }
const fn wrapper(x: u32) -> u32 { not_const(x) }
fn main() { println!("{}", wrapper(1)); }
