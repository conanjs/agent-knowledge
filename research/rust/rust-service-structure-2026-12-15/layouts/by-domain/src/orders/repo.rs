use super::Order;
use crate::Db;

pub(super) fn insert(db: &mut Db, order: Order) {
    db.orders.push(order);
}
