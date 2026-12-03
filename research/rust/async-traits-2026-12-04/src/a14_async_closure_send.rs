// An async closure's future, spawned on another thread: Send when its captures are.
include!("exec.rs");
use std::sync::Arc;
fn main() {
    let name = Arc::new(String::from("worker"));
    let greet = async move |n: u32| format!("{name} #{n}");
    let h = exec::spawn(async move { greet(1).await + " / " + &greet(2).await });
    println!("{}", h.join().unwrap());
}
