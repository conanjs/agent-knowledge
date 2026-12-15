// Test group 9: 5 tests that use the public API.

#[test]
fn group_9_case_0() {
    let doc = tlayout::encode(900);
    assert!(doc.contains("\"square\":810000"));
    assert_eq!(tlayout::decode(&doc), Some(900));
}

#[test]
fn group_9_case_1() {
    let doc = tlayout::encode(901);
    assert!(doc.contains("\"square\":811801"));
    assert_eq!(tlayout::decode(&doc), Some(901));
}

#[test]
fn group_9_case_2() {
    let doc = tlayout::encode(902);
    assert!(doc.contains("\"square\":813604"));
    assert_eq!(tlayout::decode(&doc), Some(902));
}

#[test]
fn group_9_case_3() {
    let doc = tlayout::encode(903);
    assert!(doc.contains("\"square\":815409"));
    assert_eq!(tlayout::decode(&doc), Some(903));
}

#[test]
fn group_9_case_4() {
    let doc = tlayout::encode(904);
    assert!(doc.contains("\"square\":817216"));
    assert_eq!(tlayout::decode(&doc), Some(904));
}
