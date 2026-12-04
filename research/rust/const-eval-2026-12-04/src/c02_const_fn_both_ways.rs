// A const fn runs at compile time in a const context and as a normal fn elsewhere.
const fn square(x: u32) -> u32 { x * x }
const AT_COMPILE_TIME: u32 = square(12);
fn main() {
    let n: u32 = std::env::args().count() as u32 + 11; // 12 when run with no args
    println!("const item: {AT_COMPILE_TIME}, runtime call: {}", square(n));
}
