// Test group 2: 5 tests that use the public API.

#[test]
fn group_2_case_0() {
    let doc = tlayout::encode(200);
    assert!(doc.contains("\"square\":40000"));
    assert_eq!(tlayout::decode(&doc), Some(200));
}

#[test]
fn group_2_case_1() {
    let doc = tlayout::encode(201);
    assert!(doc.contains("\"square\":40401"));
    assert_eq!(tlayout::decode(&doc), Some(201));
}

#[test]
fn group_2_case_2() {
    let doc = tlayout::encode(202);
    assert!(doc.contains("\"square\":40804"));
    assert_eq!(tlayout::decode(&doc), Some(202));
}

#[test]
fn group_2_case_3() {
    let doc = tlayout::encode(203);
    assert!(doc.contains("\"square\":41209"));
    assert_eq!(tlayout::decode(&doc), Some(203));
}

#[test]
fn group_2_case_4() {
    let doc = tlayout::encode(204);
    assert!(doc.contains("\"square\":41616"));
    assert_eq!(tlayout::decode(&doc), Some(204));
}
