// T-203 claim 3, contrast: the same closure, with the Rc dropped (end of its block) before the .await.
// Expected: builds and runs on another thread, printing worker #1.
include!("../../src/exec.rs");
use std::rc::Rc;
async fn yield_once() {}
fn main() {
    let greet = async move |n: u32| {
        let s = {
            let r = Rc::new(n);
            format!("worker #{r}")
        };
        yield_once().await;
        s
    };
    let h = exec::spawn(async move { greet(1).await });
    println!("{}", h.join().unwrap());
}
