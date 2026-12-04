// Inline const blocks: non-Copy array repeat, and a compile-time check per generic instance.
fn checked_size<T>() -> usize {
    const { assert!(std::mem::size_of::<T>() > 0, "zero-sized type not allowed") };
    std::mem::size_of::<T>()
}
fn main() {
    let bufs: [Vec<u8>; 3] = [const { Vec::new() }; 3];
    println!("bufs: {:?}", bufs);
    println!("size of u64: {}", checked_size::<u64>());
}
