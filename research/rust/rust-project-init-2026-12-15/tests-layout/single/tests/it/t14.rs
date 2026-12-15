// Test group 14: 5 tests that use the public API.

#[test]
fn group_14_case_0() {
    let doc = tlayout::encode(1400);
    assert!(doc.contains("\"square\":1960000"));
    assert_eq!(tlayout::decode(&doc), Some(1400));
}

#[test]
fn group_14_case_1() {
    let doc = tlayout::encode(1401);
    assert!(doc.contains("\"square\":1962801"));
    assert_eq!(tlayout::decode(&doc), Some(1401));
}

#[test]
fn group_14_case_2() {
    let doc = tlayout::encode(1402);
    assert!(doc.contains("\"square\":1965604"));
    assert_eq!(tlayout::decode(&doc), Some(1402));
}

#[test]
fn group_14_case_3() {
    let doc = tlayout::encode(1403);
    assert!(doc.contains("\"square\":1968409"));
    assert_eq!(tlayout::decode(&doc), Some(1403));
}

#[test]
fn group_14_case_4() {
    let doc = tlayout::encode(1404);
    assert!(doc.contains("\"square\":1971216"));
    assert_eq!(tlayout::decode(&doc), Some(1404));
}
