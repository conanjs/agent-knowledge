// Test group 15: 5 tests that use the public API.

#[test]
fn group_15_case_0() {
    let doc = tlayout::encode(1500);
    assert!(doc.contains("\"square\":2250000"));
    assert_eq!(tlayout::decode(&doc), Some(1500));
}

#[test]
fn group_15_case_1() {
    let doc = tlayout::encode(1501);
    assert!(doc.contains("\"square\":2253001"));
    assert_eq!(tlayout::decode(&doc), Some(1501));
}

#[test]
fn group_15_case_2() {
    let doc = tlayout::encode(1502);
    assert!(doc.contains("\"square\":2256004"));
    assert_eq!(tlayout::decode(&doc), Some(1502));
}

#[test]
fn group_15_case_3() {
    let doc = tlayout::encode(1503);
    assert!(doc.contains("\"square\":2259009"));
    assert_eq!(tlayout::decode(&doc), Some(1503));
}

#[test]
fn group_15_case_4() {
    let doc = tlayout::encode(1504);
    assert!(doc.contains("\"square\":2262016"));
    assert_eq!(tlayout::decode(&doc), Some(1504));
}
