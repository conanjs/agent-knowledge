// Same const fn, called at runtime with a value the compiler cannot see.
const fn add_one(x: u8) -> u8 { x + 1 }
fn main() {
    let x: u8 = std::hint::black_box(255);
    println!("result: {}", add_one(x));
}
