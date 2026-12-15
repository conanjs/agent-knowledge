//! envcfg: the one place that turns "NAME=value" pairs into typed values.
//!
//! - `Vars` is a copy of the variables the program was started with. It is
//!   built from any iterator of pairs, so a test passes a literal list and
//!   the binary passes `std::env::vars()`.
//! - `Reader` hands values to the owners (one config struct per crate) and
//!   remembers every missing or malformed variable.
//! - `Secret` wraps a value that must never be printed.
//!
//! Nothing here reads the process environment except `Vars::from_process_env`.
use std::collections::BTreeMap;
use std::fmt;
use std::str::FromStr;

/// The variables of one program start, copied once.
#[derive(Debug, Clone, Default)]
pub struct Vars(BTreeMap<String, String>);

impl Vars {
    /// Build from literal pairs (tests) or from any other source of pairs.
    pub fn from_pairs<I, K, V>(pairs: I) -> Self
    where
        I: IntoIterator<Item = (K, V)>,
        K: Into<String>,
        V: Into<String>,
    {
        Self(pairs.into_iter().map(|(k, v)| (k.into(), v.into())).collect())
    }

    /// The only function in the workspace that reads the process environment.
    /// Call it once, in `main`.
    pub fn from_process_env() -> Self {
        Self::from_pairs(std::env::vars())
    }

    fn get(&self, name: &str) -> Option<&str> {
        self.0.get(name).map(String::as_str)
    }
}

/// One variable that could not be used.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Problem {
    pub var: String,
    pub what: String,
}

/// Every problem found while loading, reported together.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConfigErrors(pub Vec<Problem>);

impl fmt::Display for ConfigErrors {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        writeln!(f, "{} configuration problem(s):", self.0.len())?;
        for p in &self.0 {
            writeln!(f, "  {}: {}", p.var, p.what)?;
        }
        Ok(())
    }
}

impl std::error::Error for ConfigErrors {}

/// Reads typed values out of `Vars` and collects the problems.
pub struct Reader<'a> {
    vars: &'a Vars,
    problems: Vec<Problem>,
}

impl<'a> Reader<'a> {
    pub fn new(vars: &'a Vars) -> Self {
        Self { vars, problems: Vec::new() }
    }

    fn problem(&mut self, var: &str, what: String) {
        self.problems.push(Problem { var: var.to_owned(), what });
    }

    /// A variable that must be present and must parse as `T`.
    pub fn required<T>(&mut self, name: &str) -> Option<T>
    where
        T: FromStr,
        T::Err: fmt::Display,
    {
        match self.vars.get(name) {
            None => {
                self.problem(name, "missing".to_owned());
                None
            }
            Some(raw) => self.parse(name, raw),
        }
    }

    /// A variable with a default: absent is fine, malformed is a problem.
    pub fn or_default<T>(&mut self, name: &str, default: T) -> Option<T>
    where
        T: FromStr,
        T::Err: fmt::Display,
    {
        match self.vars.get(name) {
            None => Some(default),
            Some(raw) => self.parse(name, raw),
        }
    }

    /// A required secret. Its value never appears in a problem message.
    pub fn secret(&mut self, name: &str) -> Option<Secret> {
        match self.vars.get(name) {
            None => {
                self.problem(name, "missing".to_owned());
                None
            }
            Some("") => {
                self.problem(name, "empty".to_owned());
                None
            }
            Some(raw) => Some(Secret::new(raw)),
        }
    }

    /// A rule about a value that already parsed, such as a range.
    pub fn check(&mut self, name: &str, holds: bool, rule: &str) {
        if !holds {
            self.problem(name, format!("must be {rule}"));
        }
    }

    fn parse<T>(&mut self, name: &str, raw: &str) -> Option<T>
    where
        T: FromStr,
        T::Err: fmt::Display,
    {
        match raw.parse::<T>() {
            Ok(v) => Some(v),
            Err(e) => {
                self.problem(name, format!("invalid value {raw:?}: {e}"));
                None
            }
        }
    }

    /// Ends the load: every problem, or none.
    pub fn finish(self) -> Result<(), ConfigErrors> {
        if self.problems.is_empty() { Ok(()) } else { Err(ConfigErrors(self.problems)) }
    }
}

/// A value that must not reach a log. `Debug` and `Display` print a fixed
/// marker; the only way to the value is `expose`, which is easy to search for.
#[derive(Clone, PartialEq, Eq)]
pub struct Secret(String);

impl Secret {
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }

    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for Secret {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("[REDACTED]")
    }
}

impl fmt::Display for Secret {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("[REDACTED]")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn collects_every_problem() {
        let vars = Vars::from_pairs([("PORT", "80a"), ("LIMIT", "0")]);
        let mut r = Reader::new(&vars);
        let _port: Option<u16> = r.required("PORT");
        let _url: Option<String> = r.required("URL");
        let limit: Option<u32> = r.or_default("LIMIT", 10);
        r.check("LIMIT", limit.is_some_and(|n| n >= 1), "at least 1");
        let err = r.finish().unwrap_err();
        assert_eq!(err.0.len(), 3);
        assert_eq!(
            err.0[1],
            Problem {
                var: "URL".into(),
                what: "missing".into()
            }
        );
    }

    #[test]
    fn secret_is_redacted_in_debug_and_display() {
        let s = Secret::new("s3cr3t-value");
        assert_eq!(format!("{s:?} {s}"), "[REDACTED] [REDACTED]");
        assert_eq!(s.expose(), "s3cr3t-value");
    }
}
