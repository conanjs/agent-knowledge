// Test group 1: 5 tests that use the public API.

#[test]
fn group_1_case_0() {
    let doc = tlayout::encode(100);
    assert!(doc.contains("\"square\":10000"));
    assert_eq!(tlayout::decode(&doc), Some(100));
}

#[test]
fn group_1_case_1() {
    let doc = tlayout::encode(101);
    assert!(doc.contains("\"square\":10201"));
    assert_eq!(tlayout::decode(&doc), Some(101));
}

#[test]
fn group_1_case_2() {
    let doc = tlayout::encode(102);
    assert!(doc.contains("\"square\":10404"));
    assert_eq!(tlayout::decode(&doc), Some(102));
}

#[test]
fn group_1_case_3() {
    let doc = tlayout::encode(103);
    assert!(doc.contains("\"square\":10609"));
    assert_eq!(tlayout::decode(&doc), Some(103));
}

#[test]
fn group_1_case_4() {
    let doc = tlayout::encode(104);
    assert!(doc.contains("\"square\":10816"));
    assert_eq!(tlayout::decode(&doc), Some(104));
}
