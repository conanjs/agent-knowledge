//! A function that takes the pool where the caller holds a transaction.
use crate::common::{fresh_db, seed_items, stock_of};
use sqlx::PgPool;
use std::time::Instant;

/// The mistake: `&PgPool` in the signature. The function takes whatever
/// connection the pool hands out, never the caller's transaction.
async fn reserve_with_pool(pool: &PgPool, sku: &str, quantity: u32) -> Result<(), String> {
    let mut conn = pool.acquire().await.map_err(|e| e.to_string())?;
    inventory::reserve(&mut conn, sku, quantity).await.map_err(|e| e.to_string())
}

pub async fn run() {
    println!("== A. pool of 2 connections: the pool-taking function writes outside the caller's transaction");
    let pool = fresh_db("rsvc_pool_a", 2, 1_000).await;
    seed_items(&pool).await;
    println!("start: stock A-1={}, B-2={}", stock_of(&pool, "A-1").await, stock_of(&pool, "B-2").await);
    let mut tx = pool.begin().await.expect("begin");
    inventory::reserve(&mut tx, "A-1", 1).await.expect("reserve in tx");
    println!("in tx:  inventory::reserve(&mut tx, \"A-1\", 1) -> Ok");
    println!("in tx:  reserve_with_pool(&pool, \"B-2\", 1) -> {:?}", reserve_with_pool(&pool, "B-2", 1).await);
    tx.rollback().await.expect("rollback");
    println!(
        "after rollback: stock A-1={} (rolled back), B-2={} (kept: it was never in the transaction)",
        stock_of(&pool, "A-1").await,
        stock_of(&pool, "B-2").await
    );

    println!("== B. pool of 1 connection, acquire_timeout 1000 ms: the same call waits for the connection its caller holds");
    let pool = fresh_db("rsvc_pool_b", 1, 1_000).await;
    seed_items(&pool).await;
    let mut tx = pool.begin().await.expect("begin");
    inventory::reserve(&mut tx, "A-1", 1).await.expect("reserve in tx");
    let t = Instant::now();
    let got = reserve_with_pool(&pool, "B-2", 1).await;
    println!("in tx:  reserve_with_pool(&pool, \"B-2\", 1) -> {got:?} after {} ms", t.elapsed().as_millis());
    tx.rollback().await.expect("rollback");
    println!("after rollback: stock A-1={}, B-2={}", stock_of(&pool, "A-1").await, stock_of(&pool, "B-2").await);
}
