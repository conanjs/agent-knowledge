//! A sensor-reading sample in two versions, checked with a Clippy restriction profile,
//! and code the profile does not flag although it can panic.

pub mod checked;
pub mod gaps;
pub mod naive;
