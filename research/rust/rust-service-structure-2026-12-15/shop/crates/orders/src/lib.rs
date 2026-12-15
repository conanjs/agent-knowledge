//! Orders: the business area that records what customers ordered.
//!
//! Public surface: the domain types (`NewOrder`, `Order`, `OrderPlaced`), the
//! use case (`PlaceOrder`), and three ports. A port is a trait this crate
//! declares for something it needs from outside; another crate implements it.
//! This crate depends on sqlx and envcfg only: not on `inventory`, not on
//! serde, not on axum, not on a message broker.
mod repo;

use sqlx::{PgConnection, PgPool};
use std::fmt;
use std::future::Future;

/// What this business area reads from the environment (prefix `ORDERS_`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    /// The largest quantity one order may ask for.
    pub max_quantity: u32,
}

impl Config {
    pub fn load(r: &mut envcfg::Reader<'_>) -> Option<Self> {
        let max = r.or_default("ORDERS_MAX_QUANTITY", 100_u32);
        r.check("ORDERS_MAX_QUANTITY", max.is_none_or(|n| n >= 1), "at least 1");
        Some(Self { max_quantity: max? })
    }
}

/// A request to place an order that has passed the shape checks.
/// The fields are private: the only way to build one is `NewOrder::new`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewOrder {
    id: i64,
    customer: String,
    sku: String,
    quantity: u32,
}

/// Why a `NewOrder` could not be built.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Invalid {
    pub field: &'static str,
    pub reason: String,
}

impl NewOrder {
    pub fn new(id: i64, customer: &str, sku: &str, quantity: u32) -> Result<Self, Invalid> {
        if id <= 0 {
            return Err(Invalid {
                field: "order_id",
                reason: "must be positive".into(),
            });
        }
        if customer.trim().is_empty() {
            return Err(Invalid {
                field: "customer",
                reason: "must not be empty".into(),
            });
        }
        if sku.trim().is_empty() {
            return Err(Invalid {
                field: "sku",
                reason: "must not be empty".into(),
            });
        }
        if quantity == 0 {
            return Err(Invalid {
                field: "quantity",
                reason: "must be at least 1".into(),
            });
        }
        Ok(Self {
            id,
            customer: customer.trim().to_owned(),
            sku: sku.trim().to_owned(),
            quantity,
        })
    }
}

/// An order as stored. `quantity` is the domain's name for the field; what the
/// JSON calls it is the transport's business (see `api::http`).
#[cfg_attr(feature = "lab-serde-on-domain", derive(serde::Serialize))]
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Order {
    pub id: i64,
    pub customer: String,
    pub sku: String,
    pub quantity: u32,
    pub total_cents: i64,
}

/// The fact "an order was placed", in the domain's own words. No serde here:
/// its wire form is `eventwire::OrderPlacedV1`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OrderPlaced {
    pub order_id: i64,
    pub customer: String,
    pub sku: String,
    pub quantity: u32,
    pub total_cents: i64,
}

impl OrderPlaced {
    /// The same order always gives the same id, so a receiver can spot a repeat.
    pub fn event_id(&self) -> String {
        format!("order-{}-placed", self.order_id)
    }
}

// ---- ports -----------------------------------------------------------------

/// What `orders` needs to know and do about stock, in its own words.
/// Both calls take the caller's connection so they run in its transaction.
pub trait Stock {
    fn unit_price_cents(&self, conn: &mut PgConnection, sku: &str) -> impl Future<Output = Result<i64, StockError>> + Send;
    fn reserve(&self, conn: &mut PgConnection, sku: &str, quantity: u32) -> impl Future<Output = Result<(), StockError>> + Send;
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum StockError {
    UnknownSku,
    Insufficient { left: i32 },
    Other(String),
}

/// Stores the event so that it leaves the service later. Called inside the
/// transaction: an implementation that writes through `conn` commits or rolls
/// back together with the order.
pub trait EventRecorder {
    fn record(&self, conn: &mut PgConnection, event: &OrderPlaced) -> impl Future<Output = Result<(), String>> + Send;
}

/// Tells listeners inside this process, after the commit. Not `async` and
/// returns nothing: an implementation cannot make `place` wait or fail.
pub trait Announcer {
    fn announce(&self, event: &OrderPlaced);
}

// ---- use case --------------------------------------------------------------

#[derive(Debug)]
pub enum OrderError {
    QuantityOverLimit { wanted: u32, max: u32 },
    Duplicate(i64),
    Stock(StockError),
    Events(String),
    Db(sqlx::Error),
}

impl fmt::Display for OrderError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::QuantityOverLimit { wanted, max } => write!(f, "quantity {wanted} is over the limit of {max}"),
            Self::Duplicate(id) => write!(f, "order {id} already exists"),
            Self::Stock(StockError::UnknownSku) => write!(f, "unknown sku"),
            Self::Stock(StockError::Insufficient { left }) => write!(f, "not enough stock: {left} left"),
            Self::Stock(StockError::Other(e)) => write!(f, "stock: {e}"),
            Self::Events(e) => write!(f, "event not recorded: {e}"),
            Self::Db(e) => write!(f, "database: {e}"),
        }
    }
}

impl From<sqlx::Error> for OrderError {
    fn from(e: sqlx::Error) -> Self {
        Self::Db(e)
    }
}

/// The use case "place an order", with everything it needs handed in.
pub struct PlaceOrder<S, R, A> {
    pub pool: PgPool,
    pub config: Config,
    pub stock: S,
    pub recorder: R,
    pub announcer: A,
}

impl<S: Stock + Sync, R: EventRecorder + Sync, A: Announcer + Sync> PlaceOrder<S, R, A> {
    /// One transaction: look up the price, insert the order, record the event,
    /// take the stock. Any `?` drops `tx`, which rolls everything back.
    pub async fn place(&self, input: NewOrder) -> Result<Order, OrderError> {
        if input.quantity > self.config.max_quantity {
            return Err(OrderError::QuantityOverLimit {
                wanted: input.quantity,
                max: self.config.max_quantity,
            });
        }
        let mut tx = self.pool.begin().await?;
        let unit = self.stock.unit_price_cents(&mut tx, &input.sku).await.map_err(OrderError::Stock)?;
        let order = Order {
            id: input.id,
            customer: input.customer,
            sku: input.sku,
            quantity: input.quantity,
            total_cents: unit * i64::from(input.quantity),
        };
        repo::insert(&mut tx, &order).await?;
        let event = OrderPlaced {
            order_id: order.id,
            customer: order.customer.clone(),
            sku: order.sku.clone(),
            quantity: order.quantity,
            total_cents: order.total_cents,
        };
        self.recorder.record(&mut tx, &event).await.map_err(OrderError::Events)?;
        self.stock.reserve(&mut tx, &order.sku, order.quantity).await.map_err(OrderError::Stock)?;
        tx.commit().await?;
        self.announcer.announce(&event); // after the commit: listeners never hear of a rolled-back order
        Ok(order)
    }
}

/// The newest orders first. One statement.
pub async fn list_recent(conn: &mut PgConnection, limit: i64) -> Result<Vec<Order>, sqlx::Error> {
    repo::list_recent(conn, limit).await
}

pub async fn exists(conn: &mut PgConnection, id: i64) -> Result<bool, sqlx::Error> {
    repo::exists(conn, id).await
}

pub async fn count(conn: &mut PgConnection) -> Result<i64, sqlx::Error> {
    repo::count(conn).await
}

#[cfg(feature = "lab-uses-provider-types")]
pub fn provider_status_of(resp: &acmepay::dto::ChargeOk) -> &str {
    &resp.status
}
