// T-203 claim 6 (second source for the Reference): a static has one address.
// Two functions take the address of the same static, and two take the address of the same
// const used by reference (&CTABLE). Expected: the two static addresses are equal; the Reference
// promises nothing for the const.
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
const CTABLE: [u32; 256] = make_table();

#[inline(never)]
fn static_addr_a() -> *const [u32; 256] { &TABLE }
#[inline(never)]
fn static_addr_b() -> *const [u32; 256] { &TABLE }
#[inline(never)]
fn const_addr_a() -> *const [u32; 256] { &CTABLE }
#[inline(never)]
fn const_addr_b() -> *const [u32; 256] { &CTABLE }

fn main() {
    let (sa, sb) = (static_addr_a(), static_addr_b());
    let (ca, cb) = (const_addr_a(), const_addr_b());
    println!("static TABLE from static_addr_a: {sa:p}");
    println!("static TABLE from static_addr_b: {sb:p}");
    println!("static addresses equal: {}", sa == sb);
    println!("&CTABLE from const_addr_a:       {ca:p}");
    println!("&CTABLE from const_addr_b:       {cb:p}");
    println!("const addresses equal: {}", ca == cb);
    println!("static address equals a const address: {}", sa == ca || sa == cb);
    // Use the values so that nothing is optimized away.
    println!("TABLE[1] = {:#010x}, CTABLE[1] = {:#010x}", unsafe { (*sa)[1] }, unsafe { (*ca)[1] });
}
