//! `oldlib` 1.2.0: a library that deprecates parts of its 1.x API before removing them in 2.0.

/// Parses a port, returning 0 on bad input.
#[deprecated(since = "1.2.0", note = "use `parse_port`, which reports bad input")]
pub fn port(s: &str) -> u16 {
    s.parse().unwrap_or(0)
}

/// Parses a port.
///
/// # Errors
/// Returns the parse error for input that is not a `u16`.
pub fn parse_port(s: &str) -> Result<u16, std::num::ParseIntError> {
    s.parse()
}

/// The old configuration type.
#[deprecated(since = "1.2.0", note = "use `Config`")]
pub struct OldConfig;

/// The current configuration type.
pub struct Config {
    /// Host name.
    pub host: String,
    /// The former name of `host`.
    #[deprecated(since = "1.2.0", note = "use `host`")]
    pub hostname: String,
}

/// Run modes.
pub enum Mode {
    /// Fast mode.
    Fast,
    /// The former name of `Fast`.
    #[deprecated(since = "1.2.0", note = "use `Mode::Fast`")]
    Quick,
}

/// A deprecated module: its items inherit the deprecation.
#[deprecated(since = "1.2.0", note = "use the crate root")]
pub mod legacy {
    /// Returns 1.
    pub fn helper() -> u8 {
        1
    }
}

/// A deprecated macro.
#[deprecated(since = "1.2.0", note = "call `parse_port`")]
#[macro_export]
macro_rules! old_port {
    ($s:expr) => {
        $crate::parse_port($s).unwrap_or(0)
    };
}

/// `since` names a version this crate has not reached.
#[deprecated(since = "99.0.0", note = "scheduled for removal")]
pub fn future_deprecated() {}

/// `since` is not a semantic version (Clippy: `deprecated_semver`).
#[deprecated(since = "next release", note = "use `parse_port`")]
pub fn bad_since() {}

/// Uses the deprecated function inside its own crate.
#[must_use]
pub fn in_crate_use() -> u16 {
    port("80")
}

/// Uses it inside its own crate under `allow(deprecated)`.
#[must_use]
#[allow(deprecated, reason = "kept until 2.0 for the old wrapper")]
pub fn in_crate_allowed() -> u16 {
    port("81")
}

/// A type with a trait impl, for the `useless-on-impl` feature.
pub struct X;

#[cfg(feature = "useless-on-impl")]
#[deprecated = "message"]
impl Default for X {
    fn default() -> Self {
        X
    }
}

/// The renamed function, re-exported under its old name for the `reexport` feature.
#[must_use]
pub fn port_or_zero(s: &str) -> u16 {
    s.parse().unwrap_or(0)
}

#[cfg(feature = "reexport")]
#[deprecated(since = "1.2.0", note = "renamed to `port_or_zero`")]
pub use crate::port_or_zero as old_name;

/// The renamed type, kept under its old name as a deprecated alias.
#[deprecated(since = "1.2.0", note = "renamed to `Config`")]
pub type Settings = Config;
