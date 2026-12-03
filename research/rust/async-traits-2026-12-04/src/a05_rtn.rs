// Fix 2 (not stable): return type notation, a Send bound written at the use site.
include!("exec.rs");
use std::sync::Arc;
trait Store { async fn load(&self, key: u32) -> String; }
fn spawn_load<S>(s: Arc<S>) -> std::thread::JoinHandle<String>
where S: Store<load(..): Send> + Send + Sync + 'static {
    exec::spawn(async move { s.load(7).await })
}
struct Mem;
impl Store for Mem { async fn load(&self, key: u32) -> String { format!("mem-{key}") } }
fn main() { println!("{}", spawn_load(Arc::new(Mem)).join().unwrap()); }
