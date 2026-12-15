//! A test that changes the process environment. In edition 2024,
//! `std::env::set_var` is an `unsafe fn`, so this does not compile.
#[cfg(feature = "lab-set-var")]
#[test]
fn sets_the_limit_through_the_environment() {
    std::env::set_var("ORDERS_MAX_QUANTITY", "10");
    assert!(!configlab::accepts_global(11));
}
