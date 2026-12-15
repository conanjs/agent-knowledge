use crate::repositories::{self, Db};

/// The business rule of inventory: stock never goes below 0.
pub fn take(db: &mut Db, sku: &str, quantity: i64) -> Result<i64, String> {
    let left = repositories::inventory::stock(db, sku);
    if left < quantity {
        return Err(format!("only {left} of {sku} left, {quantity} wanted"));
    }
    repositories::inventory::set_stock(db, sku, left - quantity);
    Ok(left - quantity)
}
