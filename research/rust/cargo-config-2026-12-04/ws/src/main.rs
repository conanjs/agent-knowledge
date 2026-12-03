// Prints values fixed at compile time by Cargo, the [env] table and --cfg rustflags.
fn main() {
    println!("CARGO_PKG_NAME={} CARGO_PKG_VERSION={}", env!("CARGO_PKG_NAME"), env!("CARGO_PKG_VERSION"));
    println!("LAB_GREETING={}", option_env!("LAB_GREETING").unwrap_or("<unset>"));
    let mut flags = Vec::new();
    if cfg!(from_env) { flags.push("from_env"); }
    if cfg!(from_target) { flags.push("from_target"); }
    if cfg!(from_build) { flags.push("from_build"); }
    println!("cfg flags seen: {:?}", flags);
}
