//! The mock payment provider ("Acme Pay") on 127.0.0.1. It counts every call
//! and every charge it creates, and honours the `Idempotency-Key` header: a
//! key it has seen returns the charge made for it and creates nothing.
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::routing::post;
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::time::Duration;
use tokio::sync::Mutex;

#[derive(Default)]
pub struct Mock {
    pub calls: AtomicU32,
    pub charges_created: AtomicU32,
    pub calls_with_bearer: AtomicU32,
    /// Answer the first `slow_calls` calls only after `slow_ms`.
    pub slow_calls: AtomicU32,
    pub slow_ms: AtomicU64,
    by_key: Mutex<HashMap<String, String>>,
}

impl Mock {
    pub fn reset(&self, slow_calls: u32, slow_ms: u64) {
        self.calls.store(0, Ordering::SeqCst);
        self.charges_created.store(0, Ordering::SeqCst);
        self.calls_with_bearer.store(0, Ordering::SeqCst);
        self.slow_calls.store(slow_calls, Ordering::SeqCst);
        self.slow_ms.store(slow_ms, Ordering::SeqCst);
    }

    pub fn stats(&self) -> String {
        format!(
            "provider saw {} call(s), created {} charge(s)",
            self.calls.load(Ordering::SeqCst),
            self.charges_created.load(Ordering::SeqCst)
        )
    }
}

#[derive(Deserialize)]
struct ChargeBody {
    amount_minor: i64,
    #[allow(dead_code)]
    currency: String,
    #[allow(dead_code)]
    reference: String,
}

async fn create_charge(State(mock): State<Arc<Mock>>, headers: HeaderMap, Json(body): Json<ChargeBody>) -> (StatusCode, Json<Value>) {
    let call = mock.calls.fetch_add(1, Ordering::SeqCst) + 1;
    if headers.get("authorization").and_then(|v| v.to_str().ok()).is_some_and(|v| v.starts_with("Bearer ")) {
        mock.calls_with_bearer.fetch_add(1, Ordering::SeqCst);
    }
    if body.amount_minor == 66_600 {
        return (StatusCode::PAYMENT_REQUIRED, Json(json!({"error": {"code": "card_declined", "message": "insufficient funds"}})));
    }
    let key = headers.get("idempotency-key").and_then(|v| v.to_str().ok()).map(str::to_owned);
    let id = {
        let mut by_key = mock.by_key.lock().await;
        match key.as_ref().and_then(|k| by_key.get(k).cloned()) {
            Some(existing) => existing, // seen before: no new charge
            None => {
                let n = mock.charges_created.fetch_add(1, Ordering::SeqCst) + 1;
                let id = format!("ch_{n}");
                if let Some(k) = key {
                    by_key.insert(k, id.clone());
                }
                id
            }
        }
    };
    // The work is done; only the answer is late.
    if call <= mock.slow_calls.load(Ordering::SeqCst) {
        tokio::time::sleep(Duration::from_millis(mock.slow_ms.load(Ordering::SeqCst))).await;
    }
    (StatusCode::OK, Json(json!({"id": id, "status": "succeeded"})))
}

/// Starts the mock on `addr` and returns its counters.
pub async fn start(addr: &str) -> Arc<Mock> {
    let mock = Arc::new(Mock::default());
    let app = Router::new().route("/v1/charges", post(create_charge)).with_state(mock.clone());
    let listener = tokio::net::TcpListener::bind(addr).await.expect("bind mock provider");
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    mock
}
