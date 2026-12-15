//! api: the HTTP and WebSocket edge of the service, and its composition root
//! (`build`): the one function that creates every part and connects them.
pub mod adapters;
pub mod config;
pub mod http;
pub mod ws;

use adapters::{Hub, InventoryStock, OutboxRecorder};
use config::AppConfig;
use http::AppState;
use orders::PlaceOrder;
use std::future::Future;
use std::sync::Arc;
use std::time::Duration;
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;

/// Builds everything from the validated configuration, serves until `stop`
/// completes, then shuts down in order.
pub async fn serve(cfg: AppConfig, stop: impl Future<Output = ()> + Send + 'static) -> Result<(), String> {
    // 1. technical parts
    let pool = db::connect(&cfg.db).await.map_err(|e| format!("database: {e}"))?;
    db::MIGRATOR.run(&pool).await.map_err(|e| format!("migrations: {e}"))?;
    let provider = acmepay::Client::new(cfg.acmepay.clone())?;
    let hub = Hub::new(cfg.ws.buffer);
    let shutdown = CancellationToken::new();
    let tracker = TaskTracker::new();

    // 2. the use case, with an adapter for each port
    let place_order = PlaceOrder {
        pool: pool.clone(),
        config: cfg.orders.clone(),
        stock: InventoryStock,
        recorder: OutboxRecorder,
        announcer: hub.clone(),
    };

    // 3. the edge
    let state = AppState {
        place_order: Arc::new(place_order),
        pool: pool.clone(),
        hub,
        payments: cfg.payments.clone(),
        provider: Arc::new(provider),
        ws: cfg.ws.clone(),
        shutdown: shutdown.clone(),
        tracker: tracker.clone(),
    };
    let app = http::router(state, cfg.http.body_limit_bytes);
    let listener = tokio::net::TcpListener::bind(cfg.http.listen).await.map_err(|e| format!("bind {}: {e}", cfg.http.listen))?;
    println!("api: listening on {}", cfg.http.listen);

    // 4. serve; when `stop` completes, cancel the token so sockets and requests wind down
    let token = shutdown.clone();
    let on_stop = async move {
        stop.await;
        println!("api: stop requested");
        token.cancel();
    };
    axum::serve(listener, app).with_graceful_shutdown(on_stop).await.map_err(|e| format!("serve: {e}"))?;
    println!("api: http server returned");

    // 5. wait for the WebSocket tasks, then close the pool
    tracker.close();
    if cfg.ws.close_on_shutdown {
        let waited = tokio::time::timeout(Duration::from_secs(5), tracker.wait()).await;
        println!("api: websocket tasks ended: {}", waited.is_ok());
    } else {
        println!("api: {} websocket task(s) still open, not waiting (WS_CLOSE_ON_SHUTDOWN=false)", tracker.len());
    }
    pool.close().await;
    Ok(())
}
