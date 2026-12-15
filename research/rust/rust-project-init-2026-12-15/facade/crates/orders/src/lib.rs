//! Orders: owns `Order` and the port it needs from stock keeping.
//! No dependency on `inventory`, no serde.

/// A placed order, as the business sees it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Order {
    pub id: u64,
    pub sku: String,
    pub quantity: u32,
}

/// What `orders` needs from stock keeping, in its own words.
/// The consumer owns the trait; the composition root supplies an implementation.
pub trait StockReserver {
    /// Takes `quantity` units of `sku` out of stock, or says why not.
    fn reserve(&mut self, sku: &str, quantity: u32) -> Result<(), String>;
}

#[derive(Debug, PartialEq, Eq)]
pub enum PlaceError {
    Stock(String),
}

/// Places an order after reserving its stock.
pub fn place_order(
    stock: &mut impl StockReserver,
    id: u64,
    sku: &str,
    quantity: u32,
) -> Result<Order, PlaceError> {
    stock.reserve(sku, quantity).map_err(PlaceError::Stock)?;
    Ok(Order { id, sku: sku.to_owned(), quantity })
}
