//! `evolib` 1.1.0: changes the type of `scale`'s first parameter and its return type from `u32` to `u64`.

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
pub fn scale(x: u64, factor: u32) -> u64 {
    x * u64::from(factor)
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
