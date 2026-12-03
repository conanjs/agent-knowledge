fn main() {
    let rt = tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build().unwrap();
    rt.block_on(async { let v = tokio::task::block_in_place(|| { std::thread::sleep(std::time::Duration::from_millis(10)); 7 }); println!("multi_thread runtime: block_in_place returned {v}"); });
    let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| rt.block_on(async { tokio::task::block_in_place(|| 7) })));
    println!("current_thread runtime: block_in_place panicked = {}", r.is_err());
}
