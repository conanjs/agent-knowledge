use crate::Db;

pub fn take(db: &mut Db, sku: &str, quantity: i64) -> String {
    format!("inventory handler: take {quantity} of {sku} -> {:?}", super::take(db, sku, quantity))
}
