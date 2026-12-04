// Expected: compile error, the non-dispatchable async method cannot be called on a trait object.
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
    println!("{}", exec::block_on(d.load(5)));
}
