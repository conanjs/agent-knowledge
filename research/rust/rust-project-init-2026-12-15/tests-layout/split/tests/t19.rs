// Test group 19: 5 tests that use the public API.

#[test]
fn group_19_case_0() {
    let doc = tlayout::encode(1900);
    assert!(doc.contains("\"square\":3610000"));
    assert_eq!(tlayout::decode(&doc), Some(1900));
}

#[test]
fn group_19_case_1() {
    let doc = tlayout::encode(1901);
    assert!(doc.contains("\"square\":3613801"));
    assert_eq!(tlayout::decode(&doc), Some(1901));
}

#[test]
fn group_19_case_2() {
    let doc = tlayout::encode(1902);
    assert!(doc.contains("\"square\":3617604"));
    assert_eq!(tlayout::decode(&doc), Some(1902));
}

#[test]
fn group_19_case_3() {
    let doc = tlayout::encode(1903);
    assert!(doc.contains("\"square\":3621409"));
    assert_eq!(tlayout::decode(&doc), Some(1903));
}

#[test]
fn group_19_case_4() {
    let doc = tlayout::encode(1904);
    assert!(doc.contains("\"square\":3625216"));
    assert_eq!(tlayout::decode(&doc), Some(1904));
}
