// Declares serde_json = "1" but calls Value::sort_all_objects, which serde_json 1.0.0 does not have.
pub fn canonical(s: &str) -> String {
    let mut v: serde_json::Value = serde_json::from_str(s).unwrap();
    v.sort_all_objects();
    v.to_string()
}