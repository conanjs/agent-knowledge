use super::Db;
use crate::models::orders::Order;

pub(crate) fn insert(db: &mut Db, order: Order) {
    db.orders.push(order);
}
