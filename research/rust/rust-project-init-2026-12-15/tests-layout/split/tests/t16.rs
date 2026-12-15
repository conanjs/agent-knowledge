// Test group 16: 5 tests that use the public API.

#[test]
fn group_16_case_0() {
    let doc = tlayout::encode(1600);
    assert!(doc.contains("\"square\":2560000"));
    assert_eq!(tlayout::decode(&doc), Some(1600));
}

#[test]
fn group_16_case_1() {
    let doc = tlayout::encode(1601);
    assert!(doc.contains("\"square\":2563201"));
    assert_eq!(tlayout::decode(&doc), Some(1601));
}

#[test]
fn group_16_case_2() {
    let doc = tlayout::encode(1602);
    assert!(doc.contains("\"square\":2566404"));
    assert_eq!(tlayout::decode(&doc), Some(1602));
}

#[test]
fn group_16_case_3() {
    let doc = tlayout::encode(1603);
    assert!(doc.contains("\"square\":2569609"));
    assert_eq!(tlayout::decode(&doc), Some(1603));
}

#[test]
fn group_16_case_4() {
    let doc = tlayout::encode(1604);
    assert!(doc.contains("\"square\":2572816"));
    assert_eq!(tlayout::decode(&doc), Some(1604));
}
