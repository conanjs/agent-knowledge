//! Suppressions, placeholders and debug output under a restriction profile.

/// `allow` without a reason: `allow_attributes` and `allow_attributes_without_reason`.
pub fn allow_no_reason() {
    #[allow(unused_variables)]
    let a = 1;
}

/// `allow` with a reason: `allow_attributes` only.
pub fn allow_with_reason() {
    #[allow(unused_variables, reason = "kept for the demo")]
    let b = 2;
}

/// `expect` with a reason, and the lint does fire: nothing is reported.
pub fn expect_with_reason() {
    #[expect(unused_variables, reason = "placeholder until the parser lands")]
    let c = 3;
}

/// `expect` without a reason.
pub fn expect_no_reason() {
    #[expect(unused_variables)]
    let d = 4;
}

/// A stale `expect`: the variable is used, so the expectation is unfulfilled.
#[must_use]
pub fn expect_stale() -> i32 {
    #[expect(unused_variables, reason = "left over from an earlier version")]
    let e = 5;
    e
}

/// `warn` with a reason; the `show-reason` feature makes the lint fire.
pub fn warn_with_reason() {
    #[warn(unused_variables, reason = "every binding must be used")]
    #[cfg(feature = "show-reason")]
    let f = 6;
}

/// A placeholder: `clippy::todo`.
#[must_use]
pub fn not_written_yet() -> u32 {
    todo!()
}

/// A placeholder: `clippy::unimplemented`.
#[must_use]
pub fn not_supported() -> u32 {
    unimplemented!("only IPv4 for now")
}

/// Debug output: `clippy::dbg_macro`.
#[must_use]
pub fn traced(x: u32) -> u32 {
    dbg!(x)
}

// TODO: no lint reads this comment.
// FIXME(#123): nor this one.

#[cfg(test)]
mod tests {
    #[test]
    fn dbg_in_test_is_allowed_by_clippy_toml() {
        assert_eq!(dbg!(super::traced(2)), 2);
    }
}
