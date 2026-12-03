// Expected: compile error, a free const item is evaluated even inside a function nobody calls.
#[allow(dead_code)]
fn never_called() {
    const _: () = assert!(usize::BITS == 16, "this target is not 16-bit");
}
fn main() { println!("unreachable"); }
