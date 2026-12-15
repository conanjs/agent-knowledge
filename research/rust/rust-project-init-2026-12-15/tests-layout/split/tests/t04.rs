// Test group 4: 5 tests that use the public API.

#[test]
fn group_4_case_0() {
    let doc = tlayout::encode(400);
    assert!(doc.contains("\"square\":160000"));
    assert_eq!(tlayout::decode(&doc), Some(400));
}

#[test]
fn group_4_case_1() {
    let doc = tlayout::encode(401);
    assert!(doc.contains("\"square\":160801"));
    assert_eq!(tlayout::decode(&doc), Some(401));
}

#[test]
fn group_4_case_2() {
    let doc = tlayout::encode(402);
    assert!(doc.contains("\"square\":161604"));
    assert_eq!(tlayout::decode(&doc), Some(402));
}

#[test]
fn group_4_case_3() {
    let doc = tlayout::encode(403);
    assert!(doc.contains("\"square\":162409"));
    assert_eq!(tlayout::decode(&doc), Some(403));
}

#[test]
fn group_4_case_4() {
    let doc = tlayout::encode(404);
    assert!(doc.contains("\"square\":163216"));
    assert_eq!(tlayout::decode(&doc), Some(404));
}
