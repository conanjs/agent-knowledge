//! SQL for the `orders` table. Private to this crate (`mod repo;` without `pub`).
use crate::{Order, OrderError};
use sqlx::PgConnection;

pub(crate) async fn insert(conn: &mut PgConnection, order: &Order) -> Result<(), OrderError> {
    let done = sqlx::query("INSERT INTO orders (id, customer, sku, quantity, total_cents) VALUES ($1, $2, $3, $4, $5)")
        .bind(order.id)
        .bind(&order.customer)
        .bind(&order.sku)
        .bind(i32::try_from(order.quantity).unwrap_or(i32::MAX))
        .bind(order.total_cents)
        .execute(&mut *conn)
        .await;
    match done {
        Ok(_) => Ok(()),
        Err(sqlx::Error::Database(e)) if e.is_unique_violation() => Err(OrderError::Duplicate(order.id)),
        Err(e) => Err(OrderError::Db(e)),
    }
}

pub(crate) async fn list_recent(conn: &mut PgConnection, limit: i64) -> Result<Vec<Order>, sqlx::Error> {
    let rows: Vec<(i64, String, String, i32, i64)> = sqlx::query_as("SELECT id, customer, sku, quantity, total_cents FROM orders ORDER BY id DESC LIMIT $1")
        .bind(limit)
        .fetch_all(&mut *conn)
        .await?;
    Ok(rows
        .into_iter()
        .map(|(id, customer, sku, quantity, total_cents)| Order {
            id,
            customer,
            sku,
            quantity: u32::try_from(quantity).unwrap_or(0),
            total_cents,
        })
        .collect())
}

pub(crate) async fn exists(conn: &mut PgConnection, id: i64) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM orders WHERE id = $1)").bind(id).fetch_one(&mut *conn).await
}

pub(crate) async fn count(conn: &mut PgConnection) -> Result<i64, sqlx::Error> {
    sqlx::query_scalar("SELECT COUNT(*) FROM orders").fetch_one(&mut *conn).await
}
