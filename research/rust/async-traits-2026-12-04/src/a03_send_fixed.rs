// Fix 1: write the desugared signature with an explicit `+ Send` bound.
// Implementations may still use `async fn`.
include!("exec.rs");
use std::future::Future;
use std::sync::Arc;
trait SendStore { fn load(&self, key: u32) -> impl Future<Output = String> + Send; }
fn spawn_load<S: SendStore + Send + Sync + 'static>(s: Arc<S>) -> std::thread::JoinHandle<String> {
    exec::spawn(async move { s.load(7).await })
}
struct Mem;
impl SendStore for Mem { async fn load(&self, key: u32) -> String { format!("mem-{key}") } }
fn main() {
    let handle = spawn_load(Arc::new(Mem));
    println!("from another thread: {}", handle.join().unwrap());
}
