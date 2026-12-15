//! orders: reaches inventory only through inventory's public functions.
pub mod handler;
mod model;
mod repo;

pub use model::Order;

use crate::{Db, inventory};

pub fn create(db: &mut Db, id: i64, sku: &str, quantity: i64) -> Result<Order, String> {
    #[cfg(feature = "lab-reach-into-repo")]
    inventory::repo::set_stock(db, sku, -quantity);

    inventory::take(db, sku, quantity)?;
    let order = Order { id, sku: sku.to_owned(), quantity };
    repo::insert(db, order.clone());
    Ok(order)
}
