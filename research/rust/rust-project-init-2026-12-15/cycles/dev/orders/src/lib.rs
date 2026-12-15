#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OrderId(pub u64);

pub fn next(id: &OrderId) -> OrderId {
    OrderId(id.0 + 1)
}

#[cfg(test)]
mod tests {
    #[test]
    fn testkit_builds_ids() {
        // Uses only a primitive from testkit: no `orders` type crosses the boundary.
        assert_eq!(testkit::raw_id(), 7);
    }

    #[cfg(feature = "mismatch")]
    #[test]
    fn hand_an_order_id_to_testkit() {
        let id: super::OrderId = testkit::sample_id();
        assert_eq!(super::next(&id), super::OrderId(8));
    }
}
