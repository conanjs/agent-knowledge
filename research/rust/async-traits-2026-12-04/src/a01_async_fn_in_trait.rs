// async fn in a trait, called through a generic parameter and awaited on the current thread.
include!("exec.rs");
trait Store { async fn load(&self, key: u32) -> String; }
struct Mem;
impl Store for Mem { async fn load(&self, key: u32) -> String { format!("mem-{key}") } }
async fn twice<S: Store>(s: &S) -> String { format!("{} {}", s.load(1).await, s.load(2).await) }
fn main() { println!("{}", exec::block_on(twice(&Mem))); }
