// CRC-32 (IEEE) lookup table built at compile time by a const fn with while loops.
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

#[inline(never)]
pub fn crc32(data: &[u8]) -> u32 {
    let mut crc = !0u32;
    for &b in data { crc = TABLE[((crc ^ b as u32) & 0xFF) as usize] ^ (crc >> 8); }
    !crc
}
fn main() {
    println!("TABLE[1] = {:#010x}, TABLE[255] = {:#010x}", TABLE[1], TABLE[255]);
    println!("crc32(\"123456789\") = {:#010x}", crc32(std::hint::black_box(b"123456789")));
}
