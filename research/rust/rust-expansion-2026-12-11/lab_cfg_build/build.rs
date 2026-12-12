use std::env;
use std::fs;
use std::path::PathBuf;

fn main() {
    // 1. Register custom cfgs so rustc's unexpected_cfgs lint accepts them
    println!("cargo::rustc-check-cfg=cfg(has_fast_path)");
    println!("cargo::rustc-check-cfg=cfg(api_ver, values(\"1\", \"2\"))");

    // 2. Emit custom cfgs and compile-time env vars
    println!("cargo::rustc-cfg=has_fast_path");
    println!("cargo::rustc-cfg=api_ver=\"2\"");

    let target_os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    let target_arch = env::var("CARGO_CFG_TARGET_ARCH").unwrap_or_default();
    let target_family = env::var("CARGO_CFG_TARGET_FAMILY").unwrap_or_default();
    let ptr_width = env::var("CARGO_CFG_TARGET_POINTER_WIDTH").unwrap_or_default();
    let profile = env::var("PROFILE").unwrap_or_default();
    let opt_level = env::var("OPT_LEVEL").unwrap_or_default();

    println!("cargo::rustc-env=BUILD_TARGET_SUMMARY={target_os}/{target_arch}/{target_family}/{ptr_width}-bit/{profile}/O{opt_level}");

    // 3. Read a data file and generate Rust code into OUT_DIR
    println!("cargo::rerun-if-changed=data.txt");
    println!("cargo::rerun-if-env-changed=LAB_CUSTOM_TAG");

    let data = fs::read_to_string("data.txt").unwrap_or_else(|_| "missing".into());
    let tag = env::var("LAB_CUSTOM_TAG").unwrap_or_else(|_| "none".into());
    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("OUT_DIR set by Cargo"));
    let generated = format!(
        "pub const GENERATED_DATA: &str = {:?};\npub const GENERATED_TAG: &str = {:?};\n",
        data.trim(),
        tag
    );
    fs::write(out_dir.join("generated.rs"), generated).expect("write generated.rs");

    // Visible marker when build.rs actually executes
    println!("cargo::warning=build.rs ran (data={}, tag={})", data.trim(), tag);
}
