// Test group 20: 5 tests that use the public API.

#[test]
fn group_20_case_0() {
    let doc = tlayout::encode(2000);
    assert!(doc.contains("\"square\":4000000"));
    assert_eq!(tlayout::decode(&doc), Some(2000));
}

#[test]
fn group_20_case_1() {
    let doc = tlayout::encode(2001);
    assert!(doc.contains("\"square\":4004001"));
    assert_eq!(tlayout::decode(&doc), Some(2001));
}

#[test]
fn group_20_case_2() {
    let doc = tlayout::encode(2002);
    assert!(doc.contains("\"square\":4008004"));
    assert_eq!(tlayout::decode(&doc), Some(2002));
}

#[test]
fn group_20_case_3() {
    let doc = tlayout::encode(2003);
    assert!(doc.contains("\"square\":4012009"));
    assert_eq!(tlayout::decode(&doc), Some(2003));
}

#[test]
fn group_20_case_4() {
    let doc = tlayout::encode(2004);
    assert!(doc.contains("\"square\":4016016"));
    assert_eq!(tlayout::decode(&doc), Some(2004));
}
