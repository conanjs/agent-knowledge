// T-203 claim 3, the capture side: a14 with the Arc<String> replaced by an Rc<String>; nothing is
// held across an .await except what the closure captured. Expected: compile error at exec::spawn.
include!("../../src/exec.rs");
use std::rc::Rc;
fn main() {
    let name = Rc::new(String::from("worker"));
    let greet = async move |n: u32| format!("{name} #{n}");
    let h = exec::spawn(async move { greet(1).await + " / " + &greet(2).await });
    println!("{}", h.join().unwrap());
}
