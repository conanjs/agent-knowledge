// Prints values that const evaluation computed for the compilation target.
const MAX: usize = usize::MAX;
const PTR_BYTES: usize = std::mem::size_of::<*const u8>();
fn main() {
    println!("target pointer width: {} bits", usize::BITS);
    println!("usize::MAX evaluated at compile time = {MAX}");
    println!("size_of::<*const u8>() = {PTR_BYTES}");
}
