pub fn demo() {
    if cfg!(target_os = "macos") {
        let _: i32 = nonexistent_call();
    }
}
