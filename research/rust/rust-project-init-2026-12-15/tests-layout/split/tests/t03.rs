// Test group 3: 5 tests that use the public API.

#[test]
fn group_3_case_0() {
    let doc = tlayout::encode(300);
    assert!(doc.contains("\"square\":90000"));
    assert_eq!(tlayout::decode(&doc), Some(300));
}

#[test]
fn group_3_case_1() {
    let doc = tlayout::encode(301);
    assert!(doc.contains("\"square\":90601"));
    assert_eq!(tlayout::decode(&doc), Some(301));
}

#[test]
fn group_3_case_2() {
    let doc = tlayout::encode(302);
    assert!(doc.contains("\"square\":91204"));
    assert_eq!(tlayout::decode(&doc), Some(302));
}

#[test]
fn group_3_case_3() {
    let doc = tlayout::encode(303);
    assert!(doc.contains("\"square\":91809"));
    assert_eq!(tlayout::decode(&doc), Some(303));
}

#[test]
fn group_3_case_4() {
    let doc = tlayout::encode(304);
    assert!(doc.contains("\"square\":92416"));
    assert_eq!(tlayout::decode(&doc), Some(304));
}
