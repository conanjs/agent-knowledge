//! queries: read models. A read model is a query written for one screen: it
//! only reads, and it may join tables that different business areas own.
//! Every write still goes through the owning crate.
use sqlx::PgConnection;

/// One line of the "orders with product name and stock" screen.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OrderSummary {
    pub order_id: i64,
    pub sku: String,
    pub product_name: String,
    pub quantity: i32,
    pub stock_now: i32,
}

/// One statement: `orders` (owned by orders) joined to `items` (owned by inventory).
pub async fn order_summaries(conn: &mut PgConnection, limit: i64) -> Result<Vec<OrderSummary>, sqlx::Error> {
    let rows: Vec<(i64, String, String, i32, i32)> = sqlx::query_as(
        "SELECT o.id, o.sku, i.name, o.quantity, i.stock \
         FROM orders o JOIN items i ON i.sku = o.sku \
         ORDER BY o.id DESC LIMIT $1",
    )
    .bind(limit)
    .fetch_all(&mut *conn)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(order_id, sku, product_name, quantity, stock_now)| OrderSummary {
            order_id,
            sku,
            product_name,
            quantity,
            stock_now,
        })
        .collect())
}
