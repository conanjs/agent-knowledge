use crate::repositories::Db;
use crate::services;

pub fn create(db: &mut Db, id: i64, sku: &str, quantity: i64) -> String {
    format!("orders handler: created {}", services::orders::create(db, id, sku, quantity).line())
}
