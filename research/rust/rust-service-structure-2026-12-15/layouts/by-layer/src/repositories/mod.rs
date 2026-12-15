pub mod inventory;
pub mod orders;

use crate::models::{inventory::Item, orders::Order};

/// Stands for the database.
#[derive(Default)]
pub struct Db {
    pub(crate) items: Vec<Item>,
    pub(crate) orders: Vec<Order>,
}
