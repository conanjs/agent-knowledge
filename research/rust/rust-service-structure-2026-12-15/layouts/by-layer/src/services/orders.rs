use crate::models::orders::Order;
use crate::repositories::{self, Db};

/// Written by someone in a hurry: goes straight to inventory's repository and
/// skips inventory's rule. Nothing stops it: the repository is `pub(crate)`.
pub fn create(db: &mut Db, id: i64, sku: &str, quantity: i64) -> Order {
    let left = repositories::inventory::stock(db, sku);
    repositories::inventory::set_stock(db, sku, left - quantity);
    let order = Order { id, sku: sku.to_owned(), quantity };
    repositories::orders::insert(db, order.clone());
    order
}
