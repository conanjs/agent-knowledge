// Async closures (stable since 1.85): the returned future may borrow the closure's captures,
// and AsyncFn bounds can be higher-ranked over borrowed arguments.
include!("exec.rs");
async fn run_twice(mut f: impl AsyncFnMut(u32)) { f(1).await; f(2).await; }
async fn total_len(f: impl AsyncFn(&str) -> usize) -> usize { f("ab").await + f("cde").await }
async fn len_of(s: &str) -> usize { s.len() }
fn main() {
    let mut log: Vec<u32> = Vec::new();
    exec::block_on(run_twice(async |x| { log.push(x * 10); }));
    println!("log after AsyncFnMut closure: {log:?}");
    let prefix = String::from("item-");
    let n = exec::block_on(total_len(async |s: &str| prefix.len() + s.len()));
    println!("total_len with closure: {n}");
    println!("total_len with an async fn item: {}", exec::block_on(total_len(len_of)));
}
