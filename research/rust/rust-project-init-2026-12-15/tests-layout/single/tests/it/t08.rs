// Test group 8: 5 tests that use the public API.

#[test]
fn group_8_case_0() {
    let doc = tlayout::encode(800);
    assert!(doc.contains("\"square\":640000"));
    assert_eq!(tlayout::decode(&doc), Some(800));
}

#[test]
fn group_8_case_1() {
    let doc = tlayout::encode(801);
    assert!(doc.contains("\"square\":641601"));
    assert_eq!(tlayout::decode(&doc), Some(801));
}

#[test]
fn group_8_case_2() {
    let doc = tlayout::encode(802);
    assert!(doc.contains("\"square\":643204"));
    assert_eq!(tlayout::decode(&doc), Some(802));
}

#[test]
fn group_8_case_3() {
    let doc = tlayout::encode(803);
    assert!(doc.contains("\"square\":644809"));
    assert_eq!(tlayout::decode(&doc), Some(803));
}

#[test]
fn group_8_case_4() {
    let doc = tlayout::encode(804);
    assert!(doc.contains("\"square\":646416"));
    assert_eq!(tlayout::decode(&doc), Some(804));
}
