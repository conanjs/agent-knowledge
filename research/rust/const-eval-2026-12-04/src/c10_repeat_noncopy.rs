// Expected: compile error E0277, array repeat of a non-Copy value without const.
fn main() {
    let empty: Vec<u8> = Vec::new();
    let bufs: [Vec<u8>; 3] = [empty; 3];
    println!("{:?}", bufs);
}
