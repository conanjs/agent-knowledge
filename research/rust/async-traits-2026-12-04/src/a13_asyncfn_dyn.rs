// Expected: compile error, the AsyncFn traits are not dyn compatible.
fn main() {
    let f: Box<dyn AsyncFn(u32) -> u32> = Box::new(async |x| x + 1);
    let _ = f;
}
