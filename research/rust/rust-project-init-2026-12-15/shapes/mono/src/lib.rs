//! One crate, one module per domain (generated).
pub mod kernel;
pub mod catalog;
pub mod inventory;
pub mod payments;
pub mod orders;
pub mod shipping;
pub mod billing;

pub fn grand_total() -> u64 {
    catalog::total() + inventory::total() + payments::total() + orders::total() + shipping::total() + billing::total()
}
