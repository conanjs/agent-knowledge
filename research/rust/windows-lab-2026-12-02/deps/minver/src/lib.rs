pub fn render(n: u64) -> String {
    let v: serde_json::Value = serde_json::from_str(r#"{"n": 1}"#).unwrap();
    format!("{} {}", itoa::Buffer::new().format(n), v["n"])
}