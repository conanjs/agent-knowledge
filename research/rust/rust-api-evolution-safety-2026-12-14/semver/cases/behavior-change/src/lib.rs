//! `evolib` 1.1.0: changes what `default_port` and `legacy_port` return, with the same signatures.

/// Parses a port number.
pub fn parse_port(s: &str) -> Option<u16> {
    s.parse().ok()
}

/// Parses a port, returning 0 on bad input.
pub fn legacy_port(s: &str) -> u16 {
    parse_port(s).unwrap_or(u16::MAX)
}

/// The default port.
pub fn default_port() -> u16 {
    9090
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
