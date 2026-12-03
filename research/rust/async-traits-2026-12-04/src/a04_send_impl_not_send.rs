// Expected: compile error, an impl whose future holds an Rc across .await does not satisfy `+ Send`.
use std::future::Future;
use std::rc::Rc;
trait SendStore { fn load(&self, key: u32) -> impl Future<Output = String> + Send; }
struct Local;
async fn yield_once() {}
impl SendStore for Local {
    async fn load(&self, key: u32) -> String {
        let shared = Rc::new(key);
        yield_once().await;
        format!("local-{shared}")
    }
}
fn main() { let _ = Local.load(1); }
