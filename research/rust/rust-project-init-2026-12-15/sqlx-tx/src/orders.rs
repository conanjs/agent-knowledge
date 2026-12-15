//! Orders owns the `orders` table.
use sqlx::{Executor, Sqlite, SqliteConnection};

/// Takes a connection: the caller decides whether it is inside a transaction.
/// Two statements on the same `&mut` connection are fine: reborrow with `&mut *conn`.
pub async fn insert(conn: &mut SqliteConnection, id: i64, sku: &str, qty: i64) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO orders (id, sku, quantity) VALUES (?1, ?2, ?3)")
        .bind(id)
        .bind(sku)
        .bind(qty)
        .execute(&mut *conn)
        .await?;
    sqlx::query("SELECT 1").execute(&mut *conn).await?; // a second statement, same connection
    Ok(())
}

/// Generic over any executor (`&Pool`, `&mut SqliteConnection`): one statement only,
/// because the executor is moved into `execute`.
pub async fn count<'e, E: Executor<'e, Database = Sqlite>>(exec: E) -> Result<i64, sqlx::Error> {
    sqlx::query_scalar("SELECT COUNT(*) FROM orders").fetch_one(exec).await
}

#[cfg(feature = "executor-twice")]
pub async fn count_twice<'e, E: Executor<'e, Database = Sqlite>>(exec: E) -> Result<i64, sqlx::Error> {
    let a: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM orders").fetch_one(exec).await?;
    let b: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM items").fetch_one(exec).await?;
    Ok(a + b)
}
