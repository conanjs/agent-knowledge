// T-203 claim 2, contrast: the same program as b02, with `s` dropped only after the future finished.
// Expected: runs and prints mem-1.
include!("../../src/exec.rs");
trait Store { async fn load(&self, key: u32) -> String; }
struct Mem(String);
impl Store for Mem { async fn load(&self, key: u32) -> String { format!("{}-{key}", self.0) } }
fn main() {
    let s = Mem("mem".into());
    let fut = s.load(1);
    println!("{}", exec::block_on(fut));
    drop(s);
}
