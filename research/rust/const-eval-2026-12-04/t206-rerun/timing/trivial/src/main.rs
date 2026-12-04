// T-206 part 6b: the control for ../heavy: the same table type and main, a zero initializer.
const N: usize = 65_536;
static TABLE: [u32; N] = [0u32; N];
fn main() {
    let sum = TABLE.iter().fold(0u32, |a, &x| a.wrapping_add(x));
    println!("entries = {N}, TABLE[1] = {:#010x}, wrapping sum = {sum:#010x}", TABLE[1]);
}
