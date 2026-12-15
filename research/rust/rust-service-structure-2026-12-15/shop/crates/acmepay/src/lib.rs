//! acmepay: the adapter for one payment provider ("Acme Pay", played in the
//! lab by a mock server on 127.0.0.1).
//!
//! It depends on `payments` and implements that crate's port for its own
//! `Client` type, so the orphan rule is satisfied without a wrapper. The
//! provider's JSON lives in the private module `dto`: no other crate can name
//! those types.
mod dto;

use envcfg::Secret;
use payments::{ChargeRequest, PaymentProvider, ProviderError, Receipt};
use std::time::Duration;

/// What this adapter reads from the environment (prefix `ACMEPAY_`).
#[derive(Debug, Clone)]
pub struct Config {
    pub base_url: String,
    pub api_key: Secret,
    pub timeout_ms: u64,
    /// Lab switch: `false` leaves the `Idempotency-Key` header out, to show
    /// what a retry does without it.
    pub send_idempotency_key: bool,
}

impl Config {
    pub fn load(r: &mut envcfg::Reader<'_>) -> Option<Self> {
        let base_url: Option<String> = r.required("ACMEPAY_BASE_URL");
        r.check(
            "ACMEPAY_BASE_URL",
            base_url.as_ref().is_none_or(|u| u.starts_with("http://") || u.starts_with("https://")),
            "an http:// or https:// URL",
        );
        let api_key = r.secret("ACMEPAY_API_KEY");
        let timeout_ms = r.or_default("ACMEPAY_TIMEOUT_MS", 2_000_u64);
        r.check("ACMEPAY_TIMEOUT_MS", timeout_ms.is_none_or(|n| (1..=60_000).contains(&n)), "between 1 and 60000");
        let send_key = r.or_default("ACMEPAY_SEND_IDEMPOTENCY_KEY", true);
        Some(Self {
            base_url: base_url?,
            api_key: api_key?,
            timeout_ms: timeout_ms?,
            send_idempotency_key: send_key?,
        })
    }
}

pub struct Client {
    http: reqwest::Client,
    cfg: Config,
}

impl Client {
    pub fn new(cfg: Config) -> Result<Self, String> {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_millis(cfg.timeout_ms)) // the whole request, connect to last body byte
            .build()
            .map_err(|e| e.to_string())?;
        Ok(Self { http, cfg })
    }
}

impl PaymentProvider for Client {
    async fn charge(&self, request: &ChargeRequest) -> Result<Receipt, ProviderError> {
        // domain -> provider DTO: other names, other units
        let body = dto::ChargeBody {
            amount_minor: request.amount_cents,
            currency: "EUR",
            reference: format!("order-{}", request.order_id),
        };
        let mut call = self
            .http
            .post(format!("{}/v1/charges", self.cfg.base_url.trim_end_matches('/')))
            .bearer_auth(self.cfg.api_key.expose())
            .json(&body);
        if self.cfg.send_idempotency_key {
            call = call.header("Idempotency-Key", &request.idempotency_key);
        }
        let response = match call.send().await {
            Ok(r) => r,
            Err(e) if e.is_timeout() => return Err(ProviderError::Unavailable(format!("no answer within {} ms", self.cfg.timeout_ms))),
            Err(e) => return Err(ProviderError::Unavailable(format!("request failed: {}", root_cause(&e)))),
        };
        let status = response.status();
        let text = response.text().await.map_err(|e| ProviderError::Unavailable(format!("body not read: {}", root_cause(&e))))?;
        // provider DTO -> domain
        if status.is_success() {
            let ok: dto::ChargeOk = serde_json::from_str(&text).map_err(|e| ProviderError::Protocol(format!("{status}: {e}")))?;
            return match ok.status.as_str() {
                "succeeded" => Ok(Receipt { provider_ref: ok.id }),
                other => Err(ProviderError::Protocol(format!("unknown charge status {other:?}"))),
            };
        }
        if status.as_u16() == 402 {
            let err: dto::ErrBody = serde_json::from_str(&text).map_err(|e| ProviderError::Protocol(format!("{status}: {e}")))?;
            return Err(ProviderError::Declined(format!("{} ({})", err.error.message, err.error.code)));
        }
        if status.is_server_error() {
            return Err(ProviderError::Unavailable(format!("provider answered {status}")));
        }
        Err(ProviderError::Protocol(format!("unexpected status {status}")))
    }
}

fn root_cause(e: &dyn std::error::Error) -> String {
    let mut cur = e;
    while let Some(next) = cur.source() {
        cur = next;
    }
    cur.to_string()
}
