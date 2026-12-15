// Test group 13: 5 tests that use the public API.

#[test]
fn group_13_case_0() {
    let doc = tlayout::encode(1300);
    assert!(doc.contains("\"square\":1690000"));
    assert_eq!(tlayout::decode(&doc), Some(1300));
}

#[test]
fn group_13_case_1() {
    let doc = tlayout::encode(1301);
    assert!(doc.contains("\"square\":1692601"));
    assert_eq!(tlayout::decode(&doc), Some(1301));
}

#[test]
fn group_13_case_2() {
    let doc = tlayout::encode(1302);
    assert!(doc.contains("\"square\":1695204"));
    assert_eq!(tlayout::decode(&doc), Some(1302));
}

#[test]
fn group_13_case_3() {
    let doc = tlayout::encode(1303);
    assert!(doc.contains("\"square\":1697809"));
    assert_eq!(tlayout::decode(&doc), Some(1303));
}

#[test]
fn group_13_case_4() {
    let doc = tlayout::encode(1304);
    assert!(doc.contains("\"square\":1700416"));
    assert_eq!(tlayout::decode(&doc), Some(1304));
}
