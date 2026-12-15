use super::Item;
use crate::Db;

pub(super) fn insert(db: &mut Db, item: Item) {
    db.items.push(item);
}

pub(super) fn stock(db: &Db, sku: &str) -> i64 {
    db.items.iter().find(|i| i.sku == sku).map_or(0, |i| i.stock)
}

pub(super) fn set_stock(db: &mut Db, sku: &str, stock: i64) {
    if let Some(item) = db.items.iter_mut().find(|i| i.sku == sku) {
        item.stock = stock;
    }
}
