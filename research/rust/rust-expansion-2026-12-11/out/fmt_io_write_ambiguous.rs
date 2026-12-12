// A type that implements BOTH std::fmt::Write and std::io::Write, with both traits imported.
use std::fmt::Write as _;
use std::io::Write as _;

pub struct Both(Vec<u8>);

impl std::fmt::Write for Both {
    fn write_str(&mut self, s: &str) -> std::fmt::Result {
        self.0.extend_from_slice(s.as_bytes());
        Ok(())
    }
}

impl std::io::Write for Both {
    fn write(&mut self, b: &[u8]) -> std::io::Result<usize> {
        self.0.extend_from_slice(b);
        Ok(b.len())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

pub fn demo(b: &mut Both) {
    let _ = write!(b, "ambiguous");
}
