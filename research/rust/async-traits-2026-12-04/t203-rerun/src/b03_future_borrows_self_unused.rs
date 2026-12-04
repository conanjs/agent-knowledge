// T-203 claim 2, second case: the impl's body never reads `self`, and the caller is generic, so it
// sees only the trait's signature. Expected: the same borrow error, because the borrow comes from
// the signature (the returned future captures the lifetime of `&self`), not from the body.
include!("../../src/exec.rs");
trait Store { async fn load(&self, key: u32) -> String; }
struct Mem;
impl Store for Mem { async fn load(&self, key: u32) -> String { format!("key-{key}") } }
fn keep_future<S: Store>(s: S) -> String {
    let fut = s.load(1);
    drop(s);
    exec::block_on(fut)
}
fn main() { println!("{}", keep_future(Mem)); }
