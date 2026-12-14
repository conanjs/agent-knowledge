//! A downstream crate that still uses `oldlib`'s deprecated items.

#![allow(clippy::needless_pass_by_value, reason = "demo only")]

use oldlib::{Config, Mode};

fn warned() {
    let p = oldlib::port("8080"); // deprecated function
    let _c = oldlib::OldConfig; // deprecated struct
    let cfg = Config {
        host: "a".into(),
        hostname: "a".into(), // deprecated field
    };
    let _m = Mode::Quick; // deprecated variant
    let h = oldlib::legacy::helper(); // item of a deprecated module
    let q = oldlib::old_port!("443"); // deprecated macro
    oldlib::future_deprecated(); // `since` in the future
    oldlib::bad_since();
    let alias: oldlib::Settings = Config { host: "b".into(), hostname: String::new() }; // deprecated type alias
    let _ = alias.host;
    println!("{p} {} {h} {q}", cfg.host);
}

#[allow(deprecated)]
fn allowed() -> u16 {
    oldlib::port("1")
}

#[expect(deprecated, reason = "migration tracked in the 2.0 milestone")]
fn expected() -> u16 {
    oldlib::port("2")
}

#[cfg(feature = "reexport")]
fn via_reexport() -> u16 {
    oldlib::old_name("3") // deprecated `pub use`: no warning in the lab
}
#[cfg(not(feature = "reexport"))]
fn via_reexport() -> u16 {
    0
}

fn main() {
    warned();
    println!(
        "{} {} {} {} {}",
        allowed(),
        expected(),
        oldlib::in_crate_use(),
        oldlib::in_crate_allowed(),
        via_reexport()
    );
}
