// Expected: compile error E0038, a trait with an async fn is not dyn compatible.
trait Store { async fn load(&self, key: u32) -> String; }
struct Mem;
impl Store for Mem { async fn load(&self, key: u32) -> String { format!("mem-{key}") } }
fn main() { let stores: Vec<Box<dyn Store>> = vec![Box::new(Mem)]; let _ = stores; }
