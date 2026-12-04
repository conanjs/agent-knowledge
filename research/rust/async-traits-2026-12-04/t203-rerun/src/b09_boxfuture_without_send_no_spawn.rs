// T-203 claim 4, contrast: b08 without the exec::spawn lines. Expected: builds and prints mem-3, disk-3,
// so the missing Send matters only where the future must cross to another thread.
include!("../../src/exec.rs");
use std::future::Future;
use std::pin::Pin;
type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + 'a>>;

trait DynStore: Send + Sync {
    fn load<'a>(&'a self, key: u32) -> BoxFuture<'a, String>;
}
trait SendStore: Send + Sync { fn load(&self, key: u32) -> impl Future<Output = String> + Send; }
impl<T: SendStore> DynStore for T {
    fn load<'a>(&'a self, key: u32) -> BoxFuture<'a, String> { Box::pin(SendStore::load(self, key)) }
}
struct Mem;
impl SendStore for Mem { async fn load(&self, key: u32) -> String { format!("mem-{key}") } }
struct Prefixed(String);
impl SendStore for Prefixed { async fn load(&self, key: u32) -> String { format!("{}-{key}", self.0) } }

fn main() {
    let stores: Vec<Box<dyn DynStore>> = vec![Box::new(Mem), Box::new(Prefixed("disk".into()))];
    for s in &stores { println!("{}", exec::block_on(s.load(3))); }
}
