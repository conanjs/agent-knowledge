// T-203 claim 3: whether an async closure's future is Send depends on what it holds across .await.
// The closure captures nothing; its body keeps an Rc alive across an .await.
// Expected: compile error at exec::spawn, the future is not Send.
include!("../../src/exec.rs");
use std::rc::Rc;
async fn yield_once() {}
fn main() {
    let greet = async move |n: u32| {
        let r = Rc::new(n);
        yield_once().await;
        format!("worker #{r}")
    };
    let h = exec::spawn(async move { greet(1).await });
    println!("{}", h.join().unwrap());
}
