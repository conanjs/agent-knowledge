//! The same two tests when the limit is a parameter.
use configlab::{OrdersConfig, accepts};

#[test]
fn a_limit_of_10_rejects_11() {
    assert!(!accepts(&OrdersConfig { max_quantity: 10 }, 11));
}

#[test]
fn b_limit_of_1000_accepts_500() {
    assert!(accepts(&OrdersConfig { max_quantity: 1000 }, 500));
}
