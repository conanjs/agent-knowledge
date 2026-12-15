//! Test helpers for `orders`, kept in their own crate.
pub fn sample_id() -> orders::OrderId {
    orders::OrderId(7)
}

pub fn raw_id() -> u64 {
    7
}
