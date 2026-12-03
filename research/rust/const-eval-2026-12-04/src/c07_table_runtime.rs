// The same table, built at run time on first use (std::sync::OnceLock).
use std::sync::OnceLock;
fn make_table() -> [u32; 256] {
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
static TABLE: OnceLock<[u32; 256]> = OnceLock::new();

#[inline(never)]
pub fn crc32(data: &[u8]) -> u32 {
    let t = TABLE.get_or_init(make_table);
    let mut crc = !0u32;
    for &b in data { crc = t[((crc ^ b as u32) & 0xFF) as usize] ^ (crc >> 8); }
    !crc
}
fn main() {
    let t = TABLE.get_or_init(make_table);
    println!("TABLE[1] = {:#010x}, TABLE[255] = {:#010x}", t[1], t[255]);
    println!("crc32(\"123456789\") = {:#010x}", crc32(std::hint::black_box(b"123456789")));
}
