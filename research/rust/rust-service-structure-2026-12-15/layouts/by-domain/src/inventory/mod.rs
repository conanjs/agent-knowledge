//! inventory: `repo` is private, so only this folder can write stock directly.
pub mod handler;
mod model;
mod repo;

pub use model::Item;

use crate::Db;

pub fn add(db: &mut Db, sku: &str, stock: i64) {
    repo::insert(db, Item { sku: sku.to_owned(), stock });
}

pub fn stock(db: &Db, sku: &str) -> i64 {
    repo::stock(db, sku)
}

/// The business rule of inventory: stock never goes below 0.
pub fn take(db: &mut Db, sku: &str, quantity: i64) -> Result<i64, String> {
    let left = repo::stock(db, sku);
    if left < quantity {
        return Err(format!("only {left} of {sku} left, {quantity} wanted"));
    }
    repo::set_stock(db, sku, left - quantity);
    Ok(left - quantity)
}
