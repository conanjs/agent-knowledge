fn main() {
    // The build script asks for `extra`; the program itself does not.
    println!("cargo::rustc-env=BUILD_SAW_EXTRA={}", shared::extra_enabled());
}
