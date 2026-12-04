// Expected: compile error, a heap allocation cannot be the final value of a constant.
const V: Vec<u8> = vec![1, 2, 3];
fn main() { println!("{:?}", V); }
