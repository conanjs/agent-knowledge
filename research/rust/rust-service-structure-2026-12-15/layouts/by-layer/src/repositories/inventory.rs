use super::Db;
use crate::models::inventory::Item;

pub(crate) fn insert(db: &mut Db, item: Item) {
    db.items.push(item);
}

pub(crate) fn stock(db: &Db, sku: &str) -> i64 {
    db.items.iter().find(|i| i.sku == sku).map_or(0, |i| i.stock)
}

/// Writes the stock, whatever the value. The rule "stock never goes below 0"
/// is in services::inventory, so this must be reachable from the services
/// folder: `pub(crate)`. With `lab-restrict-repo` it is `pub(super)`, visible
/// inside `repositories` only.
#[cfg(not(feature = "lab-restrict-repo"))]
pub(crate) fn set_stock(db: &mut Db, sku: &str, stock: i64) {
    if let Some(item) = db.items.iter_mut().find(|i| i.sku == sku) {
        item.stock = stock;
    }
}

#[cfg(feature = "lab-restrict-repo")]
pub(super) fn set_stock(db: &mut Db, sku: &str, stock: i64) {
    if let Some(item) = db.items.iter_mut().find(|i| i.sku == sku) {
        item.stock = stock;
    }
}
