//! Inventory owns the `items` table: only this module writes it.
use sqlx::SqliteConnection;

/// Takes `qty` units of `sku` out of stock. Fails if the item is unknown or short.
pub async fn reserve(conn: &mut SqliteConnection, sku: &str, qty: i64) -> Result<(), sqlx::Error> {
    let done = sqlx::query("UPDATE items SET stock = stock - ?1 WHERE sku = ?2 AND stock >= ?1")
        .bind(qty)
        .bind(sku)
        .execute(&mut *conn)
        .await?;
    if done.rows_affected() == 0 {
        return Err(sqlx::Error::RowNotFound);
    }
    Ok(())
}

pub async fn stock(conn: &mut SqliteConnection, sku: &str) -> Result<i64, sqlx::Error> {
    sqlx::query_scalar("SELECT stock FROM items WHERE sku = ?1")
        .bind(sku)
        .fetch_one(&mut *conn)
        .await
}

pub async fn add_item(conn: &mut SqliteConnection, sku: &str, stock: i64) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO items (sku, stock) VALUES (?1, ?2)")
        .bind(sku)
        .bind(stock)
        .execute(&mut *conn)
        .await
        .map(|_| ())
}
