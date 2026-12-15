//! Orders as a module. It can reach crate-internal items of `inventory`.

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Order {
    pub id: u64,
    pub sku: String,
    pub quantity: u32,
}

pub trait StockReserver {
    fn reserve(&mut self, sku: &str, quantity: u32) -> Result<(), String>;
}

pub fn place_order(
    stock: &mut impl StockReserver,
    id: u64,
    sku: &str,
    quantity: u32,
) -> Result<Order, String> {
    stock.reserve(sku, quantity)?;
    Ok(Order { id, sku: sku.to_owned(), quantity })
}

/// Compiles: `pub(crate)` in a sibling module is visible to the whole crate.
pub fn peek_inventory_internals() -> &'static str {
    crate::inventory::audit_log()
}
