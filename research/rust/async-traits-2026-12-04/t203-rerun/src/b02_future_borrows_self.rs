// T-203 claim 2: the future of `load(&self, ..)` borrows `self`.
// Expected: compile error, `s` is dropped while the future that borrows it is still alive.
include!("../../src/exec.rs");
trait Store { async fn load(&self, key: u32) -> String; }
struct Mem(String);
impl Store for Mem { async fn load(&self, key: u32) -> String { format!("{}-{key}", self.0) } }
fn main() {
    let s = Mem("mem".into());
    let fut = s.load(1);
    drop(s);
    println!("{}", exec::block_on(fut));
}
