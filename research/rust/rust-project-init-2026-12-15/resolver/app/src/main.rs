fn main() {
    println!(
        "build script saw extra={}, program sees extra={}",
        env!("BUILD_SAW_EXTRA"),
        shared::extra_enabled()
    );
}
