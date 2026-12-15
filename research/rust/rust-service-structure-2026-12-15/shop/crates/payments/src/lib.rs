//! Payments: the business area that tracks what customers owe and charges them.
//!
//! It declares one port, `PaymentProvider`, for the company that moves the
//! money. Which provider that is, its URL, its JSON and its HTTP errors are
//! unknown here: the adapter crate `acmepay` knows them.
use sqlx::PgConnection;
use std::fmt;
use std::future::Future;

/// What this business area reads from the environment (prefix `PAYMENTS_`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    /// How many times one charge is sent before giving up (1 = no retry).
    pub charge_attempts: u32,
}

impl Config {
    pub fn load(r: &mut envcfg::Reader<'_>) -> Option<Self> {
        let attempts = r.or_default("PAYMENTS_CHARGE_ATTEMPTS", 2_u32);
        r.check("PAYMENTS_CHARGE_ATTEMPTS", attempts.is_none_or(|n| (1..=5).contains(&n)), "between 1 and 5");
        Some(Self { charge_attempts: attempts? })
    }
}

// ---- the port and its vocabulary --------------------------------------------

/// One charge, in the domain's words. `idempotency_key` names this charge:
/// a provider that receives the same key twice must charge once.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChargeRequest {
    pub order_id: i64,
    pub amount_cents: i64,
    pub idempotency_key: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Receipt {
    pub provider_ref: String,
}

/// Everything a provider adapter may report, already translated: no HTTP
/// status, no provider error code reaches this crate.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ProviderError {
    /// The provider answered: this charge will not go through.
    Declined(String),
    /// No usable answer (timeout, connection refused, 5xx): the charge may or may not exist.
    Unavailable(String),
    /// An answer this adapter does not understand.
    Protocol(String),
}

pub trait PaymentProvider {
    fn charge(&self, request: &ChargeRequest) -> impl Future<Output = Result<Receipt, ProviderError>> + Send;
}

// ---- use case: charge an order ----------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PaymentError {
    Declined { reason: String },
    ProviderUnavailable { attempts: u32, last: String },
    ProviderProtocol(String),
}

impl fmt::Display for PaymentError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Declined { reason } => write!(f, "payment declined: {reason}"),
            Self::ProviderUnavailable { attempts, last } => write!(f, "payment provider unavailable after {attempts} attempt(s): {last}"),
            Self::ProviderProtocol(e) => write!(f, "payment provider answered in an unknown way: {e}"),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Charged {
    pub receipt: Receipt,
    pub attempts: u32,
}

/// Charges one order. The key is derived from the order, so every attempt and
/// every later call for the same order carries the same key. Only
/// `Unavailable` is retried: a declined charge would be declined again.
pub async fn charge_order<P: PaymentProvider>(provider: &P, cfg: &Config, order_id: i64, amount_cents: i64) -> Result<Charged, PaymentError> {
    let request = ChargeRequest {
        order_id,
        amount_cents,
        idempotency_key: format!("order-{order_id}-charge"),
    };
    let mut last = String::new();
    for attempt in 1..=cfg.charge_attempts {
        match provider.charge(&request).await {
            Ok(receipt) => return Ok(Charged { receipt, attempts: attempt }),
            Err(ProviderError::Declined(reason)) => return Err(PaymentError::Declined { reason }),
            Err(ProviderError::Protocol(e)) => return Err(PaymentError::ProviderProtocol(e)),
            Err(ProviderError::Unavailable(e)) => last = e,
        }
    }
    Err(PaymentError::ProviderUnavailable { attempts: cfg.charge_attempts, last })
}

// ---- event side: an order was placed, the customer owes its total -------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Applied {
    Applied,
    Duplicate,
}

/// Adds to what the customer owes. NOT idempotent: calling it twice adds twice.
pub async fn add_amount_due(conn: &mut PgConnection, customer: &str, cents: i64) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO accounts (customer, due_cents) VALUES ($1, $2) \
         ON CONFLICT (customer) DO UPDATE SET due_cents = accounts.due_cents + EXCLUDED.due_cents",
    )
    .bind(customer)
    .bind(cents)
    .execute(&mut *conn)
    .await
    .map(|_| ())
}

/// The idempotent form: remembers `event_id` in `processed_events` in the
/// caller's transaction, and applies the effect only the first time.
pub async fn apply_order_placed(conn: &mut PgConnection, consumer: &str, event_id: &str, customer: &str, total_cents: i64) -> Result<Applied, sqlx::Error> {
    let first = sqlx::query("INSERT INTO processed_events (consumer, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING")
        .bind(consumer)
        .bind(event_id)
        .execute(&mut *conn)
        .await?
        .rows_affected()
        == 1;
    if !first {
        return Ok(Applied::Duplicate);
    }
    add_amount_due(conn, customer, total_cents).await?;
    Ok(Applied::Applied)
}

pub async fn amount_due(conn: &mut PgConnection, customer: &str) -> Result<i64, sqlx::Error> {
    let due: Option<i64> = sqlx::query_scalar("SELECT due_cents FROM accounts WHERE customer = $1")
        .bind(customer)
        .fetch_optional(&mut *conn)
        .await?;
    Ok(due.unwrap_or(0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    /// A fake provider: no HTTP, no adapter crate. Fails `fail_first` times.
    struct Flaky {
        calls: AtomicU32,
        fail_first: u32,
    }

    impl PaymentProvider for Flaky {
        async fn charge(&self, request: &ChargeRequest) -> Result<Receipt, ProviderError> {
            let n = self.calls.fetch_add(1, Ordering::SeqCst) + 1;
            if n <= self.fail_first {
                return Err(ProviderError::Unavailable("timeout".into()));
            }
            Ok(Receipt {
                provider_ref: format!("ref-for-{}", request.idempotency_key),
            })
        }
    }

    #[tokio::test]
    async fn retries_unavailable_with_the_same_key() {
        let provider = Flaky {
            calls: AtomicU32::new(0),
            fail_first: 1,
        };
        let charged = charge_order(&provider, &Config { charge_attempts: 2 }, 7, 500).await.unwrap();
        assert_eq!(charged.attempts, 2);
        assert_eq!(charged.receipt.provider_ref, "ref-for-order-7-charge");
    }

    #[tokio::test]
    async fn gives_up_after_the_configured_attempts() {
        let provider = Flaky {
            calls: AtomicU32::new(0),
            fail_first: 9,
        };
        let err = charge_order(&provider, &Config { charge_attempts: 2 }, 7, 500).await.unwrap_err();
        assert_eq!(err, PaymentError::ProviderUnavailable { attempts: 2, last: "timeout".into() });
        assert_eq!(provider.calls.load(Ordering::SeqCst), 2);
    }
}
