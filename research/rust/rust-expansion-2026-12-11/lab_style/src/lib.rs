#![allow(dead_code)]

// RB-N1: RFC 430 casing (rustc nonstandard_style) & acronyms (clippy upper_case_acronyms)
pub struct bad_struct;
pub const bad_const: u32 = 1;
pub fn BadFunc() {}

// Public vs private uppercase acronyms (avoid-breaking-exported-api)
pub struct HTTPClient;
struct XMLParser;

// RB-N2: Module name repetitions and enum variant names (3 variants vs 2)
pub mod http {
    pub struct HttpRequest;
}

pub enum ParseError {
    ParseErrorIo,
    ParseErrorUtf8,
    ParseErrorEof,
}

// RB-N4: Wildcard imports
pub mod helpers {
    pub fn helper_a() -> u32 { 1 }
    pub fn helper_b() -> u32 { 2 }
}

pub mod wildcard_demo {
    use super::helpers::*;
    pub fn run() -> u32 { helper_a() + helper_b() }
}

// RB-N5: Module layout (mod.rs vs self-named)
mod layout_mod;

// RB-N6: needless_return, collapsible_if, let-else, edition 2024 let chains
pub fn trailing_return(x: i32) -> i32 {
    return x + 1;
}

pub fn nested_if(a: bool, b: bool) -> u32 {
    if a {
        if b {
            return 1;
        }
    }
    0
}

pub fn modern_flow(opt: Option<i32>) -> i32 {
    let Some(v) = opt else {
        return 0;
    };
    if let Some(doubled) = v.checked_mul(2) && doubled > 10 {
        doubled
    } else {
        v
    }
}

// RB-N7: matches! macro vs verbose match
pub fn is_digit_byte(b: u8) -> bool {
    match b {
        b'0'..=b'9' => true,
        _ => false,
    }
}

// RB-N8: uninlined format args & unreadable literal
pub fn fmt_and_num(user: &str) -> (String, u64) {
    let msg = format!("hello {}", user);
    let big = 10000000u64;
    (msg, big)
}

// RB-N9: unreachable_pub & redundant_pub_crate
mod internal {
    pub struct LeakedPub;
    pub(crate) struct RedundantCrate;
}
