//! HTTP edge: the request and response DTOs (data transfer objects: the shapes
//! of the JSON), the handlers, and the mapping from domain errors to status
//! codes. serde appears here and not in the domain crates.
use crate::adapters::{Hub, InventoryStock, OutboxRecorder};
use crate::config::WsConfig;
use axum::extract::{DefaultBodyLimit, Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use orders::{Invalid, NewOrder, Order, OrderError, PlaceOrder, StockError};
use payments::PaymentError;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::sync::Arc;
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;

#[derive(Clone)]
pub struct AppState {
    pub place_order: Arc<PlaceOrder<InventoryStock, OutboxRecorder, Hub>>,
    pub pool: PgPool,
    pub hub: Hub,
    pub payments: payments::Config,
    pub provider: Arc<acmepay::Client>,
    pub ws: WsConfig,
    pub shutdown: CancellationToken,
    pub tracker: TaskTracker,
}

// ---- request DTOs -------------------------------------------------------------

/// The body of `POST /orders`. `deny_unknown_fields`: a field this struct does
/// not name is an error, not silently dropped.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreateOrderRequest {
    pub order_id: i64,
    pub customer: String,
    pub sku: String,
    pub quantity: u32,
}

/// The same body without `deny_unknown_fields` (route `/orders-lenient`, lab comparison).
#[derive(Debug, Deserialize)]
pub struct LenientCreateOrderRequest {
    pub order_id: i64,
    pub customer: String,
    pub sku: String,
    pub quantity: u32,
}

/// Request DTO -> domain input. The DTO says "the JSON had these fields with
/// these types"; `NewOrder::new` says "and the values make sense".
impl TryFrom<CreateOrderRequest> for NewOrder {
    type Error = Invalid;
    fn try_from(dto: CreateOrderRequest) -> Result<Self, Invalid> {
        NewOrder::new(dto.order_id, &dto.customer, &dto.sku, dto.quantity)
    }
}

impl From<LenientCreateOrderRequest> for CreateOrderRequest {
    fn from(l: LenientCreateOrderRequest) -> Self {
        Self {
            order_id: l.order_id,
            customer: l.customer,
            sku: l.sku,
            quantity: l.quantity,
        }
    }
}

// ---- response DTOs ------------------------------------------------------------

/// What `POST /orders` answers. The JSON says `qty`; the domain says `quantity`.
#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct OrderResponse {
    pub id: i64,
    pub sku: String,
    pub qty: u32,
    pub total_cents: i64,
}

impl From<Order> for OrderResponse {
    fn from(o: Order) -> Self {
        Self {
            id: o.id,
            sku: o.sku,
            qty: o.quantity,
            total_cents: o.total_cents,
        }
    }
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct OrderSummaryResponse {
    pub order_id: i64,
    pub sku: String,
    pub product: String,
    pub qty: i32,
    pub in_stock: i32,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct ChargeResponse {
    pub order_id: i64,
    pub provider_ref: String,
    pub attempts: u32,
}

/// Every error body has this shape.
#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct ErrorResponse {
    pub error: &'static str,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub field: Option<&'static str>,
}

// ---- errors -> status codes ---------------------------------------------------

pub enum ApiError {
    Invalid(Invalid),
    Order(OrderError),
    Payment(PaymentError),
    NotFound(String),
    Internal(String),
}

impl From<Invalid> for ApiError {
    fn from(e: Invalid) -> Self {
        Self::Invalid(e)
    }
}

impl From<OrderError> for ApiError {
    fn from(e: OrderError) -> Self {
        Self::Order(e)
    }
}

impl From<sqlx::Error> for ApiError {
    fn from(e: sqlx::Error) -> Self {
        Self::Internal(e.to_string())
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, error, message, field) = match self {
            Self::Invalid(i) => (StatusCode::UNPROCESSABLE_ENTITY, "validation", i.reason, Some(i.field)),
            Self::Order(e @ OrderError::QuantityOverLimit { .. }) => (StatusCode::UNPROCESSABLE_ENTITY, "validation", e.to_string(), Some("quantity")),
            Self::Order(e @ OrderError::Stock(StockError::UnknownSku)) => (StatusCode::UNPROCESSABLE_ENTITY, "validation", e.to_string(), Some("sku")),
            Self::Order(e @ OrderError::Duplicate(_)) => (StatusCode::CONFLICT, "duplicate_order", e.to_string(), None),
            Self::Order(e @ OrderError::Stock(StockError::Insufficient { .. })) => (StatusCode::CONFLICT, "insufficient_stock", e.to_string(), None),
            Self::Order(e) => return internal(&e.to_string()),
            Self::Payment(e @ PaymentError::Declined { .. }) => (StatusCode::PAYMENT_REQUIRED, "payment_declined", e.to_string(), None),
            Self::Payment(e @ PaymentError::ProviderUnavailable { .. }) => (StatusCode::SERVICE_UNAVAILABLE, "payment_unavailable", e.to_string(), None),
            Self::Payment(e @ PaymentError::ProviderProtocol(_)) => (StatusCode::BAD_GATEWAY, "payment_provider_error", e.to_string(), None),
            Self::NotFound(what) => (StatusCode::NOT_FOUND, "not_found", what, None),
            Self::Internal(detail) => return internal(&detail),
        };
        (status, Json(ErrorResponse { error, message, field })).into_response()
    }
}

/// The detail goes to the log; the client gets a fixed text.
fn internal(detail: &str) -> Response {
    eprintln!("api: 500: {detail}");
    let body = ErrorResponse {
        error: "internal",
        message: "internal error".to_owned(),
        field: None,
    };
    (StatusCode::INTERNAL_SERVER_ERROR, Json(body)).into_response()
}

// ---- handlers -------------------------------------------------------------------

async fn create_order(State(state): State<AppState>, Json(dto): Json<CreateOrderRequest>) -> Result<(StatusCode, Json<OrderResponse>), ApiError> {
    let input = NewOrder::try_from(dto)?; // request DTO -> domain input, or 422
    let order = state.place_order.place(input).await?; // the use case, or 409 / 422 / 500
    Ok((StatusCode::CREATED, Json(OrderResponse::from(order)))) // domain -> response DTO
}

async fn create_order_lenient(state: State<AppState>, Json(dto): Json<LenientCreateOrderRequest>) -> Result<(StatusCode, Json<OrderResponse>), ApiError> {
    create_order(state, Json(dto.into())).await
}

async fn order_summaries(State(state): State<AppState>) -> Result<Json<Vec<OrderSummaryResponse>>, ApiError> {
    let mut conn = state.pool.acquire().await?;
    let rows = queries::order_summaries(&mut conn, 50).await?;
    Ok(Json(
        rows.into_iter()
            .map(|r| OrderSummaryResponse {
                order_id: r.order_id,
                sku: r.sku,
                product: r.product_name,
                qty: r.quantity,
                in_stock: r.stock_now,
            })
            .collect(),
    ))
}

async fn charge_order(State(state): State<AppState>, Path(order_id): Path<i64>) -> Result<Json<ChargeResponse>, ApiError> {
    let mut conn = state.pool.acquire().await?;
    let order = orders::list_recent(&mut conn, 1_000).await?.into_iter().find(|o| o.id == order_id);
    drop(conn); // no database connection is held while the provider is called
    let order = order.ok_or_else(|| ApiError::NotFound(format!("order {order_id}")))?;
    let charged = payments::charge_order(&*state.provider, &state.payments, order.id, order.total_cents)
        .await
        .map_err(ApiError::Payment)?;
    Ok(Json(ChargeResponse {
        order_id,
        provider_ref: charged.receipt.provider_ref,
        attempts: charged.attempts,
    }))
}

async fn health() -> &'static str {
    "ok\n"
}

/// ANTI-PATTERN, kept for the lab: reads the environment when a request
/// arrives. The process starts without the variable and fails here instead.
async fn late_env() -> Result<String, ApiError> {
    let secret = std::env::var("PAYMENTS_WEBHOOK_SECRET").map_err(|e| ApiError::Internal(format!("PAYMENTS_WEBHOOK_SECRET: {e}")))?;
    Ok(format!("webhook secret has {} characters\n", secret.len()))
}

pub fn router(state: AppState, body_limit_bytes: usize) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/orders", post(create_order))
        .route("/orders-lenient", post(create_order_lenient))
        .route("/orders/summary", get(order_summaries))
        .route("/orders/{id}/charge", post(charge_order))
        .route("/ws/orders", get(crate::ws::ws_orders))
        .route("/lab/late-env", get(late_env))
        .layer(DefaultBodyLimit::max(body_limit_bytes))
        .with_state(state)
}

#[cfg(feature = "lab-uses-provider-dto")]
pub fn provider_status(resp: &acmepay::dto::ChargeOk) -> &str {
    &resp.status
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Pins the public JSON: renaming `Order::quantity` cannot change it unnoticed.
    #[test]
    fn response_wire_format_is_pinned() {
        let order = Order {
            id: 7,
            customer: "ana".into(),
            sku: "B-2".into(),
            quantity: 4,
            total_cents: 1000,
        };
        let json = serde_json::to_string(&OrderResponse::from(order)).unwrap();
        assert_eq!(json, r#"{"id":7,"sku":"B-2","qty":4,"total_cents":1000}"#);
    }

    #[test]
    fn request_dto_rejects_an_unknown_field_and_the_lenient_one_drops_it() {
        let body = r#"{"order_id":1,"customer":"ana","sku":"A-1","quantity":2,"coupon":"FREE"}"#;
        let strict = serde_json::from_str::<CreateOrderRequest>(body).unwrap_err().to_string();
        assert!(strict.starts_with("unknown field `coupon`"), "{strict}");
        assert!(serde_json::from_str::<LenientCreateOrderRequest>(body).is_ok());
    }

    #[test]
    fn a_well_formed_request_can_still_be_invalid() {
        let dto: CreateOrderRequest = serde_json::from_str(r#"{"order_id":1,"customer":"ana","sku":"A-1","quantity":0}"#).unwrap();
        let err = NewOrder::try_from(dto).unwrap_err();
        assert_eq!(
            err,
            Invalid {
                field: "quantity",
                reason: "must be at least 1".into()
            }
        );
    }
}
