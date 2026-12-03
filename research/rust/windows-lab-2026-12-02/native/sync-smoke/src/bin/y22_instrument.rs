// Spans do not follow tokio::spawn by themselves; .instrument(span) attaches one.
use tracing::{info, info_span, Instrument};
#[tokio::main]
async fn main() {
    tracing_subscriber::fmt().with_target(false).without_time().with_ansi(false).init();
    let span = info_span!("request", id = 7);
    let _entered = span.enter();
    info!("handler started");
    tokio::spawn(async { info!("spawned without instrument") }).await.unwrap();
    tokio::spawn(async { info!("spawned with .instrument(Span::current())") }.instrument(tracing::Span::current())).await.unwrap();
    tokio::spawn(async { info!("spawned with its own child span") }.instrument(info_span!("db_query", table = "orders"))).await.unwrap();
}
