//! The first version: each function can panic, wrap or truncate on some input.

/// Average of the readings, in raw units.
pub fn average(readings: &[u16]) -> u16 {
    let mut sum: u32 = 0;
    for r in readings {
        sum += *r as u32;
    }
    (sum / readings.len() as u32) as u16
}

/// The first reading.
pub fn first(readings: &[u16]) -> u16 {
    readings[0]
}

/// A raw 12-bit reading in volts.
pub fn volts(raw: u16) -> f32 {
    f32::from(raw) * 3.3 / 4095.0
}

/// Parses one reading.
pub fn parse(s: &str) -> u16 {
    s.trim().parse().unwrap()
}

/// Parses a header field.
pub fn header(s: &str) -> u16 {
    s.parse().expect("header is a number")
}

/// Rejects readings above 12 bits.
pub fn check(raw: u16) -> u16 {
    if raw > 4095 {
        panic!("reading out of range: {raw}");
    }
    raw
}

/// Loads the first field of a frame; returns `Result` but unwraps an `Option` inside.
pub fn load(frame: &str) -> Result<u16, String> {
    let field = frame.split(',').next().unwrap();
    field.parse().map_err(|e| format!("{e}"))
}

/// Reads a frame's checksum; returns `Result` but unwraps a `Result` and asserts inside.
pub fn checksum(frame: &str) -> Result<u16, String> {
    let sum: u16 = frame.trim().parse().unwrap();
    assert!(sum <= 4095, "checksum out of range");
    if sum == 0 {
        return Err("zero checksum".into());
    }
    Ok(sum)
}

/// The name of a mode number that callers promise is 0 or 1.
pub fn mode_name(mode: u8) -> &'static str {
    match mode {
        0 => "idle",
        1 => "run",
        _ => unreachable!(),
    }
}

/// The three-letter label at the start of a frame.
pub fn label(frame: &str) -> &str {
    &frame[..3]
}
