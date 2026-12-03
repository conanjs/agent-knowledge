// `where Self: Sized` makes the async method non-dispatchable, so the rest of the trait works as dyn.
include!("exec.rs");
trait Store {
    fn name(&self) -> String;
    async fn load(&self, key: u32) -> String where Self: Sized;
}
struct Mem;
impl Store for Mem {
    fn name(&self) -> String { "mem".into() }
    async fn load(&self, key: u32) -> String { format!("mem-{key}") }
}
fn main() {
    let d: Box<dyn Store> = Box::new(Mem);
    println!("through dyn: {}", d.name());
    println!("through the concrete type: {}", exec::block_on(Mem.load(5)));
}
