// Expected: compile error, `Fn(&str) -> Fut` cannot accept an async fn whose future borrows the argument,
// because one Fut type would have to work for every lifetime.
include!("exec.rs");
use std::future::Future;
async fn total_len<F, Fut>(f: F) -> usize where F: Fn(&str) -> Fut, Fut: Future<Output = usize> {
    f("ab").await + f("cde").await
}
async fn len_of(s: &str) -> usize { s.len() }
fn main() { println!("{}", exec::block_on(total_len(len_of))); }
