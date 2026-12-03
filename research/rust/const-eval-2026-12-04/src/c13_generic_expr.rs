// Expected: compile error, a const parameter may not be combined in an expression inside a type.
fn grow<const N: usize>(a: [u8; N]) -> [u8; N + 1] {
    let mut out = [0; N + 1];
    out[..N].copy_from_slice(&a);
    out
}
fn main() { println!("{:?}", grow([1, 2])); }
