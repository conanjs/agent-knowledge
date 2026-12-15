//! Inventory: stock levels. Knows nothing about orders.
use std::collections::HashMap;

pub struct Inventory {
    levels: HashMap<String, u32>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum InventoryError {
    Unknown(String),
    Short { sku: String, wanted: u32, left: u32 },
}

impl std::fmt::Display for InventoryError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            InventoryError::Unknown(sku) => write!(f, "unknown sku {sku}"),
            InventoryError::Short { sku, wanted, left } => {
                write!(f, "only {left} of {sku} left, {wanted} wanted")
            }
        }
    }
}

impl Inventory {
    pub fn with_stock(items: &[(&str, u32)]) -> Self {
        Self { levels: items.iter().map(|(s, n)| ((*s).to_owned(), *n)).collect() }
    }

    /// Removes `n` units of `sku`; returns what is left.
    pub fn take(&mut self, sku: &str, n: u32) -> Result<u32, InventoryError> {
        let left = self.levels.get_mut(sku).ok_or_else(|| InventoryError::Unknown(sku.to_owned()))?;
        if *left < n {
            return Err(InventoryError::Short { sku: sku.to_owned(), wanted: n, left: *left });
        }
        *left -= n;
        Ok(*left)
    }

    pub fn level(&self, sku: &str) -> u32 {
        self.levels.get(sku).copied().unwrap_or(0)
    }
}

/// Internal to this crate: other crates cannot call it.
pub(crate) fn audit_log() -> &'static str {
    "inventory internals"
}

#[cfg(test)]
mod tests {
    #[test]
    fn audit_log_is_reachable_inside_the_crate() {
        assert_eq!(super::audit_log(), "inventory internals");
    }
}
