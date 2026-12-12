// A borrowing view cannot be returned from FromStr::from_str: the trait gives `s` no lifetime tied to Self.
use std::str::FromStr;

pub struct BorrowedPair<'a> {
    pub key: &'a str,
}

impl<'a> FromStr for BorrowedPair<'a> {
    type Err = ();
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Ok(BorrowedPair { key: s })
    }
}
