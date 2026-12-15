// Test group 7: 5 tests that use the public API.

#[test]
fn group_7_case_0() {
    let doc = tlayout::encode(700);
    assert!(doc.contains("\"square\":490000"));
    assert_eq!(tlayout::decode(&doc), Some(700));
}

#[test]
fn group_7_case_1() {
    let doc = tlayout::encode(701);
    assert!(doc.contains("\"square\":491401"));
    assert_eq!(tlayout::decode(&doc), Some(701));
}

#[test]
fn group_7_case_2() {
    let doc = tlayout::encode(702);
    assert!(doc.contains("\"square\":492804"));
    assert_eq!(tlayout::decode(&doc), Some(702));
}

#[test]
fn group_7_case_3() {
    let doc = tlayout::encode(703);
    assert!(doc.contains("\"square\":494209"));
    assert_eq!(tlayout::decode(&doc), Some(703));
}

#[test]
fn group_7_case_4() {
    let doc = tlayout::encode(704);
    assert!(doc.contains("\"square\":495616"));
    assert_eq!(tlayout::decode(&doc), Some(704));
}
