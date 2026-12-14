//! `evolib` 1.1.0: marks `legacy_port` as deprecated.

/// Parses a port number.
pub fn parse_port(s: &str) -> Option<u16> {
    s.parse().ok()
}

/// Parses a port, returning 0 on bad input.
#[deprecated(since = "1.1.0", note = "use `parse_port`")]
pub fn legacy_port(s: &str) -> u16 {
    parse_port(s).unwrap_or(0)
}

/// The default port.
pub fn default_port() -> u16 {
    8080
}

/// Multiplies a value by a factor.
pub fn scale(x: u32, factor: u32) -> u32 {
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
