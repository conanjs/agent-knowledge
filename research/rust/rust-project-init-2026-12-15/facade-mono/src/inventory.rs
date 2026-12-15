//! Inventory as a module. It refers back to `orders`, so the two modules form
//! a cycle, which the compiler accepts inside one crate.
use std::collections::HashMap;

pub struct Inventory {
    levels: HashMap<String, u32>,
}

impl Inventory {
    pub fn with_stock(items: &[(&str, u32)]) -> Self {
        Self { levels: items.iter().map(|(s, n)| ((*s).to_owned(), *n)).collect() }
    }

    pub fn take(&mut self, sku: &str, n: u32) -> Result<u32, String> {
        let left = self.levels.get_mut(sku).ok_or(format!("unknown sku {sku}"))?;
        if *left < n {
            return Err(format!("only {left} of {sku} left, {n} wanted"));
        }
        *left -= n;
        Ok(*left)
    }

    /// Uses a type of `orders`: inventory -> orders, while orders -> inventory above.
    pub fn level_after(&self, order: &crate::orders::Order) -> u32 {
        self.levels.get(&order.sku).copied().unwrap_or(0).saturating_sub(order.quantity)
    }
}

pub(crate) fn audit_log() -> &'static str {
    "inventory internals"
}
