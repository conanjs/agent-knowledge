//! Lab drivers. `cargo run -q -p probes -- <scenario>`
mod common;
mod mock;
mod s_config;
mod s_external;
mod s_http;
mod s_messaging;
mod s_pool;
mod s_readmodel;
mod s_ws;

#[tokio::main]
async fn main() {
    match std::env::args().nth(1).as_deref() {
        Some("pool-vs-tx") => s_pool::run().await,
        Some("http") => s_http::run().await,
        Some("ws") => s_ws::run().await,
        Some("dual-write") => s_messaging::dual_write().await,
        Some("outbox") => s_messaging::outbox_and_idempotent_consumer().await,
        Some("redis") => s_messaging::redis_pubsub_vs_streams().await,
        Some("worker-run") => s_messaging::worker_run().await,
        Some("external") => s_external::run().await,
        Some("config") => s_config::run().await,
        Some("read-model") => s_readmodel::run().await,
        other => eprintln!("unknown scenario {other:?}"),
    }
}
