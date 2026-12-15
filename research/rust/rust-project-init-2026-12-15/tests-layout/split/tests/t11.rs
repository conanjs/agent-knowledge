// Test group 11: 5 tests that use the public API.

#[test]
fn group_11_case_0() {
    let doc = tlayout::encode(1100);
    assert!(doc.contains("\"square\":1210000"));
    assert_eq!(tlayout::decode(&doc), Some(1100));
}

#[test]
fn group_11_case_1() {
    let doc = tlayout::encode(1101);
    assert!(doc.contains("\"square\":1212201"));
    assert_eq!(tlayout::decode(&doc), Some(1101));
}

#[test]
fn group_11_case_2() {
    let doc = tlayout::encode(1102);
    assert!(doc.contains("\"square\":1214404"));
    assert_eq!(tlayout::decode(&doc), Some(1102));
}

#[test]
fn group_11_case_3() {
    let doc = tlayout::encode(1103);
    assert!(doc.contains("\"square\":1216609"));
    assert_eq!(tlayout::decode(&doc), Some(1103));
}

#[test]
fn group_11_case_4() {
    let doc = tlayout::encode(1104);
    assert!(doc.contains("\"square\":1218816"));
    assert_eq!(tlayout::decode(&doc), Some(1104));
}
