//! Code that passes the whole profile with no finding and still panics on some input.

use std::cell::RefCell;

/// Sum of the readings: `Iterator::sum` panics on overflow when overflow checks are on.
pub fn total(readings: &[u16]) -> u32 {
    readings.iter().map(|&r| u32::from(r)).sum()
}

/// A buffer for `n` readings: `Vec::with_capacity` panics when the size overflows.
pub fn buffer(n: usize) -> Vec<u64> {
    Vec::with_capacity(n)
}

/// Appends to a shared log while holding a borrow of it: `RefCell` panics.
pub fn log_twice(log: &RefCell<Vec<String>>) {
    let first = log.borrow();
    log.borrow_mut().push(format!("{} entries", first.len()));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[should_panic(expected = "attempt to add with overflow")]
    fn total_overflows_in_a_debug_build() {
        let readings = vec![u16::MAX; 70_000];
        let _ = total(&readings);
    }

    #[test]
    #[should_panic(expected = "capacity overflow")]
    fn buffer_overflows() {
        let _ = buffer(usize::MAX);
    }

    #[test]
    #[should_panic(expected = "RefCell already borrowed")]
    fn log_twice_panics() {
        log_twice(&RefCell::new(Vec::new()));
    }
}
