//! Two modules (inventory, orders) that each own their SQL, and a checkout
//! orchestrator that runs both in one transaction.
pub mod checkout;
pub mod inventory;
pub mod orders;

/// Every migration of the one database, embedded at compile time from ./migrations.
pub static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!();
