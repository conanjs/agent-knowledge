// Test group 5: 5 tests that use the public API.

#[test]
fn group_5_case_0() {
    let doc = tlayout::encode(500);
    assert!(doc.contains("\"square\":250000"));
    assert_eq!(tlayout::decode(&doc), Some(500));
}

#[test]
fn group_5_case_1() {
    let doc = tlayout::encode(501);
    assert!(doc.contains("\"square\":251001"));
    assert_eq!(tlayout::decode(&doc), Some(501));
}

#[test]
fn group_5_case_2() {
    let doc = tlayout::encode(502);
    assert!(doc.contains("\"square\":252004"));
    assert_eq!(tlayout::decode(&doc), Some(502));
}

#[test]
fn group_5_case_3() {
    let doc = tlayout::encode(503);
    assert!(doc.contains("\"square\":253009"));
    assert_eq!(tlayout::decode(&doc), Some(503));
}

#[test]
fn group_5_case_4() {
    let doc = tlayout::encode(504);
    assert!(doc.contains("\"square\":254016"));
    assert_eq!(tlayout::decode(&doc), Some(504));
}
