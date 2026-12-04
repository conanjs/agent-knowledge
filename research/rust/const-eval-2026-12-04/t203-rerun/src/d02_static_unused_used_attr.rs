// T-203 claim 5, counter-case: d01 with #[used] on the static, the attribute that asks the compiler
// to keep a static in the object file even if nothing refers to it.
const fn make_table() -> [u32; 256] {
    let mut table = [0u32; 256];
    let mut i = 0;
    while i < 256 {
        let mut c = i as u32;
        let mut k = 0;
        while k < 8 {
            c = if c & 1 != 0 { 0xEDB8_8320 ^ (c >> 1) } else { c >> 1 };
            k += 1;
        }
        table[i] = c;
        i += 1;
    }
    table
}
#[used]
static TABLE: [u32; 256] = make_table();

fn main() {
    println!("TABLE is never read (marked #[used])");
}
