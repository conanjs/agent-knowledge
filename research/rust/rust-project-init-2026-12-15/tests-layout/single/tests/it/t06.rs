// Test group 6: 5 tests that use the public API.

#[test]
fn group_6_case_0() {
    let doc = tlayout::encode(600);
    assert!(doc.contains("\"square\":360000"));
    assert_eq!(tlayout::decode(&doc), Some(600));
}

#[test]
fn group_6_case_1() {
    let doc = tlayout::encode(601);
    assert!(doc.contains("\"square\":361201"));
    assert_eq!(tlayout::decode(&doc), Some(601));
}

#[test]
fn group_6_case_2() {
    let doc = tlayout::encode(602);
    assert!(doc.contains("\"square\":362404"));
    assert_eq!(tlayout::decode(&doc), Some(602));
}

#[test]
fn group_6_case_3() {
    let doc = tlayout::encode(603);
    assert!(doc.contains("\"square\":363609"));
    assert_eq!(tlayout::decode(&doc), Some(603));
}

#[test]
fn group_6_case_4() {
    let doc = tlayout::encode(604);
    assert!(doc.contains("\"square\":364816"));
    assert_eq!(tlayout::decode(&doc), Some(604));
}
