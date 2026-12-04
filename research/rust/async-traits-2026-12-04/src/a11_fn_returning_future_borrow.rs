// Expected: compile error, a closure returning an async block cannot hand out a borrow of its capture.
include!("exec.rs");
use std::future::Future;
async fn run_twice<F, Fut>(mut f: F) where F: FnMut(u32) -> Fut, Fut: Future<Output = ()> {
    f(1).await; f(2).await;
}
fn main() {
    let mut log: Vec<u32> = Vec::new();
    exec::block_on(run_twice(|x| async { log.push(x * 10); }));
    println!("{log:?}");
}
