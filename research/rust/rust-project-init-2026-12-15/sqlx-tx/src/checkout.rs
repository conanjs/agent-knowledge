//! The orchestrator (application service): one use case across two modules.
use crate::{inventory, orders};
use sqlx::SqlitePool;

/// Reserve stock and record the order atomically.
pub async fn place_order(pool: &SqlitePool, id: i64, sku: &str, qty: i64) -> Result<(), sqlx::Error> {
    let mut tx = pool.begin().await?;
    inventory::reserve(&mut tx, sku, qty).await?; // deref coercion: &mut Transaction -> &mut SqliteConnection
    orders::insert(&mut *tx, id, sku, qty).await?; // the explicit form the sqlx docs use
    tx.commit().await // an early `?` above drops `tx`, which rolls back
}

/// The same two calls without a transaction, for comparison.
pub async fn place_order_without_tx(pool: &SqlitePool, id: i64, sku: &str, qty: i64) -> Result<(), sqlx::Error> {
    let mut conn = pool.acquire().await?;
    inventory::reserve(&mut conn, sku, qty).await?;
    orders::insert(&mut conn, id, sku, qty).await
}
