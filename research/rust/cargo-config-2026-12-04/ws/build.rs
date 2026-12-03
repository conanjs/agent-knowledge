// Prints what Cargo tells a build script about the build, as cargo warnings.
fn main() {
    println!("cargo::rustc-check-cfg=cfg(from_env, from_target, from_build)");
    for k in ["TARGET", "HOST", "PROFILE", "OPT_LEVEL", "CARGO_CFG_TARGET_OS", "CARGO_CFG_TARGET_POINTER_WIDTH"] {
        println!("cargo::warning={k}={}", std::env::var(k).unwrap_or_default());
    }
    let out = std::env::var("OUT_DIR").unwrap().replace(std::path::MAIN_SEPARATOR, "/");
    println!("cargo::warning=OUT_DIR ends with: {}", out.rsplit("/td-").next().unwrap_or(""));
}
