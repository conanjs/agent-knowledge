//! WebSocket edge: `GET /ws/orders` streams one text message per placed order.
use crate::http::AppState;
use axum::extract::ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Query, State};
use axum::response::Response;
use orders::OrderPlaced;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::broadcast::{self, error::RecvError};
use tokio_util::sync::CancellationToken;

/// The message a socket client reads: a fourth wire contract (push to browsers).
#[derive(Serialize)]
struct OrderPlacedMessage<'a> {
    r#type: &'static str,
    order_id: i64,
    sku: &'a str,
    qty: u32,
}

pub(crate) fn order_placed_message(event: &OrderPlaced) -> String {
    let msg = OrderPlacedMessage {
        r#type: "order_placed",
        order_id: event.order_id,
        sku: &event.sku,
        qty: event.quantity,
    };
    serde_json::to_string(&msg).expect("a struct of strings and integers always serializes")
}

#[derive(Deserialize)]
pub struct WsParams {
    /// Lab stand-in for a slow client: wait this long after each message.
    #[serde(default)]
    delay_ms: u64,
}

pub async fn ws_orders(State(state): State<AppState>, Query(params): Query<WsParams>, upgrade: WebSocketUpgrade) -> Response {
    let rx = state.hub.subscribe();
    let shutdown = state.shutdown.clone();
    let close_on_shutdown = state.ws.close_on_shutdown;
    // track_future: the tracker in `main` can wait for this socket to end.
    upgrade.on_upgrade(move |socket| state.tracker.track_future(serve_socket(socket, rx, shutdown, close_on_shutdown, params.delay_ms)))
}

async fn serve_socket(mut socket: WebSocket, mut rx: broadcast::Receiver<Arc<str>>, shutdown: CancellationToken, close_on_shutdown: bool, delay_ms: u64) {
    loop {
        tokio::select! {
            // The service is stopping: say goodbye with close code 1001 ("going away").
            () = shutdown.cancelled(), if close_on_shutdown => {
                let frame = CloseFrame { code: 1001, reason: "server shutting down".into() };
                let _ = socket.send(Message::Close(Some(frame))).await;
                break;
            }
            got = rx.recv() => {
                let text = match got {
                    Ok(text) => text.to_string(),
                    // This receiver fell more than the buffer behind: the oldest messages are gone.
                    Err(RecvError::Lagged(missed)) => format!(r#"{{"type":"lagged","missed":{missed}}}"#),
                    Err(RecvError::Closed) => break,
                };
                if socket.send(Message::Text(text.into())).await.is_err() {
                    break;
                }
                if delay_ms > 0 {
                    tokio::time::sleep(Duration::from_millis(delay_ms)).await;
                }
            }
            incoming = socket.recv() => match incoming {
                None | Some(Err(_)) | Some(Ok(Message::Close(_))) => break,
                Some(Ok(_)) => {} // this endpoint only sends
            }
        }
    }
}
