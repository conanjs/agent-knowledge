use crate::Db;

pub fn create(db: &mut Db, id: i64, sku: &str, quantity: i64) -> String {
    format!("orders handler: create -> {:?}", super::create(db, id, sku, quantity).map(|o| o.line()))
}
