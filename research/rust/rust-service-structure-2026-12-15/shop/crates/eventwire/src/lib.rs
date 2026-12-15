//! eventwire: the published form of this service's events. A third contract,
//! next to the HTTP DTOs (`api::http`) and the provider DTOs (`acmepay::dto`).
//! Producers and consumers share this crate; the domain crates do not see it.
use serde::{Deserialize, Serialize};

/// The topic name carries the version: a breaking change is a new topic.
pub const ORDER_PLACED_V1: &str = "order.placed.v1";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OrderPlacedV1 {
    pub event_id: String,
    pub order_id: i64,
    pub customer: String,
    pub sku: String,
    pub quantity: u32,
    pub total_cents: i64,
}

impl OrderPlacedV1 {
    pub fn to_json(&self) -> String {
        serde_json::to_string(self).expect("a struct of strings and integers always serializes")
    }

    pub fn from_json(text: &str) -> Result<Self, String> {
        serde_json::from_str(text).map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> OrderPlacedV1 {
        OrderPlacedV1 {
            event_id: "order-7-placed".into(),
            order_id: 7,
            customer: "ana".into(),
            sku: "B-2".into(),
            quantity: 4,
            total_cents: 1000,
        }
    }

    #[test]
    fn wire_format_is_pinned() {
        assert_eq!(
            sample().to_json(),
            r#"{"event_id":"order-7-placed","order_id":7,"customer":"ana","sku":"B-2","quantity":4,"total_cents":1000}"#
        );
    }

    #[test]
    fn a_field_added_by_a_newer_producer_is_ignored() {
        let newer = r#"{"event_id":"order-7-placed","order_id":7,"customer":"ana","sku":"B-2","quantity":4,"total_cents":1000,"currency":"EUR"}"#;
        assert_eq!(OrderPlacedV1::from_json(newer).unwrap(), sample());
    }
}
