use crate::repositories::Db;
use crate::services;

pub fn take(db: &mut Db, sku: &str, quantity: i64) -> String {
    format!("inventory handler: take {quantity} of {sku} -> {:?}", services::inventory::take(db, sku, quantity))
}
