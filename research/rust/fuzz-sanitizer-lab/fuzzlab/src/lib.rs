//! A tiny parser for `key: value` header lines, with two planted bugs for a
//! fuzzing lab. The `fixed` feature turns on the fixes. Not a real parser.

#[derive(Debug, Default, PartialEq)]
pub struct Header {
    pub name: Vec<u8>,
    pub checksum: Option<u8>,
}

#[derive(Debug, PartialEq)]
pub enum ParseError {
    MissingColon,
    UnknownKey,
    BadHex,
    Truncated,
}

/// Decodes `\xHH` escapes in a value: `a\x41b` becomes `aAb`.
///
/// Planted bug 1: after `\x`, the two hex digits are read by index without
/// checking that the input still holds them, so `\x4` at the end of the
/// input panics with an index out of bounds.
pub fn decode_escapes(input: &[u8]) -> Result<Vec<u8>, ParseError> {
    let mut out = Vec::with_capacity(input.len());
    let mut i = 0;
    while i < input.len() {
        if input[i] == b'\\' && input.get(i + 1) == Some(&b'x') {
            if cfg!(feature = "fixed") && input.len() < i + 4 {
                return Err(ParseError::Truncated);
            }
            let hi = hex(input[i + 2])?;
            let lo = hex(input[i + 3])?;
            out.push(hi << 4 | lo);
            i += 4;
        } else {
            out.push(input[i]);
            i += 1;
        }
    }
    Ok(out)
}

fn hex(b: u8) -> Result<u8, ParseError> {
    match b {
        b'0'..=b'9' => Ok(b - b'0'),
        b'a'..=b'f' => Ok(b - b'a' + 10),
        b'A'..=b'F' => Ok(b - b'A' + 10),
        _ => Err(ParseError::BadHex),
    }
}

fn trim(mut v: &[u8]) -> &[u8] {
    while let [b' ', rest @ ..] = v {
        v = rest;
    }
    while let [rest @ .., b' '] = v {
        v = rest;
    }
    v
}

/// Parses lines `key: value`, keys compared case-insensitively:
/// `name` and `checksum` (two hex digits at the end of the value).
///
/// Planted bug 2: `checksum` computes `value.len() - 2`, which overflows
/// (and panics with overflow checks on) when the value is shorter than
/// two bytes.
pub fn parse_header(input: &[u8]) -> Result<Header, ParseError> {
    let mut h = Header::default();
    for line in input.split(|&b| b == b'\n') {
        if line.is_empty() {
            continue;
        }
        let colon = line
            .iter()
            .position(|&b| b == b':')
            .ok_or(ParseError::MissingColon)?;
        let key = &line[..colon];
        let value = trim(&line[colon + 1..]);
        if key.eq_ignore_ascii_case(b"name") {
            h.name = value.to_vec();
        } else if key.eq_ignore_ascii_case(b"checksum") {
            if cfg!(feature = "fixed") && value.len() < 2 {
                return Err(ParseError::Truncated);
            }
            let start = value.len() - 2;
            let digits = &value[start..];
            h.checksum = Some(hex(digits[0])? << 4 | hex(digits[1])?);
        } else {
            return Err(ParseError::UnknownKey);
        }
    }
    Ok(h)
}

/// Sums the input as little-endian `u16` pairs, reading through a raw
/// pointer.
///
/// Planted bug 3 (unsafe): the loop reads the pair at `i` and `i + 1` while
/// `i < len`, so an odd-length input reads one byte past the end of the
/// buffer. Safe indexing would panic; the raw read is undefined behaviour
/// that only a sanitizer or Miri reports.
pub fn sum_pairs(input: &[u8]) -> u32 {
    let p = input.as_ptr();
    let mut sum = 0u32;
    let mut i = 0;
    let end = if cfg!(feature = "fixed") { input.len() & !1 } else { input.len() };
    while i < end {
        let (lo, hi) = unsafe { (*p.add(i), *p.add(i + 1)) };
        sum = sum.wrapping_add(u16::from_le_bytes([lo, hi]) as u32);
        i += 2;
    }
    sum
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_escapes() {
        assert_eq!(decode_escapes(br"a\x41b").unwrap(), b"aAb");
    }

    #[test]
    fn parses_header() {
        let h = parse_header(b"Name: demo\nCHECKSUM: 0x7f\n").unwrap();
        assert_eq!(h.name, b"demo");
        assert_eq!(h.checksum, Some(0x7f));
    }
}
