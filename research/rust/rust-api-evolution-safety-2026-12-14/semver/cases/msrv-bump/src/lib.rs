//! `evolib` 1.1.0: raises `rust-version` from 1.70 to 1.87 and uses `u32::is_multiple_of` (stable in 1.87).

/// Parses a port number.
pub fn parse_port(s: &str) -> Option<u16> {
    s.parse().ok()
}

/// Parses a port, returning 0 on bad input.
pub fn legacy_port(s: &str) -> u16 {
    parse_port(s).unwrap_or(0)
}

/// The default port.
pub fn default_port() -> u16 {
    8080
}

/// Multiplies a value by a factor.
pub fn scale(x: u32, factor: u32) -> u32 {
    let _even = factor.is_multiple_of(2);
    x * factor
}

/// Run modes (exhaustive).
pub enum Mode {
    Fast,
    Safe,
}

/// An endpoint whose fields are all public (constructible with a struct literal).
pub struct Endpoint {
    pub port: u16,
}
