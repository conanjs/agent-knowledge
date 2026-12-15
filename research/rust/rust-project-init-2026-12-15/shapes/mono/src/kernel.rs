//! Shared kernel: value types every domain uses (generated).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Id(pub u64);

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Money(u64);

impl Money {
    pub fn from_cents(c: u64) -> Self { Money(c) }
    pub fn cents(self) -> u64 { self.0 }
}

pub fn sum_by<T, F: Fn(&T) -> u64>(items: &[T], f: F) -> u64 {
    items.iter().map(f).fold(0u64, |a, b| a.wrapping_add(b))
}

pub fn touch_point() -> u64 { 0 }

pub fn api_point(x: u64) -> u64 { x }
