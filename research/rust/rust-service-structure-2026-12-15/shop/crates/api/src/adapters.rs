//! Adapters the binary supplies for the ports `orders` declares. Each is a
//! type local to this crate, so implementing a foreign trait for it is allowed.
use eventwire::OrderPlacedV1;
use orders::{OrderPlaced, StockError};
use sqlx::PgConnection;
use std::sync::Arc;
use tokio::sync::broadcast;

/// orders::Stock -> the inventory crate's public functions.
pub struct InventoryStock;

impl orders::Stock for InventoryStock {
    async fn unit_price_cents(&self, conn: &mut PgConnection, sku: &str) -> Result<i64, StockError> {
        match inventory::find_item(conn, sku).await {
            Ok(Some(item)) => Ok(item.unit_price_cents),
            Ok(None) => Err(StockError::UnknownSku),
            Err(e) => Err(StockError::Other(e.to_string())),
        }
    }

    async fn reserve(&self, conn: &mut PgConnection, sku: &str, quantity: u32) -> Result<(), StockError> {
        inventory::reserve(conn, sku, quantity).await.map_err(|e| match e {
            inventory::InventoryError::UnknownSku(_) => StockError::UnknownSku,
            inventory::InventoryError::Insufficient { left, .. } => StockError::Insufficient { left },
            inventory::InventoryError::Db(e) => StockError::Other(e.to_string()),
        })
    }
}

/// Domain event -> wire event. The one place that knows both shapes.
pub fn to_wire(event: &OrderPlaced) -> OrderPlacedV1 {
    OrderPlacedV1 {
        event_id: event.event_id(),
        order_id: event.order_id,
        customer: event.customer.clone(),
        sku: event.sku.clone(),
        quantity: event.quantity,
        total_cents: event.total_cents,
    }
}

/// orders::EventRecorder -> a row in the outbox table, written through the
/// caller's connection, so it commits or rolls back with the order.
pub struct OutboxRecorder;

impl orders::EventRecorder for OutboxRecorder {
    async fn record(&self, conn: &mut PgConnection, event: &OrderPlaced) -> Result<(), String> {
        let wire = to_wire(event);
        let payload = wire.to_json();
        let row = outbox::NewEvent {
            event_id: &wire.event_id,
            topic: eventwire::ORDER_PLACED_V1,
            payload: &payload,
        };
        outbox::append(conn, &row).await.map_err(|e| e.to_string())
    }
}

/// orders::Announcer -> every open WebSocket. A broadcast channel with a
/// fixed buffer: `send` never waits for a receiver.
#[derive(Clone)]
pub struct Hub {
    tx: broadcast::Sender<Arc<str>>,
}

impl Hub {
    pub fn new(buffer: usize) -> Self {
        let (tx, _) = broadcast::channel(buffer);
        Self { tx }
    }

    pub fn subscribe(&self) -> broadcast::Receiver<Arc<str>> {
        self.tx.subscribe()
    }
}

impl orders::Announcer for Hub {
    fn announce(&self, event: &OrderPlaced) {
        let text = crate::ws::order_placed_message(event);
        let _ = self.tx.send(text.into()); // Err only means "no socket is open"
    }
}
