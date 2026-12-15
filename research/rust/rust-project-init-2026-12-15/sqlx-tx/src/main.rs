//! Lab driver. `checkout` runs the transaction scenarios; `migrations` the
//! migration-folder scenarios. Databases are files under target/lab-dbs/.
use checkout::{MIGRATOR, checkout as uc, inventory, orders};
use sqlx::migrate::Migrator;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use std::path::Path;

async fn fresh_pool(name: &str) -> SqlitePool {
    let dir = Path::new("target/lab-dbs");
    std::fs::create_dir_all(dir).expect("create target/lab-dbs");
    let file = dir.join(format!("{name}.sqlite"));
    let _ = std::fs::remove_file(&file);
    let opts = SqliteConnectOptions::new().filename(&file).create_if_missing(true);
    SqlitePool::connect_with(opts).await.expect("open database")
}

async fn state(pool: &SqlitePool) -> String {
    let mut conn = pool.acquire().await.expect("connection");
    let stock = inventory::stock(&mut conn, "A-1").await.expect("stock");
    let n = orders::count(pool).await.expect("count"); // &Pool as the executor
    format!("stock(A-1)={stock}, orders={n}")
}

async fn checkout_scenarios() {
    let pool = fresh_pool("checkout").await;
    MIGRATOR.run(&pool).await.expect("migrate");
    println!("embedded migrations: {}", MIGRATOR.iter().count());
    inventory::add_item(&mut pool.acquire().await.unwrap(), "A-1", 5).await.unwrap();
    println!("start: {}", state(&pool).await);
    println!("1. place_order(id 1, qty 2) in a transaction: {:?}", uc::place_order(&pool, 1, "A-1", 2).await.map_err(|e| e.to_string()));
    println!("   now: {}", state(&pool).await);
    println!("2. place_order(id 1 again, qty 2) in a transaction: {:?}", uc::place_order(&pool, 1, "A-1", 2).await.map_err(|e| e.to_string()));
    println!("   now: {}", state(&pool).await);
    println!("3. same call without a transaction: {:?}", uc::place_order_without_tx(&pool, 1, "A-1", 2).await.map_err(|e| e.to_string()));
    println!("   now: {}", state(&pool).await);
    println!("4. qty 9 (more than in stock) in a transaction: {:?}", uc::place_order(&pool, 2, "A-1", 9).await.map_err(|e| e.to_string()));
    println!("   now: {}", state(&pool).await);
}

async fn run_dir(pool: &SqlitePool, dir: &str, ignore_missing: bool) -> String {
    let mut m = Migrator::new(Path::new(dir)).await.expect("read migrations");
    m.set_ignore_missing(ignore_missing);
    match m.run(pool).await {
        Ok(()) => "ok".to_owned(),
        Err(e) => format!("error: {e} ({e:?})"),
    }
}

async fn applied(pool: &SqlitePool) -> Vec<i64> {
    sqlx::query_scalar("SELECT version FROM _sqlx_migrations ORDER BY version")
        .fetch_all(pool)
        .await
        .expect("read _sqlx_migrations")
}

async fn migration_scenarios() {
    println!("A. one folder (migrations/) per database");
    let pool = fresh_pool("one-folder").await;
    println!("   run: {}; applied {:?}", run_dir(&pool, "migrations", false).await, applied(&pool).await);
    println!("   run again: {}", run_dir(&pool, "migrations", false).await);

    println!("B. a folder per module on one database");
    let pool = fresh_pool("folder-per-module").await;
    println!("   module-a (0001, 0002): {}", run_dir(&pool, "migration-cases/module-a", false).await);
    println!("   module-b (0003): {}", run_dir(&pool, "migration-cases/module-b", false).await);
    println!("   module-b with set_ignore_missing(true): {}; applied {:?}", run_dir(&pool, "migration-cases/module-b", true).await, applied(&pool).await);
    println!("   module-a again: {}", run_dir(&pool, "migration-cases/module-a", false).await);

    println!("C. an applied migration edited afterwards");
    let copy = "target/lab-dbs/edited-migrations";
    let _ = std::fs::remove_dir_all(copy);
    std::fs::create_dir_all(copy).unwrap();
    for f in ["0001_items.sql", "0002_orders.sql"] {
        std::fs::copy(Path::new("migrations").join(f), Path::new(copy).join(f)).unwrap();
    }
    let pool = fresh_pool("edited").await;
    println!("   first run: {}", run_dir(&pool, copy, false).await);
    let p = Path::new(copy).join("0001_items.sql");
    let text = std::fs::read_to_string(&p).unwrap().replace("CHECK (stock >= 0)", "CHECK (stock >= 0 AND stock < 1000000)");
    std::fs::write(&p, text).unwrap();
    println!("   after editing 0001_items.sql: {}", run_dir(&pool, copy, false).await);
}

#[tokio::main]
async fn main() {
    match std::env::args().nth(1).as_deref() {
        Some("checkout") => checkout_scenarios().await,
        Some("migrations") => migration_scenarios().await,
        Some("count") => println!("embedded migrations: {}", MIGRATOR.iter().count()),
        _ => eprintln!("usage: checkout-demo checkout|migrations|count"),
    }
}
