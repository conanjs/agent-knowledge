// Expected: compile error E0080 when checked_size is instantiated with a zero-sized type.
fn checked_size<T>() -> usize {
    const { assert!(std::mem::size_of::<T>() > 0, "zero-sized type not allowed") };
    std::mem::size_of::<T>()
}
fn main() { println!("{}", checked_size::<()>()); }
