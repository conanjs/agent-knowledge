use std::fmt;
pub struct Tag;
impl fmt::Display for Tag {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result { f.write_str("tag") }
}
impl ToString for Tag {
    fn to_string(&self) -> String { String::from("tag") }
}
