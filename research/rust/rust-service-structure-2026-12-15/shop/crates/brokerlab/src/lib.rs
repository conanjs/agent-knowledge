//! Shared by the two broker drivers: a fresh database and the sample events.
use eventwire::OrderPlacedV1;
use sqlx::postgres::PgPoolOptions;
use sqlx::{Connection, PgConnection, PgPool};

const PG: &str = "postgres://postgres:lab@127.0.0.1:56432";

/// Drops and recreates the database and runs the service's migrations.
pub async fn fresh_db(name: &str) -> PgPool {
    let mut admin = PgConnection::connect(&format!("{PG}/postgres")).await.expect("connect to the lab PostgreSQL");
    sqlx::query(sqlx::AssertSqlSafe(format!("DROP DATABASE IF EXISTS {name} WITH (FORCE)")))
        .execute(&mut admin)
        .await
        .expect("drop");
    sqlx::query(sqlx::AssertSqlSafe(format!("CREATE DATABASE {name}"))).execute(&mut admin).await.expect("create");
    let pool = open_db(name).await;
    db::MIGRATOR.run(&pool).await.expect("migrations");
    pool
}

pub async fn open_db(name: &str) -> PgPool {
    PgPoolOptions::new().max_connections(2).connect(&format!("{PG}/{name}")).await.expect("connect")
}

/// Three order-placed events in their wire form: ana owes 2500 + 899, bob 400.
pub fn sample_events() -> Vec<OrderPlacedV1> {
    [(1_i64, "ana", "A-1", 2_u32, 2500_i64), (2, "bob", "B-2", 1, 400), (3, "ana", "C-3", 1, 899)]
        .into_iter()
        .map(|(id, customer, sku, quantity, total_cents)| OrderPlacedV1 {
            event_id: format!("order-{id}-placed"),
            order_id: id,
            customer: customer.into(),
            sku: sku.into(),
            quantity,
            total_cents,
        })
        .collect()
}

/// The inbound adapter's core, the same for every broker: wire event ->
/// `payments::apply_order_placed` in a transaction -> commit. Returns what happened.
pub async fn handle(pool: &PgPool, consumer: &str, payload: &str) -> Result<&'static str, String> {
    let event = OrderPlacedV1::from_json(payload)?;
    let mut tx = pool.begin().await.map_err(|e| e.to_string())?;
    let outcome = payments::apply_order_placed(&mut tx, consumer, &event.event_id, &event.customer, event.total_cents)
        .await
        .map_err(|e| e.to_string())?;
    tx.commit().await.map_err(|e| e.to_string())?;
    Ok(match outcome {
        payments::Applied::Applied => "applied",
        payments::Applied::Duplicate => "duplicate, skipped",
    })
}

pub async fn print_state(pool: &PgPool) {
    let mut conn = pool.acquire().await.expect("connection");
    let ana = payments::amount_due(&mut conn, "ana").await.expect("due");
    let bob = payments::amount_due(&mut conn, "bob").await.expect("due");
    let seen: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM processed_events").fetch_one(&mut *conn).await.expect("count");
    println!("database: ana owes {ana}, bob owes {bob}, processed_events rows: {seen}");
}
