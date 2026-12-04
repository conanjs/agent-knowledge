// Expected: compile error, the future of a trait's async fn has no Send bound,
// so generic code cannot hand it to a spawn that requires Send.
include!("exec.rs");
use std::sync::Arc;
trait Store { async fn load(&self, key: u32) -> String; }
fn spawn_load<S: Store + Send + Sync + 'static>(s: Arc<S>) -> std::thread::JoinHandle<String> {
    exec::spawn(async move { s.load(7).await })
}
struct Mem;
impl Store for Mem { async fn load(&self, key: u32) -> String { format!("mem-{key}") } }
fn main() { println!("{}", spawn_load(Arc::new(Mem)).join().unwrap()); }
