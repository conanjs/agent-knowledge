#![allow(dead_code)]

use std::fmt;
use std::sync::atomic::{AtomicUsize, Ordering};

// RB-E1: Large error variant bloats every Ok Result on the stack
#[derive(Debug)]
pub enum BigError {
    Io(std::io::Error),
    Detailed {
        code: u32,
        context: [u8; 256],
    },
}

pub fn load_unboxed(ok: bool) -> Result<u64, BigError> {
    if ok {
        Ok(42)
    } else {
        Err(BigError::Detailed { code: 1, context: [0; 256] })
    }
}

pub fn load_boxed(ok: bool) -> Result<u64, Box<BigError>> {
    if ok {
        Ok(42)
    } else {
        Err(Box::new(BigError::Detailed { code: 1, context: [0; 256] }))
    }
}

// RB-E2: Eager unwrap_or(expensive()) vs lazy unwrap_or_else(|| expensive())
pub static CALLS: AtomicUsize = AtomicUsize::new(0);

pub fn expensive_default() -> String {
    CALLS.fetch_add(1, Ordering::Relaxed);
    String::from("fallback")
}

pub fn eager_fallback(opt: Option<String>) -> String {
    opt.unwrap_or(expensive_default())
}

pub fn lazy_fallback(opt: Option<String>) -> String {
    opt.unwrap_or_else(expensive_default)
}

// RB-E3: unwrap_used, expect_used, indexing_slicing
pub fn panicky_ops(xs: &[u32], opt: Option<u32>) -> u32 {
    let a = opt.unwrap();
    let b = opt.expect("must exist");
    let c = xs[0];
    a + b + c
}

// RB-E4: Erasing error chain via to_string vs preserving source()
#[derive(Debug)]
pub struct WrapperError {
    source: std::num::ParseIntError,
}
impl fmt::Display for WrapperError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "invalid port")
    }
}
impl std::error::Error for WrapperError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        Some(&self.source)
    }
}
impl From<std::num::ParseIntError> for WrapperError {
    fn from(source: std::num::ParseIntError) -> Self {
        Self { source }
    }
}

pub fn parse_stringified(s: &str) -> Result<u16, String> {
    s.parse::<u16>().map_err(|e| format!("invalid port: {e}"))
}

pub fn parse_typed(s: &str) -> Result<u16, WrapperError> {
    Ok(s.parse::<u16>()?)
}

pub fn ignored_result() {
    let _ = std::fs::remove_file("__nonexistent_lab_errors_file__");
}
