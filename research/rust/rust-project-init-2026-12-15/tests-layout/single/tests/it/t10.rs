// Test group 10: 5 tests that use the public API.

#[test]
fn group_10_case_0() {
    let doc = tlayout::encode(1000);
    assert!(doc.contains("\"square\":1000000"));
    assert_eq!(tlayout::decode(&doc), Some(1000));
}

#[test]
fn group_10_case_1() {
    let doc = tlayout::encode(1001);
    assert!(doc.contains("\"square\":1002001"));
    assert_eq!(tlayout::decode(&doc), Some(1001));
}

#[test]
fn group_10_case_2() {
    let doc = tlayout::encode(1002);
    assert!(doc.contains("\"square\":1004004"));
    assert_eq!(tlayout::decode(&doc), Some(1002));
}

#[test]
fn group_10_case_3() {
    let doc = tlayout::encode(1003);
    assert!(doc.contains("\"square\":1006009"));
    assert_eq!(tlayout::decode(&doc), Some(1003));
}

#[test]
fn group_10_case_4() {
    let doc = tlayout::encode(1004);
    assert!(doc.contains("\"square\":1008016"));
    assert_eq!(tlayout::decode(&doc), Some(1004));
}
