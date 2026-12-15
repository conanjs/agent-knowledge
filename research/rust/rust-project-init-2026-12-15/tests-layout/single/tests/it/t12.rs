// Test group 12: 5 tests that use the public API.

#[test]
fn group_12_case_0() {
    let doc = tlayout::encode(1200);
    assert!(doc.contains("\"square\":1440000"));
    assert_eq!(tlayout::decode(&doc), Some(1200));
}

#[test]
fn group_12_case_1() {
    let doc = tlayout::encode(1201);
    assert!(doc.contains("\"square\":1442401"));
    assert_eq!(tlayout::decode(&doc), Some(1201));
}

#[test]
fn group_12_case_2() {
    let doc = tlayout::encode(1202);
    assert!(doc.contains("\"square\":1444804"));
    assert_eq!(tlayout::decode(&doc), Some(1202));
}

#[test]
fn group_12_case_3() {
    let doc = tlayout::encode(1203);
    assert!(doc.contains("\"square\":1447209"));
    assert_eq!(tlayout::decode(&doc), Some(1203));
}

#[test]
fn group_12_case_4() {
    let doc = tlayout::encode(1204);
    assert!(doc.contains("\"square\":1449616"));
    assert_eq!(tlayout::decode(&doc), Some(1204));
}
