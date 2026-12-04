// T-206 part 6b: a static table whose initializer makes the compiler do a lot of work.
// Each of the 65,536 entries runs ROUNDS rounds of the CRC-32 bit loop (8 steps each) in a const fn.
// The trivial crate has the same table type, the same main and a zero initializer.
#![allow(long_running_const_eval)]
const N: usize = 65_536;
const ROUNDS: u32 = 16;
const fn make_table() -> [u32; N] {
    let mut t = [0u32; N];
    let mut i = 0;
    while i < N {
        let mut c = i as u32;
        let mut r = 0;
        while r < ROUNDS {
            let mut k = 0;
            while k < 8 {
                c = if c & 1 != 0 { 0xEDB8_8320 ^ (c >> 1) } else { c >> 1 };
                k += 1;
            }
            r += 1;
        }
        t[i] = c;
        i += 1;
    }
    t
}
static TABLE: [u32; N] = make_table();
fn main() {
    let sum = TABLE.iter().fold(0u32, |a, &x| a.wrapping_add(x));
    println!("entries = {N}, TABLE[1] = {:#010x}, wrapping sum = {sum:#010x}", TABLE[1]);
}
