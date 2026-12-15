use checkout::{checkout::place_order, inventory, orders};
use sqlx::SqlitePool;

// #[sqlx::test] gives each test a new database with ./migrations applied.
// fixtures("items") loads fixtures/items.sql next to this file, after the migrations.

#[sqlx::test(fixtures("items"))]
async fn order_reserves_stock(pool: SqlitePool) {
    place_order(&pool, 1, "A-1", 2).await.unwrap();
    let mut conn = pool.acquire().await.unwrap();
    assert_eq!(inventory::stock(&mut conn, "A-1").await.unwrap(), 3);
    assert_eq!(orders::count(&pool).await.unwrap(), 1);
}

#[sqlx::test(fixtures("items"))]
async fn same_order_id_in_another_test(pool: SqlitePool) {
    // Order id 1 again: passes, because this test has its own database.
    place_order(&pool, 1, "A-1", 5).await.unwrap();
    assert_eq!(orders::count(&pool).await.unwrap(), 1);
}

#[sqlx::test(fixtures("items"))]
async fn failed_order_leaves_stock_alone(pool: SqlitePool) {
    place_order(&pool, 1, "A-1", 2).await.unwrap();
    assert!(place_order(&pool, 1, "A-1", 2).await.is_err()); // duplicate id
    let mut conn = pool.acquire().await.unwrap();
    assert_eq!(inventory::stock(&mut conn, "A-1").await.unwrap(), 3);
}

#[sqlx::test]
async fn without_fixtures_the_tables_are_empty(pool: SqlitePool) {
    let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM items").fetch_one(&pool).await.unwrap();
    assert_eq!(n, 0);
}
