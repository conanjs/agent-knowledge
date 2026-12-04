// T-203 claim 5: does an unused `static TABLE = const_fn()` stay in the binary?
// c06_table_const.rs's table, but nothing reads TABLE. Expected: a dead_code warning; the question
// is whether the 1,024 table bytes and the TABLE symbol are in the .exe and the assembly.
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
static TABLE: [u32; 256] = make_table();

fn main() {
    println!("TABLE is never read");
}
