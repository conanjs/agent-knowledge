//! `evolib` 1.1.0: removes the public function `legacy_port`.

/// Parses a port number.
pub fn parse_port(s: &str) -> Option<u16> {
    s.parse().ok()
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
