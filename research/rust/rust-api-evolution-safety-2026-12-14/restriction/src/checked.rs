//! The same functions written for the profile: no panics, no wrapping, no lossy casts.

use std::num::ParseIntError;

/// A reading above 12 bits.
#[derive(Debug, PartialEq, Eq)]
pub struct OutOfRange(pub u16);

/// Average of the readings; `None` for no readings or a sum that does not fit.
pub fn average(readings: &[u16]) -> Option<u16> {
    let sum = readings
        .iter()
        .try_fold(0u32, |acc, &r| acc.checked_add(u32::from(r)))?;
    let n = u32::try_from(readings.len()).ok()?;
    u16::try_from(sum.checked_div(n)?).ok()
}

/// The first reading, if any.
pub fn first(readings: &[u16]) -> Option<u16> {
    readings.first().copied()
}

/// The last two readings, if there are two.
pub fn last_two(readings: &[u16]) -> Option<(u16, u16)> {
    if let [.., a, b] = readings { Some((*a, *b)) } else { None }
}

/// A raw 12-bit reading in millivolts, in integer arithmetic.
pub fn millivolts(raw: u16) -> Option<u32> {
    u32::from(raw).checked_mul(3300)?.checked_div(4095)
}

/// The same in volts, for display only.
#[expect(clippy::float_arithmetic, reason = "display only; control code uses millivolts")]
pub fn volts_for_display(raw: u16) -> f32 {
    f32::from(raw) * 3.3 / 4095.0
}

/// Parses one reading.
///
/// # Errors
/// Returns the parse error for input that is not a `u16`.
pub fn parse(s: &str) -> Result<u16, ParseIntError> {
    s.trim().parse()
}

/// Rejects readings above 12 bits.
///
/// # Errors
/// Returns [`OutOfRange`] for readings above 4095.
pub fn check(raw: u16) -> Result<u16, OutOfRange> {
    if raw > 4095 { Err(OutOfRange(raw)) } else { Ok(raw) }
}

/// Loads the first field of a frame.
///
/// # Errors
/// Returns a message for an empty or non-numeric first field.
pub fn load(frame: &str) -> Result<u16, String> {
    let field = frame.split(',').next().ok_or("empty frame")?;
    field.parse().map_err(|e| format!("{e}"))
}

/// The three-letter label at the start of a frame, if the frame is long enough.
pub fn label(frame: &str) -> Option<&str> {
    frame.get(..3)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn average_and_errors() {
        assert_eq!(average(&[10, 20, 30]), Some(20));
        assert_eq!(average(&[]), None);
        assert_eq!(parse("7").unwrap(), 7);
        let readings = [1, 2, 3];
        assert_eq!(readings[2], 3);
        assert_eq!(check(5000), Err(OutOfRange(5000)));
        assert_eq!(label("ab"), None);
        assert_eq!(millivolts(4095), Some(3300));
    }
}
