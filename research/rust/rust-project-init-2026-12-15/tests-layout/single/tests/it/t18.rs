// Test group 18: 5 tests that use the public API.

#[test]
fn group_18_case_0() {
    let doc = tlayout::encode(1800);
    assert!(doc.contains("\"square\":3240000"));
    assert_eq!(tlayout::decode(&doc), Some(1800));
}

#[test]
fn group_18_case_1() {
    let doc = tlayout::encode(1801);
    assert!(doc.contains("\"square\":3243601"));
    assert_eq!(tlayout::decode(&doc), Some(1801));
}

#[test]
fn group_18_case_2() {
    let doc = tlayout::encode(1802);
    assert!(doc.contains("\"square\":3247204"));
    assert_eq!(tlayout::decode(&doc), Some(1802));
}

#[test]
fn group_18_case_3() {
    let doc = tlayout::encode(1803);
    assert!(doc.contains("\"square\":3250809"));
    assert_eq!(tlayout::decode(&doc), Some(1803));
}

#[test]
fn group_18_case_4() {
    let doc = tlayout::encode(1804);
    assert!(doc.contains("\"square\":3254416"));
    assert_eq!(tlayout::decode(&doc), Some(1804));
}
