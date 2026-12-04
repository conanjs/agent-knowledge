// T-200 R2: the same overflow in a static initializer.
static X: u8 = 255 + 1;
fn main() { println!("{X}"); }
