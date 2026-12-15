//! Read model: N orders with product name and stock, through the business
//! areas' public functions against one JOIN. Statements are counted by
//! PostgreSQL itself (the pg_stat_statements extension).
use crate::common::{fresh_db, seed_items};
use queries::OrderSummary;
use sqlx::{PgConnection, PgPool};

async fn reset(conn: &mut PgConnection) {
    sqlx::query("SELECT pg_stat_statements_reset()").execute(&mut *conn).await.expect("reset");
}

async fn report(conn: &mut PgConnection) -> i64 {
    let rows: Vec<(i64, String)> = sqlx::query_as(
        "SELECT calls, query FROM pg_stat_statements \
         WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database()) \
           AND query NOT ILIKE '%pg_stat_statements%' ORDER BY query",
    )
    .fetch_all(&mut *conn)
    .await
    .expect("read pg_stat_statements");
    let mut total = 0;
    for (calls, query) in &rows {
        println!("   {calls} x  {}", query.split_whitespace().collect::<Vec<_>>().join(" "));
        total += calls;
    }
    total
}

/// Through the public functions: one statement for the orders, then one per order.
async fn through_the_domains(conn: &mut PgConnection, limit: i64) -> Vec<OrderSummary> {
    let mut out = Vec::new();
    for order in orders::list_recent(conn, limit).await.expect("orders") {
        let item = inventory::find_item(conn, &order.sku).await.expect("item").expect("item exists");
        out.push(OrderSummary {
            order_id: order.id,
            sku: order.sku,
            product_name: item.name,
            quantity: order.quantity as i32,
            stock_now: item.stock,
        });
    }
    out
}

async fn insert_orders(pool: &PgPool) {
    for (id, sku, qty, total) in [(1_i64, "A-1", 1_i32, 1250_i64), (2, "B-2", 3, 1200), (3, "A-1", 2, 2500), (4, "C-3", 1, 899), (5, "B-2", 10, 4000)] {
        sqlx::query("INSERT INTO orders (id, customer, sku, quantity, total_cents) VALUES ($1, 'ana', $2, $3, $4)")
            .bind(id)
            .bind(sku)
            .bind(qty)
            .bind(total)
            .execute(pool)
            .await
            .expect("insert order");
    }
}

pub async fn run() {
    let pool = fresh_db("rsvc_readmodel", 2, 3_000).await;
    seed_items(&pool).await;
    insert_orders(&pool).await;
    let mut admin = pool.acquire().await.expect("connection");
    sqlx::query("CREATE EXTENSION IF NOT EXISTS pg_stat_statements")
        .execute(&mut *admin)
        .await
        .expect("extension (the container must preload pg_stat_statements)");
    let mut conn = pool.acquire().await.expect("connection");
    println!("5 orders over 3 items; statements counted by pg_stat_statements");

    reset(&mut admin).await;
    let a = through_the_domains(&mut conn, 5).await;
    println!("== A. orders::list_recent, then inventory::find_item once per order");
    let n_a = report(&mut admin).await;
    println!("   statements executed: {n_a}");

    reset(&mut admin).await;
    let b = queries::order_summaries(&mut conn, 5).await.expect("read model");
    println!("== B. queries::order_summaries (one JOIN)");
    let n_b = report(&mut admin).await;
    println!("   statements executed: {n_b}");

    println!("== same rows from both: {}", a == b);
    for row in &b {
        println!("   order {} {} {:?} qty {} stock now {}", row.order_id, row.sku, row.product_name, row.quantity, row.stock_now);
    }
}
