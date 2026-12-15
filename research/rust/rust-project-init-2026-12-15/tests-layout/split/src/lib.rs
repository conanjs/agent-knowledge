//! Encodes numbers as small JSON documents.
pub const REV: u32 = 0;

pub fn encode(n: u64) -> String {
    serde_json::json!({ "n": n, "square": n * n, "rev": REV }).to_string()
}

pub fn decode(s: &str) -> Option<u64> {
    let v: serde_json::Value = serde_json::from_str(s).ok()?;
    v.get("n")?.as_u64()
}

#[cfg(test)]
mod tests {
    #[test]
    fn round_trip() {
        assert_eq!(super::decode(&super::encode(3)), Some(3));
    }
}
