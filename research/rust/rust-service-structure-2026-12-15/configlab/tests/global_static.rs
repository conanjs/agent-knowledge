//! Two tests that need different limits, against the global static.
use configlab::{accepts_global, set_global_max_quantity};

#[test]
fn a_limit_of_10_rejects_11() {
    set_global_max_quantity(10);
    assert!(!accepts_global(11), "11 must be over a limit of 10");
}

#[test]
fn b_limit_of_1000_accepts_500() {
    set_global_max_quantity(1000);
    assert!(accepts_global(500), "500 must be within a limit of 1000");
}
