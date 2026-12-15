// Test group 17: 5 tests that use the public API.

#[test]
fn group_17_case_0() {
    let doc = tlayout::encode(1700);
    assert!(doc.contains("\"square\":2890000"));
    assert_eq!(tlayout::decode(&doc), Some(1700));
}

#[test]
fn group_17_case_1() {
    let doc = tlayout::encode(1701);
    assert!(doc.contains("\"square\":2893401"));
    assert_eq!(tlayout::decode(&doc), Some(1701));
}

#[test]
fn group_17_case_2() {
    let doc = tlayout::encode(1702);
    assert!(doc.contains("\"square\":2896804"));
    assert_eq!(tlayout::decode(&doc), Some(1702));
}

#[test]
fn group_17_case_3() {
    let doc = tlayout::encode(1703);
    assert!(doc.contains("\"square\":2900209"));
    assert_eq!(tlayout::decode(&doc), Some(1703));
}

#[test]
fn group_17_case_4() {
    let doc = tlayout::encode(1704);
    assert!(doc.contains("\"square\":2903616"));
    assert_eq!(tlayout::decode(&doc), Some(1704));
}
