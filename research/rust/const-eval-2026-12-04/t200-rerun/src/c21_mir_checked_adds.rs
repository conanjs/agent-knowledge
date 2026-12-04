// T-200 R2: no overflow here. Built with --emit=mir to see which bodies get a checked add
// (AddWithOverflow + assert) and which a plain Add, under each overflow-checks setting.
const fn add_one(x: u8) -> u8 { x + 1 }
const VIA_FN: u8 = add_one(7);
const DIRECT: u8 = VIA_FN + 1;
static DIRECT_STATIC: u8 = DIRECT + 1;
fn main() {
    println!("{VIA_FN} {DIRECT} {DIRECT_STATIC} {}", add_one(std::hint::black_box(1)));
}
