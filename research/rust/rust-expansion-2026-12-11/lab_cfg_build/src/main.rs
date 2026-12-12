include!(concat!(env!("OUT_DIR"), "/generated.rs"));

// Demonstrate #[cfg] strips items before type checking
#[cfg(target_os = "macos")]
fn only_macos() {
    let _: i32 = nonexistent_function_only_on_macos();
}

// Demonstrate #[cfg_attr] conditionally applying an attribute
#[cfg_attr(has_fast_path, derive(Debug, Clone, Copy, PartialEq, Eq))]
struct FastToken(u32);

fn main() {
    println!("target summary (from build.rs env) = {}", env!("BUILD_TARGET_SUMMARY"));
    println!("generated data = {}, tag = {}", GENERATED_DATA, GENERATED_TAG);

    // cfg! evaluates to bool; BOTH branches are type-checked
    let platform = if cfg!(windows) {
        "windows"
    } else if cfg!(unix) {
        "unix"
    } else {
        "other"
    };
    println!("cfg! platform = {platform}");

    #[cfg(has_fast_path)]
    {
        let t = FastToken(7);
        println!("has_fast_path active; FastToken = {t:?}");
    }

    #[cfg(api_ver = "2")]
    println!("api_ver = 2");

    #[cfg(static_flag)]
    println!("static_flag active");

    #[cfg(not(static_flag))]
    println!("static_flag inactive (declared via [lints.rust] unexpected_cfgs)");

    // Test cfg_select! macro (stabilized in Rust 1.95)
    let family = cfg_select! {
        windows => { "selected: windows" }
        unix => { "selected: unix" }
        _ => { "selected: other" }
    };
    println!("cfg_select! -> {family}");
}



