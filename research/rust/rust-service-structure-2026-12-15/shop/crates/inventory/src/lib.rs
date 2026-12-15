//! Inventory: the business area that owns the `items` table (stock and price).
//!
//! Every function takes `&mut PgConnection`, never a pool: the caller decides
//! whether the statement runs inside a transaction.
use sqlx::PgConnection;
use std::fmt;

/// What this business area reads from the environment (prefix `INVENTORY_`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    /// Items with less stock than this are reported by the scheduled job.
    pub low_stock_below: i32,
}

impl Config {
    pub fn load(r: &mut envcfg::Reader<'_>) -> Option<Self> {
        let below = r.or_default("INVENTORY_LOW_STOCK_BELOW", 3_i32);
        r.check("INVENTORY_LOW_STOCK_BELOW", below.is_none_or(|n| n >= 0), "0 or more");
        Some(Self { low_stock_below: below? })
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Item {
    pub sku: String,
    pub name: String,
    pub unit_price_cents: i64,
    pub stock: i32,
}

#[derive(Debug)]
pub enum InventoryError {
    UnknownSku(String),
    Insufficient { sku: String, wanted: u32, left: i32 },
    Db(sqlx::Error),
}

impl fmt::Display for InventoryError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::UnknownSku(sku) => write!(f, "unknown sku {sku}"),
            Self::Insufficient { sku, wanted, left } => write!(f, "only {left} of {sku} left, {wanted} wanted"),
            Self::Db(e) => write!(f, "database: {e}"),
        }
    }
}

impl From<sqlx::Error> for InventoryError {
    fn from(e: sqlx::Error) -> Self {
        Self::Db(e)
    }
}

pub async fn add_item(conn: &mut PgConnection, item: &Item) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO items (sku, name, unit_price_cents, stock) VALUES ($1, $2, $3, $4)")
        .bind(&item.sku)
        .bind(&item.name)
        .bind(item.unit_price_cents)
        .bind(item.stock)
        .execute(&mut *conn)
        .await
        .map(|_| ())
}

/// One item by SKU (stock keeping unit, the product code). One statement.
pub async fn find_item(conn: &mut PgConnection, sku: &str) -> Result<Option<Item>, sqlx::Error> {
    let row: Option<(String, String, i64, i32)> = sqlx::query_as("SELECT sku, name, unit_price_cents, stock FROM items WHERE sku = $1")
        .bind(sku)
        .fetch_optional(&mut *conn)
        .await?;
    Ok(row.map(|(sku, name, unit_price_cents, stock)| Item { sku, name, unit_price_cents, stock }))
}

/// Takes `quantity` units out of stock, or says why it cannot.
pub async fn reserve(conn: &mut PgConnection, sku: &str, quantity: u32) -> Result<(), InventoryError> {
    let wanted = i32::try_from(quantity).unwrap_or(i32::MAX);
    let done = sqlx::query("UPDATE items SET stock = stock - $1 WHERE sku = $2 AND stock >= $1")
        .bind(wanted)
        .bind(sku)
        .execute(&mut *conn)
        .await?;
    if done.rows_affected() == 1 {
        return Ok(());
    }
    match find_item(&mut *conn, sku).await? {
        None => Err(InventoryError::UnknownSku(sku.to_owned())),
        Some(item) => Err(InventoryError::Insufficient {
            sku: sku.to_owned(),
            wanted: quantity,
            left: item.stock,
        }),
    }
}

/// How many items are below the threshold (used by the worker's scheduled job).
pub async fn count_low_stock(conn: &mut PgConnection, cfg: &Config) -> Result<i64, sqlx::Error> {
    sqlx::query_scalar("SELECT COUNT(*) FROM items WHERE stock < $1").bind(cfg.low_stock_below).fetch_one(&mut *conn).await
}
